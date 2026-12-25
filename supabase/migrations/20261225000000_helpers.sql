-- Snake removers, snake experts and other helpers who sign up in the app, the photos that everyone may see, and the
-- people to thank.
--
-- Anyone can sign up, but nothing happens until the owner approves it on the "Sign-ups" page of the app.
-- To become the owner: sign up in the app, then set "is_owner" on that row in the Supabase Table Editor.
-- See docs/SNAKE-PEOPLE.md.
--
-- There are no accounts or passwords. The phone makes a random key of 64 characters, and only its hash is stored here.
-- Whoever has the key can change or remove that sign-up and, once approved, name photos.
--
-- The phone number of a remover is public after approval, because that is the point. The number of somebody who only
-- names photos is never given out. Places are rounded to about 11 km.

begin;

create type public.helper_status as enum ('waiting', 'approved', 'refused');

create table public.helpers (
  id              uuid primary key default gen_random_uuid(),
  created_at      timestamptz not null default now(),
  status          public.helper_status not null default 'waiting',
  name            text not null check (char_length(name) between 2 and 80),
  phone           text check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  country         text not null check (country ~ '^[A-Z]{2}$'),
  area            text not null check (char_length(area) between 2 and 80),
  about           text check (char_length(about) <= 500),
  removes_snakes  boolean not null,
  names_photos    boolean not null,
  other_help      boolean not null,
  -- Shown on the "Thank you" page, only when they ask for it: name, country, link and a small picture.
  thank_me        boolean not null,
  link            text check (link ~ '^https://[A-Za-z0-9.-]+\.[A-Za-z]{2,}(/[^[:space:]<>"]*)?$' and char_length(link) <= 200),
  avatar          text check (avatar ~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+=*$' and char_length(avatar) <= 40000),
  is_owner        boolean not null default false,
  charges         text check (charges in ('free', 'fee', 'depends')),
  lat             numeric(3,1) check (lat between -90 and 90),
  lon             numeric(4,1) check (lon between -180 and 180),
  -- phone: where the phone was. area: the middle of a province or country, so distances mean little.
  place_from      text check (place_from in ('phone', 'area')),
  consent_version text not null check (consent_version ~ '^[A-Za-z0-9._+-]{1,40}$'),
  key_hash        text not null unique check (key_hash ~ '^[0-9a-f]{64}$'),
  check (removes_snakes or names_photos or other_help),
  check (phone is not null or not (removes_snakes or names_photos)),
  check (num_nonnulls(lat, lon, place_from) in (0, 3)),
  check (not removes_snakes or lat is not null)
);
create index helpers_status_idx on public.helpers (status, created_at);

-- What each expert said a photo shows. Empty class_id: "I cannot tell".
create table public.photo_names (
  photo_id   uuid not null references public.photo_contributions (id) on delete cascade,
  helper_id  uuid not null references public.helpers (id) on delete cascade,
  class_id   text check (class_id ~ '^([0-9]{1,10}|group:[a-z0-9_-]{1,40})$'),
  created_at timestamptz not null default now(),
  primary key (photo_id, helper_id)
);
create index photo_names_helper_idx on public.photo_names (helper_id);

alter table public.helpers enable row level security;      -- no policies: only through functions
alter table public.photo_names enable row level security;
revoke all on public.helpers, public.photo_names from public, anon, authenticated;

create function private.key_hash(p_key text)
returns text language plpgsql immutable set search_path = '' as $$
begin
  if p_key is null or p_key !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid: key' using errcode = '22023';
  end if;
  return encode(sha256(convert_to(p_key, 'UTF8')), 'hex');
end $$;

create function private.clean_text(p_text text, p_max integer)
returns text language sql immutable set search_path = '' as $$
  select nullif(btrim(left(btrim(regexp_replace(p_text, '[[:cntrl:]]+', ' ', 'g')), p_max)), '')
$$;

-- Sign up, or change an earlier sign-up made with the same key. Every change must be approved again, so an approved
-- number cannot quietly be swapped for another one. Somebody who was refused stays refused. The owner does not have to approve their own changes.
create function public.register_helper(
  p_key text, p_name text, p_phone text, p_country text, p_area text, p_about text,
  p_removes_snakes boolean, p_names_photos boolean, p_other_help boolean, p_charges text,
  p_thank_me boolean, p_link text, p_avatar text,
  p_lat numeric, p_lon numeric, p_place_from text, p_consent_version text
)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_hash   text := private.key_hash(p_key);
  v_status public.helper_status;
begin
  perform private.hit('helper-key:' || v_hash, 'day', 20);
  perform private.hit('helper-all', 'hour', 60);
  perform private.hit('helper-all', 'day', 300);
  if (select count(*) from public.helpers h where h.status = 'waiting') >= 2000 then
    raise exception 'full' using errcode = 'PT507';
  end if;

  insert into public.helpers as h (key_hash, name, phone, country, area, about, removes_snakes, names_photos, other_help,
                                   thank_me, link, avatar, charges, lat, lon, place_from, consent_version)
  values (v_hash, private.clean_text(p_name, 80), p_phone, p_country, private.clean_text(p_area, 80),
          private.clean_text(p_about, 500), p_removes_snakes, p_names_photos, p_other_help,
          p_thank_me, case when p_thank_me then p_link end, case when p_thank_me then p_avatar end,
          case when p_removes_snakes then p_charges end,
          round(p_lat, 1), round(p_lon, 1), p_place_from, p_consent_version)
  on conflict (key_hash) do update set
    name = excluded.name, phone = excluded.phone, country = excluded.country, area = excluded.area,
    about = excluded.about, removes_snakes = excluded.removes_snakes, names_photos = excluded.names_photos,
    other_help = excluded.other_help, thank_me = excluded.thank_me, link = excluded.link, avatar = excluded.avatar,
    charges = excluded.charges, lat = excluded.lat, lon = excluded.lon, place_from = excluded.place_from,
    consent_version = excluded.consent_version,
    status = case when h.status = 'refused' or h.is_owner then h.status else 'waiting' end
  returning h.status into v_status;
  return v_status;
end $$;

-- What this key signed up with, or null.
create function public.my_helper(p_key text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('status', h.status, 'name', h.name, 'phone', h.phone, 'country', h.country, 'area', h.area,
    'about', h.about, 'removes_snakes', h.removes_snakes, 'names_photos', h.names_photos, 'other_help', h.other_help,
    'thank_me', h.thank_me, 'link', h.link, 'avatar', h.avatar, 'is_owner', h.is_owner, 'charges', h.charges,
    'lat', h.lat, 'lon', h.lon, 'place_from', h.place_from,
    'named', (select count(*) from public.photo_names n where n.helper_id = h.id))
  from public.helpers h where h.key_hash = private.key_hash(p_key)
$$;

create function public.delete_helper(p_key text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  delete from public.helpers where key_hash = private.key_hash(p_key);
  return found;
end $$;

-- The public list. The phone works out who is closest, so nobody learns where the caller is.
create function public.snake_removers()
returns table (name text, phone text, country text, area text, charges text, lat numeric, lon numeric, place_from text)
language sql stable security definer set search_path = '' as $$
  select h.name, h.phone, h.country, h.area, h.charges, h.lat, h.lon, h.place_from
  from public.helpers h where h.status = 'approved' and h.removes_snakes
  order by h.country, h.name limit 5000
$$;

create function public.people_to_thank()
returns table (name text, country text, link text, avatar text, removes_snakes boolean, names_photos boolean, other_help boolean, named bigint)
language sql stable security definer set search_path = '' as $$
  select h.name, h.country, h.link, h.avatar, h.removes_snakes, h.names_photos, h.other_help,
         (select count(*) from public.photo_names n where n.helper_id = h.id and n.class_id is not null)
  from public.helpers h where h.status = 'approved' and h.thank_me
  order by h.created_at limit 500
$$;

-- ---- the owner -------------------------------------------------------------------------

create function private.require_owner(p_key text)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.helpers h where h.key_hash = private.key_hash(p_key) and h.is_owner) then
    raise exception 'owner_only' using errcode = '42501';
  end if;
end $$;

-- Everybody who signed up, the ones who wait first.
create function public.owner_sign_ups(p_key text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_owner(p_key);
  return coalesce((select jsonb_agg(to_jsonb(x)) from (
    select h.id, h.created_at, h.status, h.name, h.phone, h.country, h.area, h.about, h.removes_snakes, h.names_photos,
           h.other_help, h.thank_me, h.link, h.avatar, h.charges,
           (select count(*) from public.photo_names n where n.helper_id = h.id) as named
    from public.helpers h where not h.is_owner
    order by h.status, h.created_at limit 200) x), '[]'::jsonb);
end $$;

create function public.owner_decide(p_key text, p_id uuid, p_approve boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_owner(p_key);
  update public.helpers set status = case when p_approve then 'approved' else 'refused' end::public.helper_status
  where id = p_id and not is_owner;
  return found;
end $$;

-- ---- naming photos ---------------------------------------------------------------------

create function private.require_expert(p_key text)
returns uuid language plpgsql stable security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  select h.id into v_id from public.helpers h
  where h.key_hash = private.key_hash(p_key) and h.status = 'approved' and h.names_photos;
  if v_id is null then
    raise exception 'experts_only' using errcode = '42501';
  end if;
  return v_id;
end $$;

-- Photos this expert has not named yet. Only for the "photos-to-name" function, which adds an address for each picture
-- that works for 10 minutes. The photo's id stays secret, because it is also the proof for withdrawing the photo: experts
-- get the file name instead. The place is rounded to half a degree (about 55 km): enough to know the region.
create function public.photos_to_name(p_key text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_helper uuid := private.require_expert(p_key);
begin
  perform private.hit('expert-list:' || v_helper, 'hour', 120);
  return (
    with waiting as (
      select c.* from public.photo_contributions c
      where c.status = 'pending' and private.photo_exists(c.storage_path)
        and not exists (select 1 from public.photo_names n where n.photo_id = c.id and n.helper_id = v_helper)
    ), page as (
      select w.*, s.suggested_class_id,
             (select count(*) from public.photo_names n where n.photo_id = w.id and n.class_id is not null) as names
      from waiting w
      left join public.scans s on s.id = w.scan_id and (s.user_id = w.user_id or s.anon_device_id = w.anon_device_id)
      order by names desc, w.created_at, w.id -- first the photos that need only one more name
      limit 10
    )
    select jsonb_build_object(
      'total', (select count(*) from waiting),
      'photos', coalesce((select jsonb_agg(jsonb_build_object(
          'path', p.storage_path, 'results', p.results, 'suggested', p.suggested_class_id,
          'lat', round(p.lat * 2) / 2, 'lon', round(p.lon * 2) / 2)
        order by p.names desc, p.created_at, p.id) from page p), '[]'::jsonb))
  );
end $$;

-- An expert names a photo, or says "cannot tell" with an empty class. A photo is confirmed once two experts agree and
-- they outnumber those who disagree. Agreeing on group:other ("nothing here") rejects it. One expert is enough for
-- group:private, which means that it shows a person, a house or a number plate.
create function public.name_photo(p_key text, p_file uuid, p_class_id text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_helper uuid := private.require_expert(p_key);
  v_id     uuid;
  v_status text;
  v_agree  bigint;
  v_all    bigint;
begin
  perform private.hit('expert:' || v_helper, 'hour', 300);
  if p_class_id !~ '^([0-9]{1,10}|group:[a-z0-9_-]{1,40})$' then
    raise exception 'invalid: class id' using errcode = '22023';
  end if;
  -- The lock makes two experts who answer at the same moment count each other.
  select c.id, c.status into v_id, v_status from public.photo_contributions c where c.storage_path = p_file || '.jpg' for update;
  if v_status is distinct from 'pending' then
    return 'closed'; -- withdrawn, or already decided
  end if;

  if p_class_id = 'group:private' then
    update public.photo_contributions set status = 'rejected', reviewed_at = now() where id = v_id;
    return 'agreed';
  end if;

  insert into public.photo_names (photo_id, helper_id, class_id) values (v_id, v_helper, p_class_id)
  on conflict (photo_id, helper_id) do update set class_id = excluded.class_id, created_at = now();

  select count(*) filter (where n.class_id = p_class_id), count(n.class_id) into v_agree, v_all
  from public.photo_names n join public.helpers h on h.id = n.helper_id
  where n.photo_id = v_id and h.status = 'approved';
  if p_class_id is null or v_agree < 2 or v_agree * 2 <= v_all then
    return 'saved';
  end if;
  update public.photo_contributions
  set status = case when p_class_id = 'group:other' then 'rejected' else 'confirmed' end,
      confirmed_class_id = case when p_class_id = 'group:other' then null else p_class_id end, reviewed_at = now()
  where id = v_id;
  return 'agreed';
end $$;

-- Photos that everyone may see: only from people who agreed to the terms of 25 December 2026 or later, and only after an
-- approved expert has looked at the picture and named an animal in it. No id, person, place or date.
create function public.photos_to_show()
returns jsonb language sql stable security definer set search_path = '' as $$
  with ok as (
    select c.*, (select count(*) from public.photo_names n join public.helpers h on h.id = n.helper_id
                 where n.photo_id = c.id and h.status = 'approved' and n.class_id is not null and n.class_id <> 'group:other') as names
    from public.photo_contributions c
    where c.status in ('pending', 'confirmed') and c.consent_version ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      and c.consent_version >= '2026-12-25' and private.photo_exists(c.storage_path)
  ), waiting as (
    select * from ok where status = 'pending' and names > 0 order by created_at desc, id limit 12
  ), named as (
    select * from ok where status = 'confirmed' order by reviewed_at desc nulls last, id limit 24
  )
  select jsonb_build_object(
    'waiting', coalesce((select jsonb_agg(jsonb_build_object('path', w.storage_path, 'guess', w.results -> 0 ->> 'id')
                                          order by w.created_at desc, w.id) from waiting w), '[]'::jsonb),
    'named', coalesce((select jsonb_agg(jsonb_build_object('path', w.storage_path, 'class_id', w.confirmed_class_id)
                                        order by w.reviewed_at desc nulls last, w.id) from named w), '[]'::jsonb))
$$;

revoke all on function
  private.key_hash(text), private.clean_text(text, integer), private.require_expert(text), private.require_owner(text),
  public.register_helper(text, text, text, text, text, text, boolean, boolean, boolean, text, boolean, text, text, numeric, numeric, text, text),
  public.my_helper(text), public.delete_helper(text), public.snake_removers(),
  public.photos_to_name(text), public.photos_to_show(), public.name_photo(text, uuid, text), public.people_to_thank(),
  public.owner_sign_ups(text), public.owner_decide(text, uuid, boolean)
from public, anon, authenticated;

grant execute on function
  public.register_helper(text, text, text, text, text, text, boolean, boolean, boolean, text, boolean, text, text, numeric, numeric, text, text),
  public.my_helper(text), public.delete_helper(text), public.snake_removers(), public.name_photo(text, uuid, text),
  public.people_to_thank(), public.owner_sign_ups(text), public.owner_decide(text, uuid, boolean)
to anon, authenticated;
grant execute on function public.photos_to_name(text), public.photos_to_show() to service_role;

commit;
