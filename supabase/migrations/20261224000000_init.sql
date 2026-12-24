-- WhatSnake backend: profiles, scan metadata, photos people chose to share, admin statistics.
--
-- What is stored: display name, dates, and the result of each scan (species ids and probabilities).
-- Photos only when somebody agreed to share them, in a private bucket, with a place rounded to about 1 km
-- if there is one. Only admins can see that place; everybody else gets counts for a wide area.
-- What is never stored here: exact location, IP addresses, phone or browser details.
--
-- The browser key ("anon" / "publishable") is public, so everything below assumes a hostile caller:
--   * every table has row level security and the narrowest possible grants;
--   * scans can only be added through record_scan(), which validates and rate limits;
--   * the only thing a signed-out caller can change is the feedback on their own recent scan;
--   * a photo can only be uploaded to a path that start_photo_upload() has just handed out;
--   * every security definer function has an empty search_path and explicit grants.
--
-- Paste the whole file in the Supabase SQL editor and run it once, or use `supabase db push`.

begin;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  display_name text check (char_length(display_name) between 1 and 80),
  created_at   timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  is_admin     boolean not null default false
);

create index profiles_created_at_idx on public.profiles (created_at desc);
create index profiles_last_seen_at_idx on public.profiles (last_seen_at desc);

create table public.scans (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid references auth.users (id) on delete cascade,
  anon_device_id     uuid,
  created_at         timestamptz not null default now(),
  top_class_id       text not null,
  top_probability    real not null check (top_probability between 0 and 1),
  results            jsonb not null check (jsonb_typeof(results) = 'array' and octet_length(results::text) <= 1024),
  danger_flag        boolean not null,
  source             text not null check (source in ('camera', 'upload')),
  model_version      text not null check (model_version ~ '^[A-Za-z0-9._+-]{1,40}$'),
  feedback           text check (feedback in ('right', 'wrong', 'unsure')),
  suggested_class_id text check (suggested_class_id ~ '^([0-9]{1,10}|group:[a-z0-9_-]{1,40})$'),
  -- Exactly one owner: an account, or a random device number. Never both, so that signing in
  -- does not tie a person's name to the scans made before.
  constraint scans_one_owner check (num_nonnulls(user_id, anon_device_id) = 1)
);

create index scans_created_at_idx on public.scans (created_at desc);
create index scans_user_created_idx on public.scans (user_id, created_at desc) where user_id is not null;
create index scans_wrong_idx on public.scans (top_class_id) where feedback = 'wrong';

-- One row per photo that somebody agreed to share for training. The image is in the private bucket.
create table public.photo_contributions (
  -- Random, known only to the sender's device and to admins, so it also serves as proof for withdrawing.
  id                 uuid primary key,
  user_id            uuid references auth.users (id) on delete set null,
  anon_device_id     uuid,
  scan_id            uuid, -- no foreign key: the scan may still be waiting on the phone, or be deleted
  created_at         timestamptz not null default now(),
  storage_path       text not null unique,
  upload_expires_at  timestamptz not null,
  results            jsonb not null check (jsonb_typeof(results) = 'array' and octet_length(results::text) <= 1024),
  source             text not null check (source in ('camera', 'upload')),
  model_version      text not null check (model_version ~ '^[A-Za-z0-9._+-]{1,40}$'),
  consent_version    text not null check (consent_version ~ '^[A-Za-z0-9._+-]{1,40}$'),
  consented_at       timestamptz not null,
  status             text not null default 'pending' check (status in ('pending', 'confirmed', 'rejected', 'withdrawn')),
  confirmed_class_id text check (confirmed_class_id ~ '^([0-9]{1,10}|group:[a-z0-9_-]{1,40})$'),
  -- Where the animal was seen, to 2 decimals (about 1 km). From the photo itself, or from the phone.
  lat                numeric(5,2) check (lat between -90 and 90),
  lon                numeric(6,2) check (lon between -180 and 180),
  place_from         text check (place_from in ('photo', 'phone')),
  reviewed_by        uuid references auth.users (id) on delete set null,
  reviewed_at        timestamptz,
  check (num_nonnulls(lat, lon, place_from) in (0, 3)),
  check ((status = 'confirmed') = (confirmed_class_id is not null)),
  -- One owner as in scans. A withdrawn row keeps no owner at all.
  check (num_nonnulls(user_id, anon_device_id) = case when status = 'withdrawn' then 0 else 1 end)
);

create index photo_contributions_status_idx on public.photo_contributions (status, created_at);
create index photo_contributions_user_idx on public.photo_contributions (user_id) where user_id is not null;
create index photo_contributions_device_idx on public.photo_contributions (anon_device_id) where anon_device_id is not null;

-- Private bucket: JPEG only, 600 KB each.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photo-contributions', 'photo-contributions', false, 614400, array['image/jpeg'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Not exposed by the Supabase API: only "public" is.
create schema private;
revoke all on schema private from public;

create table private.rate_limits (
  bucket       text not null,
  window_start timestamptz not null,
  hits         integer not null,
  primary key (bucket, window_start)
);
create index rate_limits_window_idx on private.rate_limits (window_start);
alter table private.rate_limits enable row level security;

-- One row. Free projects get 1 GB of file storage; stop well before that. To change it:
--   update private.photo_settings set max_total_bytes = 500000000;
create table private.photo_settings (
  only_row        boolean primary key default true check (only_row),
  max_total_bytes bigint not null default 700000000
);
insert into private.photo_settings default values;
alter table private.photo_settings enable row level security;

-- ---------------------------------------------------------------------------
-- Private helpers
-- ---------------------------------------------------------------------------

-- Count one hit, and fail once p_max is passed. The upsert locks the counter row, so
-- parallel requests cannot slip past the limit. PT429 makes the API answer HTTP 429.
create function private.hit(p_bucket text, p_unit text, p_max integer)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_hits integer;
begin
  insert into private.rate_limits as r (bucket, window_start, hits)
  values (p_bucket || '/' || p_unit, date_trunc(p_unit, now()), 1)
  on conflict (bucket, window_start) do update set hits = r.hits + 1
  returning r.hits into v_hits;

  if v_hits > p_max then
    raise exception 'rate_limited' using errcode = 'PT429';
  end if;
end $$;

-- Midnight in South Africa, p_days_back days ago. "Last 7 days" = today and the 6 days before it.
create function private.sa_day_start(p_days_back integer)
returns timestamptz language sql stable set search_path = '' as $$
  select ((now() at time zone 'Africa/Johannesburg')::date - p_days_back)::timestamp
         at time zone 'Africa/Johannesburg'
$$;

create function private.clean_name(p_name text)
returns text language sql immutable set search_path = '' as $$
  select nullif(btrim(left(btrim(regexp_replace(p_name, '[[:cntrl:]]', '', 'g')), 80)), '')
$$;

-- Creates the profile when somebody signs in for the first time. Copies only the name.
create function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name, created_at)
  values (
    new.id,
    private.clean_name(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name')),
    coalesce(new.created_at, now())
  )
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- Anyone who signed up before this migration was run.
insert into public.profiles (id, display_name, created_at)
select u.id,
       private.clean_name(coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name')),
       coalesce(u.created_at, now())
from auth.users u
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Functions for the app
-- ---------------------------------------------------------------------------

create function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select p.is_admin from public.profiles p where p.id = (select auth.uid())), false)
$$;

create function private.require_admin()
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'admin_only' using errcode = '42501';
  end if;
end $$;

-- "Last seen", written at most once an hour.
create function public.touch_last_seen()
returns void language sql security definer set search_path = '' as $$
  update public.profiles set last_seen_at = now()
  where id = (select auth.uid()) and last_seen_at < now() - interval '1 hour'
$$;

-- Checks model output and returns it rebuilt from the two known fields, so nothing else gets in.
create function private.clean_results(p_results jsonb)
returns jsonb language plpgsql immutable set search_path = '' as $$
declare
  v_clean jsonb := '[]'::jsonb;
  v_seen  text[] := '{}';
  v_sum   numeric := 0;
  v_item  jsonb;
  v_cid   text;
  v_p     numeric;
begin
  if p_results is null or octet_length(p_results::text) > 1024 or jsonb_typeof(p_results) <> 'array' then
    raise exception 'invalid: results' using errcode = '22023';
  end if;
  if jsonb_array_length(p_results) not between 1 and 5 then
    raise exception 'invalid: results must have 1 to 5 entries' using errcode = '22023';
  end if;

  for v_item in select e from jsonb_array_elements(p_results) e loop
    if jsonb_typeof(v_item) <> 'object'
       or jsonb_typeof(v_item -> 'id') is distinct from 'string'
       or jsonb_typeof(v_item -> 'p') is distinct from 'number' then
      raise exception 'invalid: result entry' using errcode = '22023';
    end if;
    v_cid := v_item ->> 'id';
    v_p := (v_item ->> 'p')::numeric;
    if v_cid !~ '^([0-9]{1,10}|group:[a-z0-9_-]{1,40})$' or v_cid = any (v_seen) or v_p < 0 or v_p > 1 then
      raise exception 'invalid: result entry' using errcode = '22023';
    end if;
    v_p := round(v_p, 4);
    v_seen := v_seen || v_cid;
    v_sum := v_sum + v_p;
    v_clean := v_clean || jsonb_build_array(jsonb_build_object('id', v_cid, 'p', v_p));
  end loop;

  if v_sum > 1.01 then
    raise exception 'invalid: probabilities add up to more than 1' using errcode = '22023';
  end if;
  return v_clean;
end $$;

-- The only way to add a scan.
-- With p_anon_device_id the scan is anonymous, even for a signed-in caller. Without it the caller
-- must be signed in. Sending the same p_id twice is harmless, so the app can retry safely.
create function public.record_scan(
  p_results            jsonb,
  p_danger_flag        boolean,
  p_source             text,
  p_model_version      text,
  p_id                 uuid default null,
  p_scanned_at         timestamptz default null,
  p_anon_device_id     uuid default null,
  p_feedback           text default null,
  p_suggested_class_id text default null
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  c_class  constant text := '^([0-9]{1,10}|group:[a-z0-9_-]{1,40})$';
  v_user   uuid := auth.uid();
  v_id     uuid := coalesce(p_id, gen_random_uuid());
  v_when   timestamptz := now();
  v_clean  jsonb;
  v_top_id text;
  v_top_p  numeric;
begin
  if p_anon_device_id is not null then
    v_user := null;
  elsif v_user is null or not exists (select 1 from public.profiles p where p.id = v_user) then
    -- The second case is a token that outlived its deleted account.
    raise exception 'not_signed_in' using errcode = '42501';
  end if;

  v_clean := private.clean_results(p_results);
  select e ->> 'id', (e ->> 'p')::numeric into v_top_id, v_top_p
  from jsonb_array_elements(v_clean) with ordinality as x (e, n)
  order by 2 desc, n limit 1;

  if p_danger_flag is null
     or p_source is null or p_source not in ('camera', 'upload')
     or p_model_version is null or p_model_version !~ '^[A-Za-z0-9._+-]{1,40}$'
     or p_feedback not in ('right', 'wrong', 'unsure')
     or p_suggested_class_id !~ c_class then
    raise exception 'invalid_scan: field' using errcode = '22023';
  end if;

  -- A scan made offline keeps its own time, within reason. Limits below use the server's clock.
  if p_scanned_at between now() - interval '30 days' and now() then
    v_when := p_scanned_at;
  end if;

  if v_user is null then
    perform private.hit('device:' || p_anon_device_id, 'hour', 20);
    perform private.hit('device:' || p_anon_device_id, 'day', 60);
    -- Device numbers are easy to fake, so all anonymous callers together also have a ceiling.
    perform private.hit('anon', 'hour', 1000);
    perform private.hit('anon', 'day', 5000);
  else
    perform private.hit('user:' || v_user, 'hour', 120);
    perform private.hit('user:' || v_user, 'day', 500);
    update public.profiles set last_seen_at = now()
    where id = v_user and last_seen_at < now() - interval '1 hour';
  end if;
  -- Old counters are swept as we go; skip locked keeps parallel sweeps from blocking each other.
  delete from private.rate_limits where ctid = any (array(
    select r.ctid from private.rate_limits r
    where r.window_start < now() - interval '2 days' limit 100 for update skip locked));

  insert into public.scans (id, user_id, anon_device_id, created_at, top_class_id, top_probability,
                            results, danger_flag, source, model_version, feedback, suggested_class_id)
  values (v_id, v_user, p_anon_device_id, v_when, v_top_id, v_top_p,
          v_clean, p_danger_flag, p_source, p_model_version, p_feedback, p_suggested_class_id)
  on conflict (id) do nothing;

  return v_id;
end $$;

-- Feedback on a scan made while signed out. The scan id and device number together act as the key:
-- both are random and never readable through the API. True if saved. False covers every other case
-- (no such scan, wrong device, too old, belongs to an account), so the answer reveals nothing.
create function public.set_anon_feedback(
  p_id                 uuid,
  p_anon_device_id     uuid,
  p_feedback           text,
  p_suggested_class_id text default null
)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if p_id is null or p_anon_device_id is null
     or p_feedback is null or p_feedback not in ('right', 'wrong', 'unsure')
     or p_suggested_class_id !~ '^([0-9]{1,10}|group:[a-z0-9_-]{1,40})$' then
    raise exception 'invalid_feedback' using errcode = '22023';
  end if;

  perform private.hit('feedback-device:' || p_anon_device_id, 'hour', 30);
  perform private.hit('feedback-anon', 'hour', 1000);
  perform private.hit('feedback-anon', 'day', 5000);

  update public.scans set feedback = p_feedback, suggested_class_id = p_suggested_class_id
  where id = p_id
    and user_id is null
    and anon_device_id = p_anon_device_id
    and created_at > now() - interval '7 days';
  return found;
end $$;

-- ---------------------------------------------------------------------------
-- Shared photos
-- ---------------------------------------------------------------------------

create function private.photo_exists(p_path text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from storage.objects o where o.bucket_id = 'photo-contributions' and o.name = p_path)
$$;

-- Step 1 of sharing: record the consent and get the path to upload to, valid for 10 minutes.
-- Ownership works as in record_scan. Calling again with the same p_id gives the same path, so the
-- app can retry; "uploaded" tells it that the image had already arrived.
-- When storage is full: HTTP 507, message photos_full.
-- A place that makes no sense is left out; it never stops the photo.
create function public.start_photo_upload(
  p_id              uuid,
  p_anon_device_id  uuid,
  p_scan_id         uuid,
  p_results         jsonb,
  p_source          text,
  p_model_version   text,
  p_consent_version text,
  p_consented_at    timestamptz,
  p_lat             numeric default null,
  p_lon             numeric default null,
  p_place_from      text default null
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_user  uuid := auth.uid();
  v_clean jsonb;
  v_row   public.photo_contributions;
  v_limit bigint;
  v_used  bigint;
  v_place boolean;
begin
  if p_anon_device_id is not null then
    v_user := null;
  elsif v_user is null or not exists (select 1 from public.profiles p where p.id = v_user) then
    raise exception 'not_signed_in' using errcode = '42501';
  end if;

  v_clean := private.clean_results(p_results);
  if p_id is null
     or p_source is null or p_source not in ('camera', 'upload')
     or p_model_version is null or p_model_version !~ '^[A-Za-z0-9._+-]{1,40}$'
     or p_consent_version is null or p_consent_version !~ '^[A-Za-z0-9._+-]{1,40}$'
     or p_consented_at is null or p_consented_at in ('infinity', '-infinity') then
    raise exception 'invalid: field' using errcode = '22023';
  end if;

  -- 0,0 is what broken location data looks like. (NaN counts as larger than any number, so it is out of range.)
  v_place := coalesce(p_lat between -90 and 90 and p_lon between -180 and 180
                      and (round(p_lat, 2) <> 0 or round(p_lon, 2) <> 0)
                      and p_place_from in ('photo', 'phone'), false);

  if v_user is null then
    perform private.hit('photo-device:' || p_anon_device_id, 'hour', 10);
    perform private.hit('photo-device:' || p_anon_device_id, 'day', 30);
  else
    perform private.hit('photo-user:' || v_user, 'hour', 20);
    perform private.hit('photo-user:' || v_user, 'day', 60);
  end if;
  -- Everybody together. This row lock also makes the space check below one at a time.
  perform private.hit('photo-all', 'hour', 200);
  perform private.hit('photo-all', 'day', 1000);

  select * into v_row from public.photo_contributions c where c.id = p_id for update;
  if found and (v_row.user_id is distinct from v_user
                or v_row.anon_device_id is distinct from p_anon_device_id
                or v_row.status <> 'pending') then
    raise exception 'invalid: id' using errcode = '22023';
  end if;
  if v_row.id is not null and private.photo_exists(v_row.storage_path) then
    return jsonb_build_object('path', v_row.storage_path, 'uploaded', true);
  end if;

  -- Space taken by files, plus the most that uploads now under way can still take.
  select s.max_total_bytes into v_limit from private.photo_settings s;
  select coalesce((select sum(coalesce((o.metadata ->> 'size')::bigint, 614400))
                   from storage.objects o where o.bucket_id = 'photo-contributions'), 0)
       + 614400 * (select count(*) from public.photo_contributions c
                   where c.status = 'pending' and c.upload_expires_at > now() and c.id <> p_id
                     and not private.photo_exists(c.storage_path))
    into v_used;
  if v_used + 614400 > v_limit then
    raise exception 'photos_full' using errcode = 'PT507';
  end if;

  insert into public.photo_contributions as c
    (id, user_id, anon_device_id, scan_id, storage_path, upload_expires_at, results, source,
     model_version, consent_version, consented_at, lat, lon, place_from)
  values
    (p_id, v_user, p_anon_device_id, p_scan_id, gen_random_uuid() || '.jpg', now() + interval '10 minutes', v_clean, p_source,
     p_model_version, p_consent_version, least(p_consented_at, now()),
     case when v_place then round(p_lat, 2) end, case when v_place then round(p_lon, 2) end,
     case when v_place then p_place_from end)
  on conflict (id) do update set upload_expires_at = excluded.upload_expires_at
  returning * into v_row;
  return jsonb_build_object('path', v_row.storage_path, 'uploaded', false);
end $$;

-- From this moment the rows are out of every list, export, count and admin view, and hold no owner,
-- place or result.
-- The image is a file, and files can only be deleted through the Storage API: the caller does that next
-- with the returned paths. supabase/scripts/purge-photos.mjs removes any that were missed.
create function private.withdraw(p_user uuid, p_device uuid, p_ids uuid[])
returns jsonb language sql security definer set search_path = '' as $$
  with gone as (
    update public.photo_contributions c
    set status = 'withdrawn', user_id = null, anon_device_id = null, scan_id = null, results = '[]',
        lat = null, lon = null, place_from = null,
        confirmed_class_id = null, reviewed_by = null, reviewed_at = null, upload_expires_at = now()
    where c.status <> 'withdrawn'
      and (c.user_id = p_user or c.anon_device_id = p_device or c.id = any (p_ids))
    returning c.id, c.storage_path
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'path', g.storage_path)), '[]'::jsonb)
  from gone g where private.photo_exists(g.storage_path)
$$;

-- Withdraws the signed-in person's photos, those shared signed out with this device number, and those
-- with these ids (what the device remembers, whoever was signed in). Returns [{id, path}] of the images.
create function public.withdraw_photos(p_anon_device_id uuid default null, p_ids uuid[] default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if cardinality(p_ids) > 1000 then
    raise exception 'invalid: too many ids' using errcode = '22023';
  end if;
  return private.withdraw(auth.uid(), p_anon_device_id, p_ids);
end $$;

-- How often each species was confirmed around a place. For everybody.
--
-- Must not help anyone find the spot where one person saw a snake, often their home. Rounding only the
-- question would not do: by changing the radius a little at a time you could watch a count go up and so
-- measure the distance to one sighting. So both the question and the sightings are moved to the middle of
-- a 0.25 degree square (up to 28 km wide) before measuring. Nothing finer can come out, however often you ask.
-- A species is left out until 3 different devices or accounts have confirmed sightings in the area.
create function public.species_near(p_lat numeric, p_lon numeric, p_radius_km numeric default 50)
returns table (class_id text, sightings bigint)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_radius constant double precision := least(greatest(coalesce(p_radius_km, 50), 1), 300);
  v_lat    double precision;
  v_lon    double precision;
begin
  if (p_lat between -90 and 90 and p_lon between -180 and 180) is not true then
    raise exception 'invalid: place' using errcode = '22023';
  end if;
  v_lat := radians(round(p_lat * 4) / 4);
  v_lon := radians(round(p_lon * 4) / 4);
  return query
    select q.confirmed_class_id, count(*)
    from (
      select c.confirmed_class_id, coalesce(c.user_id, c.anon_device_id) as sender,
             radians(round(c.lat * 4) / 4) as lat, radians(round(c.lon * 4) / 4) as lon
      from public.photo_contributions c
      where c.status = 'confirmed' and c.lat is not null
    ) q
    where 2 * 6371 * asin(least(1, sqrt(
            sin((q.lat - v_lat) / 2) ^ 2 + cos(v_lat) * cos(q.lat) * sin((q.lon - v_lon) / 2) ^ 2
          ))) <= v_radius
    group by q.confirmed_class_id
    having count(distinct q.sender) >= 3
    order by count(*) desc, q.confirmed_class_id;
end $$;

-- However an account is deleted (in the app or by the owner in the dashboard), its photos are withdrawn.
create function private.withdraw_deleted_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform private.withdraw(old.id, null, null);
  return old;
end $$;

create trigger on_auth_user_deleted
  before delete on auth.users
  for each row execute function private.withdraw_deleted_user();

-- Used by the storage policies below.
create function private.photo_upload_allowed(p_path text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.photo_contributions c
    where c.storage_path = p_path and c.status = 'pending' and c.upload_expires_at > now()
  ) and not private.photo_exists(p_path)
$$;
create function private.photo_is_withdrawn(p_path text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.photo_contributions c where c.storage_path = p_path and c.status = 'withdrawn')
$$;
create function private.photo_admin_can_read(p_path text)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_admin()
     and exists (select 1 from public.photo_contributions c where c.storage_path = p_path and c.status <> 'withdrawn')
$$;

-- The app uploads and deletes with the public key only, so Storage never records an account as file owner.
create policy "upload a photo to a path just handed out" on storage.objects
  for insert to anon
  with check (bucket_id = 'photo-contributions' and private.photo_upload_allowed(name));

create policy "admins view shared photos" on storage.objects
  for select to authenticated
  using (bucket_id = 'photo-contributions' and private.photo_admin_can_read(name));

-- Anyone who knows the path may delete the file of a withdrawn photo; it has to go anyway.
-- Deleting also needs a select policy. That one is open only while Storage is handling a delete
-- request (Storage names each request in this setting), so withdrawn photos can't be listed or viewed.
create policy "delete withdrawn photos" on storage.objects
  for delete to anon
  using (bucket_id = 'photo-contributions' and private.photo_is_withdrawn(name));
create policy "find a withdrawn photo to delete it" on storage.objects
  for select to anon
  using (bucket_id = 'photo-contributions'
         and current_setting('storage.operation', true) in ('storage.object.delete', 'object.delete')
         and private.photo_is_withdrawn(name));

-- Removes the sign-in record; the profile and all scans go with it (on delete cascade).
-- Shared photos are withdrawn; returns [{id, path}] of the images, for the app to delete.
create function public.delete_my_account()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_user   uuid := auth.uid();
  v_photos jsonb;
begin
  if v_user is null then
    raise exception 'not_signed_in' using errcode = '42501';
  end if;
  v_photos := private.withdraw(v_user, null, null);
  delete from private.rate_limits
  where bucket in ('user:' || v_user || '/hour', 'user:' || v_user || '/day',
                   'photo-user:' || v_user || '/hour', 'photo-user:' || v_user || '/day');
  delete from auth.users where id = v_user;
  return v_photos;
end $$;

-- For the optional keep-alive job: a real database query that reveals nothing.
create function public.ping()
returns text language sql stable set search_path = '' as $$ select 'ok'::text $$;

-- ---------------------------------------------------------------------------
-- Admin statistics. Days are South African days.
-- ---------------------------------------------------------------------------

create function public.admin_overview()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  d0  constant timestamptz := private.sa_day_start(0);
  d7  constant timestamptz := private.sa_day_start(6);
  d30 constant timestamptz := private.sa_day_start(29);
begin
  perform private.require_admin();
  return (
    select jsonb_build_object(
      'users_total',      count(*),
      'users_new_today',  count(*) filter (where created_at >= d0),
      'users_new_7d',     count(*) filter (where created_at >= d7),
      'users_new_30d',    count(*) filter (where created_at >= d30),
      'users_active_7d',  count(*) filter (where last_seen_at >= d7),
      'users_active_30d', count(*) filter (where last_seen_at >= d30))
    from public.profiles
  ) || (
    select jsonb_build_object(
      'scans_total',         count(*),
      'scans_7d',            count(*) filter (where created_at >= d7),
      'scans_anonymous',     count(*) filter (where user_id is null),
      'scans_signed_in',     count(*) filter (where user_id is not null),
      'scans_dangerous',     count(*) filter (where danger_flag),
      'share_dangerous',     round(count(*) filter (where danger_flag)::numeric / nullif(count(*), 0), 4),
      'scans_with_feedback', count(feedback),
      'scans_wrong',         count(*) filter (where feedback = 'wrong'),
      -- Of the scans that got feedback, not of all scans: most people never answer.
      'share_wrong',         round(count(*) filter (where feedback = 'wrong')::numeric / nullif(count(feedback), 0), 4))
    from public.scans
  );
end $$;

create function public.admin_signups_by_day(p_days integer default 30)
returns table (day date, signups bigint)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_days  constant integer := least(greatest(coalesce(p_days, 30), 1), 366);
  v_today constant date := (now() at time zone 'Africa/Johannesburg')::date;
begin
  perform private.require_admin();
  return query
    select d.day, count(p.id)
    from (select v_today - n as day from generate_series(0, v_days - 1) n) d
    left join public.profiles p
      on (p.created_at at time zone 'Africa/Johannesburg')::date = d.day
     and p.created_at >= private.sa_day_start(v_days - 1)
    group by d.day
    order by d.day;
end $$;

-- p_days null = all time.
create function public.admin_top_species(p_limit integer default 10, p_days integer default null)
returns table (class_id text, scans bigint, share numeric, avg_probability numeric)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return query
    select s.top_class_id,
           count(*),
           round(count(*) / sum(count(*)) over (), 4),
           round(avg(s.top_probability)::numeric, 4)
    from public.scans s
    where p_days is null or s.created_at >= private.sa_day_start(least(greatest(p_days, 1), 3660) - 1)
    group by s.top_class_id
    order by count(*) desc, s.top_class_id
    limit least(greatest(coalesce(p_limit, 10), 1), 100);
end $$;

create function public.admin_recent_users(p_limit integer default 25, p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return jsonb_build_object(
    'total', (select count(*) from public.profiles),
    'users', coalesce((
      select jsonb_agg(jsonb_build_object(
               'display_name', u.display_name,
               'joined_at',    u.created_at,
               'last_seen_at', u.last_seen_at,
               'scan_count',   (select count(*) from public.scans s where s.user_id = u.id))
             order by u.created_at desc, u.id)
      from (
        select * from public.profiles
        order by created_at desc, id
        limit least(greatest(coalesce(p_limit, 25), 1), 100)
        offset greatest(coalesce(p_offset, 0), 0)
      ) u
    ), '[]'::jsonb));
end $$;

create function public.admin_most_wrong(p_limit integer default 10)
returns table (class_id text, wrong bigint, with_feedback bigint, share_wrong numeric, top_suggested_class_id text)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return query
    select s.top_class_id,
           count(*) filter (where s.feedback = 'wrong'),
           count(*),
           round(count(*) filter (where s.feedback = 'wrong')::numeric / count(*), 4),
           mode() within group (order by s.suggested_class_id)
             filter (where s.feedback = 'wrong' and s.suggested_class_id is not null)
    from public.scans s
    where s.feedback is not null
    group by s.top_class_id
    having count(*) filter (where s.feedback = 'wrong') > 0
    order by 2 desc, 4 desc, 1
    limit least(greatest(coalesce(p_limit, 10), 1), 100);
end $$;

-- Photos waiting for a decision, oldest first. The image itself: a signed URL for storage_path.
create function public.admin_pending_photos(p_limit integer default 25, p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return (
    with waiting as (
      select * from public.photo_contributions c
      where c.status = 'pending' and private.photo_exists(c.storage_path)
    ), page as (
      select w.*, s.feedback, s.suggested_class_id
      from waiting w
      left join public.scans s on s.id = w.scan_id
        and (s.user_id = w.user_id or s.anon_device_id = w.anon_device_id) -- ignore somebody else's scan id
      order by w.created_at, w.id
      limit least(greatest(coalesce(p_limit, 25), 1), 100)
      offset greatest(coalesce(p_offset, 0), 0)
    )
    select jsonb_build_object(
      'total', (select count(*) from waiting),
      'photos', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'id', p.id, 'created_at', p.created_at, 'storage_path', p.storage_path, 'results', p.results,
                 'source', p.source, 'model_version', p.model_version,
                 'lat', p.lat, 'lon', p.lon, 'place_from', p.place_from,
                 'feedback', p.feedback, 'suggested_class_id', p.suggested_class_id)
               order by p.created_at, p.id)
        from page p), '[]'::jsonb))
  );
end $$;

-- A class id confirms the photo as that class; null rejects it. A decision can be changed later.
-- False if there is no such photo, or it was withdrawn.
create function public.admin_review_photo(p_id uuid, p_class_id text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if p_class_id !~ '^([0-9]{1,10}|group:[a-z0-9_-]{1,40})$' then
    raise exception 'invalid: class id' using errcode = '22023';
  end if;
  update public.photo_contributions c
  set status = case when p_class_id is null then 'rejected' else 'confirmed' end,
      confirmed_class_id = p_class_id, reviewed_by = auth.uid(), reviewed_at = now()
  where c.id = p_id and c.status <> 'withdrawn' and private.photo_exists(c.storage_path);
  return found;
end $$;

-- ---------------------------------------------------------------------------
-- Access. Supabase grants everything to anon and authenticated by default: take it all back first.
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.scans enable row level security;
alter table public.photo_contributions enable row level security; -- no policies: only through functions

revoke all on public.profiles, public.scans, public.photo_contributions from public, anon, authenticated;
revoke all on all tables in schema private from public, anon, authenticated;
revoke all on all functions in schema private from public, anon, authenticated;

-- For the owner's export and purge scripts, which use the secret key.
grant select, delete on public.photo_contributions to service_role;

-- The storage policies run these as the caller. "private" itself stays closed, so they can't be called directly.
grant execute on function private.photo_upload_allowed(text), private.photo_is_withdrawn(text) to anon;
grant execute on function private.photo_admin_can_read(text) to authenticated;

grant select on public.profiles to authenticated;
grant update (display_name) on public.profiles to authenticated;       -- not is_admin
grant select, delete on public.scans to authenticated;
grant update (feedback, suggested_class_id) on public.scans to authenticated;

create policy "read own profile" on public.profiles
  for select to authenticated using (id = (select auth.uid()));

-- Second lock on is_admin: even if the column were ever granted by mistake, the value cannot change.
create policy "rename own profile" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()) and is_admin = (select public.is_admin()));

create policy "read own scans" on public.scans
  for select to authenticated using (user_id = (select auth.uid()));
create policy "delete own scans" on public.scans
  for delete to authenticated using (user_id = (select auth.uid()));
create policy "give feedback on own scans" on public.scans
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

revoke all on function
  public.is_admin(),
  public.touch_last_seen(),
  public.record_scan(jsonb, boolean, text, text, uuid, timestamptz, uuid, text, text),
  public.set_anon_feedback(uuid, uuid, text, text),
  public.delete_my_account(),
  public.ping(),
  public.start_photo_upload(uuid, uuid, uuid, jsonb, text, text, text, timestamptz, numeric, numeric, text),
  public.withdraw_photos(uuid, uuid[]),
  public.species_near(numeric, numeric, numeric),
  public.admin_pending_photos(integer, integer),
  public.admin_review_photo(uuid, text),
  public.admin_overview(),
  public.admin_signups_by_day(integer),
  public.admin_top_species(integer, integer),
  public.admin_recent_users(integer, integer),
  public.admin_most_wrong(integer)
from public, anon, authenticated;

grant execute on function
  public.record_scan(jsonb, boolean, text, text, uuid, timestamptz, uuid, text, text),
  public.set_anon_feedback(uuid, uuid, text, text),
  public.start_photo_upload(uuid, uuid, uuid, jsonb, text, text, text, timestamptz, numeric, numeric, text),
  public.withdraw_photos(uuid, uuid[]),
  public.species_near(numeric, numeric, numeric),
  public.ping()
to anon, authenticated;

-- The admin_* functions check for themselves that the caller is an admin.
grant execute on function
  public.is_admin(),
  public.touch_last_seen(),
  public.delete_my_account(),
  public.admin_overview(),
  public.admin_signups_by_day(integer),
  public.admin_top_species(integer, integer),
  public.admin_recent_users(integer, integer),
  public.admin_pending_photos(integer, integer),
  public.admin_review_photo(uuid, text),
  public.admin_most_wrong(integer)
to authenticated;

commit;
