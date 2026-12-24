-- Snake ID backend: profiles, scan metadata, admin statistics.
--
-- What is stored: display name, dates, and the result of each scan (species ids and probabilities).
-- What is never stored here: photos, location, IP addresses, phone or browser details.
--
-- The browser key ("anon" / "publishable") is public, so everything below assumes a hostile caller:
--   * every table has row level security and the narrowest possible grants;
--   * scans can only be added through record_scan(), which validates and rate limits;
--   * the only thing a signed-out caller can change is the feedback on their own recent scan;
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
  v_clean  jsonb := '[]'::jsonb;
  v_seen   text[] := '{}';
  v_sum    numeric := 0;
  v_top_id text;
  v_top_p  numeric := -1;
  v_item   jsonb;
  v_cid    text;
  v_p      numeric;
begin
  if p_anon_device_id is not null then
    v_user := null;
  elsif v_user is null or not exists (select 1 from public.profiles p where p.id = v_user) then
    -- The second case is a token that outlived its deleted account.
    raise exception 'not_signed_in' using errcode = '42501';
  end if;

  if p_results is null or octet_length(p_results::text) > 1024 or jsonb_typeof(p_results) <> 'array' then
    raise exception 'invalid_scan: results' using errcode = '22023';
  end if;
  if jsonb_array_length(p_results) not between 1 and 5 then
    raise exception 'invalid_scan: results must have 1 to 5 entries' using errcode = '22023';
  end if;

  for v_item in select e from jsonb_array_elements(p_results) e loop
    if jsonb_typeof(v_item) <> 'object'
       or jsonb_typeof(v_item -> 'id') is distinct from 'string'
       or jsonb_typeof(v_item -> 'p') is distinct from 'number' then
      raise exception 'invalid_scan: result entry' using errcode = '22023';
    end if;
    v_cid := v_item ->> 'id';
    v_p := (v_item ->> 'p')::numeric;
    if v_cid !~ c_class or v_cid = any (v_seen) or v_p < 0 or v_p > 1 then
      raise exception 'invalid_scan: result entry' using errcode = '22023';
    end if;
    v_p := round(v_p, 4);
    v_seen := v_seen || v_cid;
    v_sum := v_sum + v_p;
    -- Rebuilt from the two known fields, so nothing else can be smuggled in.
    v_clean := v_clean || jsonb_build_array(jsonb_build_object('id', v_cid, 'p', v_p));
    if v_p > v_top_p then
      v_top_id := v_cid;
      v_top_p := v_p;
    end if;
  end loop;

  if v_sum > 1.01 then
    raise exception 'invalid_scan: probabilities add up to more than 1' using errcode = '22023';
  end if;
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

-- Removes the sign-in record; the profile and all scans go with it (on delete cascade).
create function public.delete_my_account()
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then
    raise exception 'not_signed_in' using errcode = '42501';
  end if;
  delete from private.rate_limits
  where bucket in ('user:' || v_user || '/hour', 'user:' || v_user || '/day');
  delete from auth.users where id = v_user;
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

-- ---------------------------------------------------------------------------
-- Access. Supabase grants everything to anon and authenticated by default: take it all back first.
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.scans enable row level security;

revoke all on public.profiles, public.scans from public, anon, authenticated;
revoke all on all tables in schema private from public, anon, authenticated;
revoke all on all functions in schema private from public, anon, authenticated;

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
  public.admin_overview(),
  public.admin_signups_by_day(integer),
  public.admin_top_species(integer, integer),
  public.admin_recent_users(integer, integer),
  public.admin_most_wrong(integer)
from public, anon, authenticated;

grant execute on function
  public.record_scan(jsonb, boolean, text, text, uuid, timestamptz, uuid, text, text),
  public.set_anon_feedback(uuid, uuid, text, text),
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
  public.admin_most_wrong(integer)
to authenticated;

commit;
