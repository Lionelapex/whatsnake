-- Every check runs as the role the API would use. Prints "ok" or "FAILED" lines; run.sh counts them.
\set ON_ERROR_STOP on
set client_min_messages = notice;

create schema t;
grant usage on schema t to anon, authenticated;

create function t.ok(p_ok boolean, p_name text) returns void language plpgsql as $$
begin
  raise notice '% - %', case when p_ok is true then 'ok' else 'FAILED' end, p_name;
end $$;

create function t.is(p_got anyelement, p_want anyelement, p_name text) returns void language plpgsql as $$
begin
  if p_got is not distinct from p_want then raise notice 'ok - %', p_name;
  else raise notice 'FAILED - % (got %, wanted %)', p_name, p_got, p_want; end if;
end $$;

create function t.throws(p_sql text, p_state text, p_name text) returns void language plpgsql as $$
begin
  execute p_sql;
  raise notice 'FAILED - % (no error)', p_name;
exception when others then
  if sqlstate = p_state then raise notice 'ok - %', p_name;
  else raise notice 'FAILED - % (got % %)', p_name, sqlstate, sqlerrm; end if;
end $$;

create function t.rows(p_sql text) returns bigint language plpgsql as $$
declare n bigint;
begin
  execute p_sql;
  get diagnostics n = row_count;
  return n;
end $$;

-- Become a signed-in user / a visitor / the test superuser again.
create function t.login(p_id text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-8000-0000000000' || p_id, 'role', 'authenticated')::text, false);
  perform set_config('role', 'authenticated', false);
end $$;
create function t.visitor() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"role":"anon"}', false);
  perform set_config('role', 'anon', false);
end $$;

\o /dev/null

-- ---- sign-up ---------------------------------------------------------------
set role supabase_auth_admin; -- the role that inserts users on Supabase
insert into auth.users (id, email, raw_user_meta_data, created_at) values
  ('00000000-0000-4000-8000-0000000000aa', 'a@example.test', '{"full_name":"User A","avatar_url":"https://x.test/a.png"}', now()),
  ('00000000-0000-4000-8000-0000000000bb', 'b@example.test', '{"name":"User B","is_admin":true}', now()),
  ('00000000-0000-4000-8000-0000000000cc', 'c@example.test', '{"name":"The Admin"}', now()),
  ('00000000-0000-4000-8000-0000000000dd', 'd@example.test', null, now());
insert into auth.users (id, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000ff', jsonb_build_object('name', E'  \n' || repeat('x', 500)));
reset role;
select t.is((select count(*) from public.profiles), 6::bigint, 'sign-up creates a profile, and earlier accounts are included');
select t.is((select display_name from public.profiles where id::text like '%aa'), 'User A', 'profile gets the display name');
select t.is((select char_length(display_name) from public.profiles where id::text like '%ff'), 80, 'an overlong name is cut, sign-up still works');
select t.is((select display_name from public.profiles where id::text like '%dd'), null::text, 'sign-up works without a name');
select t.ok(not exists (select 1 from public.profiles where is_admin), 'nobody is admin by default, whatever the sign-up data says');
select t.ok(not exists (select 1 from information_schema.columns where table_schema = 'public'
  and (table_name, column_name) not in (('photo_contributions', 'lat'), ('photo_contributions', 'lon'), ('helpers', 'lat'), ('helpers', 'lon'))
  and column_name ~ 'email|image|^lat|^lon|location|address'), 'no column for email or address; a place only on shared photos and sign-ups of snake people');

-- The documented first-admin statement (docs/SETUP-SUPABASE.md).
set role migrator;
update public.profiles set is_admin = true
where id = (select id from auth.users where lower(email) = lower('C@example.test'));
reset role;
select t.is((select count(*) from public.profiles where is_admin), 1::bigint, 'the documented statement makes exactly one admin');

-- ---- signed-in users see only their own data --------------------------------
select t.login('aa');
select public.record_scan('[{"id":"30851","p":0.8},{"id":"group:lizard","p":0.1}]', true, 'camera', 'v1', '11111111-0000-4000-8000-000000000001');
select public.record_scan('[{"id":"100","p":0.12345678}]', false, 'upload', 'v1', '11111111-0000-4000-8000-000000000002');
select public.record_scan('[{"id":"100","p":0.5}]', false, 'upload', 'v1', '11111111-0000-4000-8000-000000000002');
select t.is((select count(*) from public.scans), 2::bigint, 'A sees A''s scans; a repeated upload is not counted twice');
select t.is((select top_class_id || ' ' || top_probability from public.scans where top_class_id = '100'), '100 0.1235', 'top match is worked out on the server');
select t.is((select count(*) from public.profiles), 1::bigint, 'A sees only A''s profile');

select t.login('bb');
select public.record_scan('[{"id":"200","p":0.2},{"id":"100","p":0.7}]', false, 'camera', 'v1', '22222222-0000-4000-8000-000000000001');
select t.is((select top_class_id from public.scans), '100', 'B sees only B''s scan, and the top match is the largest, not the first');
select t.is((select count(*) from public.scans where user_id::text like '%aa'), 0::bigint, 'B cannot read A''s scans');
select t.is(t.rows($$delete from public.scans where user_id::text like '%aa'$$), 0::bigint, 'B cannot delete A''s scans');
select t.is(t.rows($$update public.scans set feedback = 'wrong' where user_id::text like '%aa'$$), 0::bigint, 'B cannot give feedback on A''s scans');
select t.is(t.rows($$update public.scans set feedback = 'wrong', suggested_class_id = '300'$$), 1::bigint, 'B can give feedback on B''s own scan');
select t.throws($$update public.scans set feedback = 'hello'$$, '23514', 'feedback must be a known value');
select t.throws($$update public.scans set suggested_class_id = '<script>'$$, '23514', 'suggestion must look like a class id');
select t.throws($$update public.scans set results = '[]'$$, '42501', 'results cannot be changed afterwards');
select t.throws($$update public.scans set user_id = '00000000-0000-4000-8000-0000000000aa'$$, '42501', 'a scan cannot be handed to someone else');
select t.throws($$insert into public.scans (user_id, top_class_id, top_probability, results, danger_flag, source, model_version)
  values ('00000000-0000-4000-8000-0000000000bb', '1', 1, '[]', false, 'camera', 'v1')$$, '42501', 'no direct insert, only record_scan');

-- ---- nobody can promote themselves -------------------------------------------
select t.throws($$update public.profiles set is_admin = true$$, '42501', 'signed-in user cannot set is_admin');
select t.throws($$update public.profiles set display_name = 'x', is_admin = true$$, '42501', 'not together with an allowed column either');
select t.throws($$insert into public.profiles (id, is_admin) values ('00000000-0000-4000-8000-0000000000bb', true)
  on conflict (id) do update set is_admin = true$$, '42501', 'not through upsert');
select t.throws($$delete from public.profiles$$, '42501', 'profile rows cannot be deleted directly');
select t.is(t.rows($$update public.profiles set display_name = 'B renamed'$$), 1::bigint, 'user can correct their own name (and only theirs)');
select t.is(public.is_admin(), false, 'is_admin() is false for a normal user');
reset role;
-- Even if someone grants the column by mistake later, the policy still holds.
grant update (is_admin) on public.profiles to authenticated;
select t.login('bb');
select t.throws($$update public.profiles set is_admin = true$$, '42501', 'policy alone also blocks self-promotion');
reset role;
revoke update (is_admin) on public.profiles from authenticated;
-- (a column-level revoke must leave the display_name grant intact)
select t.visitor();
select t.throws($$update public.profiles set is_admin = true$$, '42501', 'visitor cannot set is_admin');

-- ---- visitors ------------------------------------------------------------------
select t.throws($$select * from public.scans$$, '42501', 'visitor cannot read scans');
select t.throws($$select * from public.profiles$$, '42501', 'visitor cannot read profiles');
select t.throws($$delete from public.scans$$, '42501', 'visitor cannot delete scans');
select t.throws($$update public.scans set feedback = 'wrong'$$, '42501', 'visitor cannot change scans');
select t.throws($$insert into public.scans (anon_device_id, top_class_id, top_probability, results, danger_flag, source, model_version)
  values (gen_random_uuid(), '1', 1, '[]', false, 'camera', 'v1')$$, '42501', 'visitor cannot insert directly');
select t.throws($$select * from private.rate_limits$$, '42501', 'visitor cannot reach the private schema');
select t.throws($$select public.delete_my_account()$$, '42501', 'visitor cannot call delete_my_account');
select t.throws($$select public.touch_last_seen()$$, '42501', 'visitor cannot call touch_last_seen');
select t.throws($$select public.record_scan('[{"id":"1","p":1}]', false, 'camera', 'v1')$$, '42501', 'visitor must send a device number');
select t.is(public.ping(), 'ok', 'ping works for the keep-alive job');

-- ---- strict validation ------------------------------------------------------------
create temp table bad (what text, args text);
insert into bad values
  ('null results',         $$null, false, 'camera', 'v1'$$),
  ('results not a list',   $$'{"id":"1","p":1}', false, 'camera', 'v1'$$),
  ('empty results',        $$'[]', false, 'camera', 'v1'$$),
  ('six results',          $$'[{"id":"1","p":0},{"id":"2","p":0},{"id":"3","p":0},{"id":"4","p":0},{"id":"5","p":0},{"id":"6","p":0}]', false, 'camera', 'v1'$$),
  ('oversized results',    $$jsonb_build_array(jsonb_build_object('id','1','p',1,'x',repeat('a',5000))), false, 'camera', 'v1'$$),
  ('bad class id',         $$'[{"id":"<b>","p":1}]', false, 'camera', 'v1'$$),
  ('class id with newline',$$jsonb_build_array(jsonb_build_object('id',E'1\n','p',1)), false, 'camera', 'v1'$$),
  ('duplicate class',      $$'[{"id":"1","p":0.1},{"id":"1","p":0.1}]', false, 'camera', 'v1'$$),
  ('probability above 1',  $$'[{"id":"1","p":1.5}]', false, 'camera', 'v1'$$),
  ('negative probability', $$'[{"id":"1","p":-0.1}]', false, 'camera', 'v1'$$),
  ('probability as text',  $$'[{"id":"1","p":"0.5"}]', false, 'camera', 'v1'$$),
  ('missing probability',  $$'[{"id":"1"}]', false, 'camera', 'v1'$$),
  ('entry is not an object',$$'[1]', false, 'camera', 'v1'$$),
  ('sum above 1',          $$'[{"id":"1","p":0.9},{"id":"2","p":0.9}]', false, 'camera', 'v1'$$),
  ('null danger flag',     $$'[{"id":"1","p":1}]', null, 'camera', 'v1'$$),
  ('unknown source',       $$'[{"id":"1","p":1}]', false, 'fax', 'v1'$$),
  ('null source',          $$'[{"id":"1","p":1}]', false, null, 'v1'$$),
  ('bad model version',    $$'[{"id":"1","p":1}]', false, 'camera', 'v1; drop table'$$),
  ('unknown feedback',     $$'[{"id":"1","p":1}]', false, 'camera', 'v1', p_feedback => 'x'$$),
  ('bad suggestion',       $$'[{"id":"1","p":1}]', false, 'camera', 'v1', p_suggested_class_id => 'x y'$$);
select t.throws(format('select public.record_scan(%s, p_anon_device_id => gen_random_uuid())', args), '22023', 'rejected: ' || what) from bad;

select public.record_scan('[{"id":"1","p":1,"photo":"data:..."}]', false, 'camera', 'v1', 'aaaaaaaa-0000-4000-8000-000000000001',
  now() - interval '400 days', 'dddddddd-0000-4000-8000-000000000001');
select public.record_scan('[{"id":"1","p":1}]', false, 'camera', 'v1', 'aaaaaaaa-0000-4000-8000-000000000002',
  now() - interval '3 days', 'dddddddd-0000-4000-8000-000000000001');
select t.login('aa');
select public.record_scan('[{"id":"1","p":1}]', false, 'camera', 'v1', 'aaaaaaaa-0000-4000-8000-000000000003',
  null, 'dddddddd-0000-4000-8000-000000000001');
select t.is((select count(*) from public.scans), 2::bigint, 'a scan sent as anonymous stays unlinked even when signed in');
reset role;
select t.is((select results from public.scans where id = 'aaaaaaaa-0000-4000-8000-000000000001'), '[{"id":"1","p":1}]'::jsonb, 'extra fields are dropped');
select t.ok((select created_at > now() - interval '1 minute' from public.scans where id = 'aaaaaaaa-0000-4000-8000-000000000001'), 'an absurd scan time is replaced by now');
select t.ok((select created_at < now() - interval '2 days' from public.scans where id = 'aaaaaaaa-0000-4000-8000-000000000002'), 'an offline scan keeps its own time');
select t.is((select count(*) from public.scans where user_id is null), 3::bigint, 'three anonymous scans stored');

-- ---- rate limits --------------------------------------------------------------------
truncate private.rate_limits;
select t.visitor();
select public.record_scan('[{"id":"1","p":1}]', false, 'camera', 'v1', p_anon_device_id => 'dddddddd-0000-4000-8000-000000000002') from generate_series(1, 20);
select t.throws($$select public.record_scan('[{"id":"1","p":1}]', false, 'camera', 'v1', p_anon_device_id => 'dddddddd-0000-4000-8000-000000000002')$$, 'PT429', 'device: scan 21 in an hour is refused');
select t.throws($$select public.record_scan('[{"id":"1","p":1}]', false, 'camera', 'v1', p_scanned_at => now() - interval '5 days', p_anon_device_id => 'dddddddd-0000-4000-8000-000000000002')$$, 'PT429', 'device: backdating does not get around it');
select public.record_scan('[{"id":"1","p":1}]', false, 'camera', 'v1', p_anon_device_id => 'dddddddd-0000-4000-8000-000000000003');
select t.ok(true, 'device: another device is not affected');
reset role;
update private.rate_limits set hits = 1000 where bucket = 'anon/hour';
select t.visitor();
select t.throws($$select public.record_scan('[{"id":"1","p":1}]', false, 'camera', 'v1', p_anon_device_id => gen_random_uuid())$$, 'PT429', 'all visitors together: hourly ceiling holds with a fresh device number');
select t.login('aa');
select public.record_scan('[{"id":"1","p":1}]', false, 'camera', 'v1');
select t.ok(true, 'the visitor ceiling does not affect signed-in users');
reset role;
update private.rate_limits set hits = 5000 where bucket = 'anon/day';
update private.rate_limits set hits = 0 where bucket = 'anon/hour';
select t.visitor();
select t.throws($$select public.record_scan('[{"id":"1","p":1}]', false, 'camera', 'v1', p_anon_device_id => gen_random_uuid())$$, 'PT429', 'all visitors together: daily ceiling holds');
select t.login('aa');
select public.record_scan('[{"id":"1","p":1}]', false, 'camera', 'v1') from generate_series(1, 119);
delete from public.scans;
select t.throws($$select public.record_scan('[{"id":"1","p":1}]', false, 'camera', 'v1')$$, 'PT429', 'user: limit holds even after deleting the scans');
reset role;
insert into private.rate_limits values ('old', now() - interval '5 days', 1);
select t.login('bb');
select public.record_scan('[{"id":"100","p":1}]', false, 'camera', 'v1');
reset role;
select t.ok(not exists (select 1 from private.rate_limits where bucket = 'old'), 'old counters are swept');

-- ---- feedback while signed out -----------------------------------------------------------
truncate private.rate_limits;
insert into public.scans (id, user_id, anon_device_id, created_at, top_class_id, top_probability, results, danger_flag, source, model_version)
select ('fbfbfbfb-0000-4000-8000-00000000000' || n)::uuid, u::uuid, d::uuid, now() - age::interval, '30851', 0.9, '[]', true, 'camera', 'v1'
from (values
  (1, null, 'dddddddd-0000-4000-8000-0000000000f1', '1 hour'),
  (2, null, 'dddddddd-0000-4000-8000-0000000000f2', '1 hour'),
  (3, null, 'dddddddd-0000-4000-8000-0000000000f1', '7 days 1 minute'),
  (4, null, 'dddddddd-0000-4000-8000-0000000000f1', '6 days 23 hours'),
  (5, '00000000-0000-4000-8000-0000000000bb', null, '1 hour')
) as x (n, u, d, age);
create temp table before_feedback as select * from public.scans;
create function t.fb(n text, device text, fb text default 'wrong', sug text default null) returns boolean language sql as $$
  select public.set_anon_feedback(('fbfbfbfb-0000-4000-8000-00000000000' || n)::uuid, ('dddddddd-0000-4000-8000-0000000000' || device)::uuid, fb, sug)
$$;
select t.visitor();
select t.is(t.fb('1', 'f1', 'wrong', '555'), true, 'feedback: visitor can mark their own scan');
select t.is(t.fb('4', 'f1', 'right'), true, 'feedback: still works just inside 7 days');
select t.is(t.fb('3', 'f1'), false, 'feedback: refused after 7 days');
select t.is(t.fb('2', 'f1'), false, 'feedback: wrong device answers false');
select t.is(t.fb('9', 'f1'), false, 'feedback: no such scan answers exactly the same');
select t.is(t.fb('5', 'f1'), false, 'feedback: a signed-in person''s scan cannot be touched');
select t.throws($$select t.fb('1', 'f1', null)$$, '22023', 'feedback: null is refused');
select t.throws($$select t.fb('1', 'f1', 'great')$$, '22023', 'feedback: unknown value is refused');
select t.throws($$select t.fb('1', 'f1', 'wrong', '<b>')$$, '22023', 'feedback: bad suggestion is refused');
select t.throws($$select public.set_anon_feedback('fbfbfbfb-0000-4000-8000-000000000005', null, 'wrong')$$, '22023', 'feedback: a device number is required');
reset role;
select t.is((select string_agg(right(id::text, 1) || feedback || coalesce(suggested_class_id, ''), ',' order by id) from public.scans
  where id::text like 'fbfb%' and feedback is not null), '1wrong555,4right', 'feedback: exactly the two allowed scans changed');
select t.is((select count(*) from public.scans s join before_feedback b using (id)
  where to_jsonb(s) - 'feedback' - 'suggested_class_id' <> to_jsonb(b) - 'feedback' - 'suggested_class_id'), 0::bigint, 'feedback: no other column changed');
truncate private.rate_limits;
select t.visitor();
select t.fb('9', 'f1') from generate_series(1, 30);
select t.throws($$select t.fb('1', 'f1')$$, 'PT429', 'feedback: wrong guesses count, try 31 in an hour is refused');
select t.is(t.fb('2', 'f2'), true, 'feedback: another device is not affected');
reset role;
update private.rate_limits set hits = 1000 where bucket = 'feedback-anon/hour';
select t.visitor();
select t.throws($$select t.fb('1', 'f3')$$, 'PT429', 'feedback: all visitors together have an hourly ceiling');
reset role;
update private.rate_limits set hits = case bucket when 'feedback-anon/day' then 5000 else 0 end;
select t.visitor();
select t.throws($$select t.fb('1', 'f3')$$, 'PT429', 'feedback: and a daily ceiling');
reset role;

-- ---- admin functions ------------------------------------------------------------------
create temp table admin_calls (call text);
insert into admin_calls values ('admin_overview()'), ('admin_signups_by_day(7)'), ('admin_top_species()'), ('admin_recent_users()'), ('admin_most_wrong()');
grant select on admin_calls to anon, authenticated;
select t.login('bb');
select t.throws('select * from public.' || call, '42501', 'normal user refused: ' || call) from admin_calls;
select t.visitor();
select t.throws('select * from public.' || call, '42501', 'visitor refused: ' || call) from admin_calls;

-- A known data set. Times are set from South African midnight, to catch time zone mistakes.
reset role;
truncate public.scans;
update public.profiles set created_at = private.sa_day_start(0) + interval '1 second', last_seen_at = private.sa_day_start(0) where id::text ~ '(aa|cc)$';
update public.profiles set created_at = private.sa_day_start(0) - interval '1 second', last_seen_at = private.sa_day_start(6) where id::text ~ 'bb$';
update public.profiles set created_at = private.sa_day_start(6), last_seen_at = private.sa_day_start(6) - interval '1 second' where id::text ~ 'dd$';
update public.profiles set created_at = private.sa_day_start(29), last_seen_at = private.sa_day_start(29) - interval '1 second' where id::text ~ 'ff$';
update public.profiles set last_seen_at = private.sa_day_start(60) where id::text ~ 'ee$';
insert into public.scans (user_id, anon_device_id, created_at, top_class_id, top_probability, results, danger_flag, source, model_version, feedback, suggested_class_id)
select case when u is not null then ('00000000-0000-4000-8000-0000000000' || u)::uuid end,
       case when u is null then gen_random_uuid() end,
       private.sa_day_start(back), cls, p, '[]', danger, 'camera', 'v1', fb, sug
from (values
  ('aa', 0,  '30851', 0.9, true,  'right', null),
  ('aa', 0,  '30851', 0.7, true,  'wrong', '555'),
  ('bb', 6,  '30851', 0.5, true,  'wrong', '555'),
  (null, 7,  '30851', 0.5, true,  null,    null),
  (null, 40, '100',   0.6, false, 'wrong', '777'),
  (null, 0,  '100',   0.6, false, null,    null),
  (null, 0,  '100',   0.6, false, null,    null),
  (null, 0,  'group:lizard', 0.4, false, 'unsure', null)
) as x (u, back, cls, p, danger, fb, sug);

select t.login('cc');
select t.is(public.is_admin(), true, 'is_admin() is true for the admin');
select t.is(public.admin_overview(), '{
  "users_total":6, "users_new_today":2, "users_new_7d":4, "users_new_30d":5, "users_active_7d":3, "users_active_30d":4,
  "scans_total":8, "scans_7d":6, "scans_anonymous":5, "scans_signed_in":3,
  "scans_dangerous":4, "share_dangerous":0.5000, "scans_with_feedback":5, "scans_wrong":3, "share_wrong":0.6000}'::jsonb, 'overview numbers are right');
select t.is((select count(*) from public.admin_signups_by_day(30)), 30::bigint, 'sign-ups: one row for each of 30 days');
select t.is((select string_agg(signups::text, ',' order by day) from public.admin_signups_by_day(7)), '1,0,0,0,0,1,2', 'sign-ups: empty days are 0, days turn over at midnight in South Africa');
select t.is((select max(day) from public.admin_signups_by_day(7)), (now() at time zone 'Africa/Johannesburg')::date, 'sign-ups: last row is today');
select t.is((select count(*) from public.admin_signups_by_day(1000000)), 366::bigint, 'sign-ups: number of days is capped');
select t.is((select string_agg(concat_ws(':', class_id, scans, share, avg_probability), ' ') from public.admin_top_species()),
  '30851:4:0.5000:0.6500 100:3:0.3750:0.6000 group:lizard:1:0.1250:0.4000', 'top species');
select t.is((select string_agg(class_id || '=' || scans, ' ') from public.admin_top_species(2, 7)), '30851=3 100=2', 'top species: last 7 days, limit 2');
select t.is((select string_agg(concat_ws(':', class_id, wrong, with_feedback, share_wrong, top_suggested_class_id), ' ') from public.admin_most_wrong()),
  '30851:2:3:0.6667:555 100:1:1:1.0000:777', 'most often marked wrong');
select t.is((select string_agg(coalesce(u ->> 'display_name', '-') || '=' || (u ->> 'scan_count'), ', ')
  from jsonb_array_elements(public.admin_recent_users(3, 1) -> 'users') u), 'The Admin=0, B renamed=1, -=0', 'recent users: page of 3 from the second');
select t.is(public.admin_recent_users(3, 1) -> 'total', '6'::jsonb, 'recent users: total for paging');
select t.is(public.admin_recent_users(10, 50) -> 'users', '[]'::jsonb, 'recent users: past the end is an empty page');
select t.is((select array_agg(k order by k) from jsonb_object_keys(public.admin_recent_users(1, 0) -> 'users' -> 0) k),
  array['display_name','joined_at','last_seen_at','scan_count'], 'recent users: nothing beyond the four agreed fields');
select t.is((select count(*) from public.scans), 0::bigint, 'even the admin cannot read other people''s scans, only totals');

-- ---- shared photos ------------------------------------------------------------------------
reset role;
select t.is((select row(public, file_size_limit, allowed_mime_types)::text from storage.buckets where id = 'photo-contributions'),
  '(f,614400,{image/jpeg})', 'photos: bucket is private, JPEG only, 600 KB');

-- What the Storage service runs, as the caller, for each kind of request.
create function t.start(n text, device text, res jsonb default '[{"id":"30851","p":0.9}]', consent timestamptz default now(), version text default 'c1')
returns text language sql as $$
  select public.start_photo_upload(('f0000000-0000-4000-8000-0000000000' || n)::uuid, ('dddddddd-0000-4000-8000-0000000000' || device)::uuid,
    null, res, 'camera', 'v1', version, consent) ->> 'path'
$$;
create function t.upload(p_path text) returns void language sql as $$
  insert into storage.objects (bucket_id, name, metadata) values ('photo-contributions', p_path, '{"size":100000}')
$$;
create function t.upsert(p_path text) returns void language sql as $$
  insert into storage.objects (bucket_id, name) values ('photo-contributions', p_path)
  on conflict (bucket_id, name) do update set metadata = '{"size":1}'
$$;
create function t.del(p_path text, p_operation text default 'storage.object.delete') returns bigint language plpgsql as $$
declare n bigint;
begin
  perform set_config('storage.operation', p_operation, true), set_config('storage.allow_delete_query', 'true', true);
  with d as (delete from storage.objects where bucket_id = 'photo-contributions' and name = p_path returning *) select count(*) into n from d;
  perform set_config('storage.operation', '', true), set_config('storage.allow_delete_query', 'false', true);
  return n;
end $$;
create temp table paths (k text primary key, path text);
grant all on paths to anon, authenticated;
grant execute on all functions in schema t to anon, authenticated;

truncate private.rate_limits;
select t.visitor();
select t.throws($$select t.upload('made-up.jpg')$$, '42501', 'photos: upload without a row fails');
insert into paths values ('a1', t.start('a1', 'a1'));
select t.throws($$select t.upload((select path || 'x' from paths where k = 'a1'))$$, '42501', 'photos: upload to any other path fails');
select t.throws($$insert into storage.objects (bucket_id, name) values ('other', (select path from paths where k = 'a1'))$$, '42501', 'photos: upload to another bucket fails');
select t.throws($$select t.upsert((select path from paths where k = 'a1'))$$, '42501', 'photos: upload in overwrite mode is refused even for a fresh path');
select t.is(t.start('a1', 'a1'), (select path from paths where k = 'a1'), 'photos: a retry gets the same path');
select t.upload(path) from paths where k = 'a1';
select t.ok(true, 'photos: upload to the path handed out works');
select t.throws($$select t.upload((select path from paths where k = 'a1'))$$, '42501', 'photos: second upload to the same path fails');
select t.throws($$select t.upsert((select path from paths where k = 'a1'))$$, '42501', 'photos: overwriting fails');
select t.is(public.start_photo_upload('f0000000-0000-4000-8000-0000000000a1', 'dddddddd-0000-4000-8000-0000000000a1', null,
  '[{"id":"1","p":1}]', 'camera', 'v1', 'c1', now()) -> 'uploaded', 'true'::jsonb, 'photos: a retry after arrival says "uploaded"');
select t.throws($$select t.start('a1', 'b1')$$, '22023', 'photos: another device cannot take over the row');
select t.is((select count(*) from storage.objects), 0::bigint, 'photos: visitor sees no files, not even their own');
select t.is(t.rows($$update storage.objects set metadata = '{}'$$), 0::bigint, 'photos: visitor cannot change files');
select t.is(t.del((select path from paths where k = 'a1')), 0::bigint, 'photos: visitor cannot delete a photo that is not withdrawn');
select t.throws($$select * from public.photo_contributions$$, '42501', 'photos: visitor cannot read the table');
select t.throws($$select private.photo_upload_allowed('x')$$, '42501', 'photos: policy helpers cannot be called directly');
insert into paths values ('a2', t.start('a2', 'a1'));
reset role;
update public.photo_contributions set upload_expires_at = now() - interval '1 second' where id::text like '%a2';
select t.visitor();
select t.throws($$select t.upload((select path from paths where k = 'a2'))$$, '42501', 'photos: expired row refuses the upload');
select t.is(t.start('a2', 'a1'), (select path from paths where k = 'a2'), 'photos: an expired row can be started again');
select t.upload(path) from paths where k = 'a2';

select t.throws($$select t.start('e1', 'a1', '[{"id":"<b>","p":1}]')$$, '22023', 'photos: bad results refused');
select t.throws($$select t.start('e1', 'a1', consent => null)$$, '22023', 'photos: refused without a consent time');
select t.throws($$select t.start('e1', 'a1', version => null)$$, '22023', 'photos: refused without a consent version');
select t.throws($$select t.start('e1', null)$$, '42501', 'photos: visitor must send a device number');
select t.start('a3', 'b1', consent => now() + interval '1 year');
reset role;
select t.ok((select consented_at <= now() from public.photo_contributions where id::text like '%a3'), 'photos: a consent time in the future is stored as now');

-- Signed in: the row belongs to the account; the file is still sent with the public key.
select t.login('bb');
insert into paths select 'b1', public.start_photo_upload('f0000000-0000-4000-8000-0000000000b1', null, null, '[{"id":"100","p":1}]', 'upload', 'v1', 'c1', now()) ->> 'path';
insert into paths select 'b2', public.start_photo_upload('f0000000-0000-4000-8000-0000000000b2', null, null, '[{"id":"100","p":1}]', 'upload', 'v1', 'c1', now()) ->> 'path';
select t.visitor();
select t.upload(path) from paths where k in ('b1', 'b2');
select t.login('ee');
select t.is((select count(*) from storage.objects), 0::bigint, 'photos: signed-in people cannot see files');
select t.throws($$select * from public.photo_contributions$$, '42501', 'photos: signed-in people cannot read the table');
select t.throws($$select public.admin_pending_photos()$$, '42501', 'photos: listing is for admins');
select t.throws($$select public.admin_review_photo('f0000000-0000-4000-8000-0000000000a1', '1')$$, '42501', 'photos: reviewing is for admins');
select t.visitor();
select t.throws($$select public.admin_pending_photos()$$, '42501', 'photos: visitor cannot list');

-- Review.
select t.login('cc');
select t.is((select count(*) from storage.objects), 4::bigint, 'photos: admin can open the four files');
select t.is(public.admin_pending_photos() -> 'total', '4'::jsonb, 'photos: list leaves out rows whose image never arrived');
select t.is(jsonb_array_length(public.admin_pending_photos(3, 3) -> 'photos'), 1, 'photos: list is paged');
select t.is((select string_agg(k, ',' order by k) from jsonb_object_keys(public.admin_pending_photos() -> 'photos' -> 0) k),
  'created_at,feedback,id,lat,lon,model_version,place_from,results,source,storage_path,suggested_class_id', 'photos: list shows no person or device');
select t.is(public.admin_review_photo('f0000000-0000-4000-8000-0000000000a1', '30851'), true, 'photos: admin confirms');
select t.is(public.admin_review_photo('f0000000-0000-4000-8000-0000000000a2', null), true, 'photos: admin rejects');
select t.is(public.admin_review_photo('f0000000-0000-4000-8000-0000000000b1', '100'), true, 'photos: admin confirms another');
select t.is(public.admin_review_photo('f0000000-0000-4000-8000-0000000000a3', '100'), false, 'photos: nothing to review without an image');
select t.throws($$select public.admin_review_photo('f0000000-0000-4000-8000-0000000000a1', 'cobra!')$$, '22023', 'photos: class id is checked');
select t.is(public.admin_pending_photos() -> 'total', '1'::jsonb, 'photos: reviewed ones leave the list');

-- Withdraw.
select t.visitor();
select t.is(public.withdraw_photos('dddddddd-0000-4000-8000-0000000000ff', array['f0000000-0000-4000-8000-0000000000ff']::uuid[]), '[]'::jsonb, 'photos: withdrawing with wrong numbers does nothing');
select t.is((select string_agg(e ->> 'path', ',' order by e ->> 'id') from jsonb_array_elements(public.withdraw_photos('dddddddd-0000-4000-8000-0000000000a1')) e),
  (select string_agg(path, ',' order by k) from paths where k in ('a1', 'a2')), 'photos: withdrawing by device returns its two files, confirmed or not');
select t.is((select count(*) from storage.objects), 0::bigint, 'photos: withdrawn files are not visible either');
select set_config('storage.operation', 'storage.object.list', false);
select t.is((select count(*) from storage.objects), 0::bigint, 'photos: nor when listing');
select set_config('storage.operation', '', false);
select t.is(t.del((select path from paths where k = 'a1')), 1::bigint, 'photos: the app can delete a withdrawn file');
select t.is(t.del((select path from paths where k = 'a2'), 'storage.object.get_authenticated'), 0::bigint, 'photos: only within a delete request');
select t.is(t.del((select path from paths where k = 'b1')), 0::bigint, 'photos: someone else''s file stays');
select t.throws($$select t.upload((select path from paths where k = 'a1'))$$, '42501', 'photos: nothing can be uploaded to a withdrawn row');
select t.throws($$select t.start('a1', 'a1')$$, '22023', 'photos: a withdrawn row cannot be started again');
select t.login('cc');
select t.is(public.admin_review_photo('f0000000-0000-4000-8000-0000000000a1', '1'), false, 'photos: admin cannot bring back a withdrawn photo');
select t.is((select count(*) from storage.objects where name = (select path from paths where k = 'a2')), 0::bigint, 'photos: admin cannot open a withdrawn photo that is not deleted yet');
reset role;
select t.is((select count(*) from public.photo_contributions where status = 'withdrawn' and num_nonnulls(user_id, anon_device_id, scan_id, confirmed_class_id, reviewed_by) = 0 and results = '[]'),
  2::bigint, 'photos: a withdrawn row keeps no owner, scan or result');
select t.visitor();
select t.is(jsonb_array_length(public.withdraw_photos(null, array['f0000000-0000-4000-8000-0000000000b2']::uuid[])), 1, 'photos: signed out, the device can withdraw by the id it remembers');

-- Deleting an account, in the app and in the dashboard.
select t.login('bb');
select t.is((select e ->> 'path' from jsonb_array_elements(public.delete_my_account()) e), (select path from paths where k = 'b1'), 'photos: deleting the account returns the files to delete');
reset role;
select t.is((select status from public.photo_contributions where id::text like '%b1'), 'withdrawn', 'photos: and withdraws them');
select t.login('ff');
select public.start_photo_upload('f0000000-0000-4000-8000-0000000000c1', null, null, '[{"id":"100","p":1}]', 'upload', 'v1', 'c1', now());
reset role;
set role supabase_auth_admin;
delete from auth.users where id::text like '%ff';
reset role;
select t.is((select status from public.photo_contributions where id::text like '%c1'), 'withdrawn', 'photos: also when the account is deleted from the dashboard');

-- Caps.
truncate private.rate_limits;
select t.visitor();
select t.start('d' || n, 'd1') from generate_series(0, 9) n;
select t.throws($$select t.start('da', 'd1')$$, 'PT429', 'photos: device cap, photo 11 in an hour');
select t.start('da', 'd2');
select t.ok(true, 'photos: another device is not affected');
reset role;
update private.rate_limits set hits = 200 where bucket = 'photo-all/hour';
select t.visitor();
select t.throws($$select t.start('db', 'd3')$$, 'PT429', 'photos: hourly cap for everybody');
reset role;
update private.rate_limits set hits = case bucket when 'photo-all/day' then 1000 else 0 end;
select t.visitor();
select t.throws($$select t.start('db', 'd3')$$, 'PT429', 'photos: daily cap for everybody');
reset role;
truncate private.rate_limits;
-- 3 files of 100 KB are left (a2, b1, b2: withdrawn, not deleted), and 11 uploads + a3 are under way.
update private.photo_settings set max_total_bytes = 300000 + 12 * 614400 + 614400 - 1;
select t.visitor();
select t.throws($$select t.start('db', 'd3')$$, 'PT507', 'photos: storage cap counts files and uploads under way, and answers "full"');
reset role;
update private.photo_settings set max_total_bytes = max_total_bytes + 1;
select t.visitor();
select t.ok(t.start('db', 'd3') is not null, 'photos: one byte more and it fits');
select t.throws($$select t.start('dc', 'd3')$$, 'PT507', 'photos: and then it is full again');
reset role;
-- ---- places ---------------------------------------------------------------------------------
update private.photo_settings set max_total_bytes = 700000000;
truncate private.rate_limits;
delete from public.photo_contributions;
create function t.place(n text, p_lat numeric, p_lon numeric, p_from text) returns void language sql as $$
  select public.start_photo_upload(('f0000000-0000-4000-8000-0000000000' || n)::uuid, gen_random_uuid(), null,
    '[{"id":"1","p":1}]', 'camera', 'v1', 'c1', now(), p_lat, p_lon, p_from)
$$;
select t.visitor();
select t.place('01', -15.416667, 28.283333, 'photo'); -- Lusaka
select t.place('02', 30.044, 31.236, 'phone');        -- Cairo
select t.place('03', 0.3476, 32.5825, 'phone');       -- Kampala, almost on the equator
select t.place('04', 5.6, 0, 'phone');                -- near Accra, on the 0 meridian
select t.place('11', 0, 0, 'photo');
select t.place('12', 0.004, -0.004, 'photo');
select t.place('13', 91, 20, 'photo');
select t.place('14', -20, 180.01, 'photo');
select t.place('15', 'NaN', 20, 'photo');
select t.place('16', -20, null, 'photo');
select t.place('17', -20, 20, 'gps');
select t.place('18', -20, 20, null);
select t.place('19', 1e30, -1e30, 'photo');
reset role;
select t.is((select string_agg(concat_ws(' ', lat, lon, place_from), ', ' order by id) from public.photo_contributions where id::text ~ '0[1-4]$'),
  '-15.42 28.28 photo, 30.04 31.24 phone, 0.35 32.58 phone, 5.60 0.00 phone', 'place: rounded to 2 decimals by the server, anywhere in Africa');
select t.is((select count(*) from public.photo_contributions where id::text ~ '1[1-9]$' and num_nonnulls(lat, lon, place_from) = 0), 9::bigint,
  'place: 0,0, out of range, NaN or half a place is left out, and the photo still goes through');
select t.throws($$update public.photo_contributions set lon = null where id::text ~ '01$'$$, '23514', 'place: all three columns or none');

-- Confirmed sightings. Species 10: 4 devices around Lusaka, one of them the "home" we protect. 20: one device, 5 times.
-- 30: only 2 devices. 40: 3 devices, but not confirmed. 50: 3 accounts or devices in Cape Town.
delete from public.photo_contributions;
create function t.sighting(p_class text, p_device text, p_lat numeric, p_lon numeric, p_status text default 'confirmed') returns void language sql as $$
  insert into public.photo_contributions (id, anon_device_id, storage_path, upload_expires_at, results, source, model_version, consent_version,
    consented_at, status, confirmed_class_id, lat, lon, place_from)
  values (gen_random_uuid(), ('dddddddd-0000-4000-8000-0000000000' || p_device)::uuid, gen_random_uuid() || '.jpg', now(), '[]', 'camera', 'v1', 'c1',
    now(), p_status, case when p_status = 'confirmed' then p_class end, p_lat, p_lon, 'phone')
$$;
select t.sighting('10', '01', -15.42, 28.28), t.sighting('10', '02', -15.50, 28.20), t.sighting('10', '03', -15.30, 28.40), t.sighting('10', '04', -15.10, 28.90);
select t.sighting('20', '05', -15.42, 28.28) from generate_series(1, 5);
select t.sighting('30', '01', -15.42, 28.28), t.sighting('30', '02', -15.42, 28.28);
select t.sighting('40', d, -15.42, 28.28, 'pending') from unnest(array['01', '02', '03']) d;
select t.sighting('50', d, -33.92, 18.42) from unnest(array['01', '02', '03']) d;

select t.visitor();
select t.is((select string_agg(class_id || '=' || sightings, ' ') from public.species_near(-15.4, 28.3, 100)), '10=4', 'near: counts confirmed sightings only, and only species seen by 3 different devices');
select t.is((select string_agg(class_id || '=' || sightings, ' ') from public.species_near(-33.9, 18.4)), '50=3', 'near: works elsewhere, 50 km by default');
select t.is((select count(*) from public.species_near(30, 31)), 0::bigint, 'near: nothing seen gives an empty answer');
select t.is((select count(*) from public.species_near(-24, 23, 1e9)), 0::bigint, 'near: the radius is capped at 300 km');
select t.throws($$select * from public.species_near(-95, 28)$$, '22023', 'near: an impossible place is refused');
select t.throws($$select * from public.species_near(null, 28)$$, '22023', 'near: a missing place is refused');
reset role;
select t.is((select string_agg(a, ',') from (select unnest(proargnames[pronargs + 1:]) a from pg_proc where proname = 'species_near') x), 'class_id,sightings', 'near: never returns a coordinate');

-- The attack: ask from every point on a fine grid, with many radii, and compare all answers.
-- If moving the home inside its square changes no answer at all, no number of questions can tell where in it the home is.
create function t.sweep() returns text language sql as $$
  select md5(string_agg(concat_ws(':', a.n, b.n, r, s.class_id, s.sightings), '|' order by a.n, b.n, r, s.class_id))
  from generate_series(-12, 12) a (n), generate_series(-12, 12) b (n),
       unnest(array[1, 5, 13.7, 27, 27.8, 28.5, 39, 41, 55.55, 56, 83, 111]) r,
       lateral public.species_near(-15.42 + a.n * 0.06, 28.28 + b.n * 0.06, r) s
$$;
grant execute on function t.sweep() to anon;
create function t.sweep_with_home(p_lat numeric, p_lon numeric) returns text language plpgsql as $$
declare v text;
begin
  update public.photo_contributions set lat = p_lat, lon = p_lon where anon_device_id::text ~ '04$';
  set local role anon;
  v := t.sweep();
  reset role;
  return v;
end $$;
create temp table swept as
  select k, t.sweep_with_home(la, lo) as answers from (values
    (1, -15.10, 28.90), (2, -14.90, 28.90), (3, -15.10, 29.10), (4, -14.88, 29.12), (5, -15.00, 29.00), -- one square
    (6, -15.13, 28.90)) as x (k, la, lo);                                                                 -- the next one
select t.is((select count(distinct answers) from swept where k <= 5), 1::bigint, 'near: attack, 7500 questions give the same answers wherever in its 28 km square a home is');
select t.ok((select answers from swept where k = 6) <> (select answers from swept where k = 1), 'near: (the attack does notice a move to the next square, so the test can fail)');
select t.sweep_with_home(-15.10, 28.90);

-- Withdrawing.
select t.visitor();
select public.withdraw_photos('dddddddd-0000-4000-8000-000000000003');
select t.is((select string_agg(class_id || '=' || sightings, ' ') from public.species_near(-15.4, 28.3, 100)), '10=3', 'near: a withdrawn sighting stops counting at once');
select public.withdraw_photos('dddddddd-0000-4000-8000-000000000002');
select t.is((select count(*) from public.species_near(-15.4, 28.3, 100)), 0::bigint, 'near: below 3 devices the species disappears');
reset role;
select t.ok((select count(*) > 0 and count(lat) + count(lon) + count(place_from) = 0 from public.photo_contributions where status = 'withdrawn'), 'place: withdrawing blanks it');

-- 'bb' and 'ff' are gone now; put the numbers back for the checks below.
insert into auth.users (id, raw_user_meta_data) values ('00000000-0000-4000-8000-0000000000bb', null), ('00000000-0000-4000-8000-0000000000ff', null);
update public.profiles set last_seen_at = now() - interval '2 days' where id::text ~ '(bb|ff)$';

-- ---- last seen ------------------------------------------------------------------------
select t.login('ee');
select public.touch_last_seen();
select t.ok((select last_seen_at > now() - interval '1 minute' from public.profiles), 'touch_last_seen updates the caller');
reset role;
select t.is((select count(*) from public.profiles where last_seen_at > now() - interval '1 minute'), 1::bigint, 'and nobody else');

-- ---- delete account ----------------------------------------------------------------------
insert into auth.identities (user_id) values ('00000000-0000-4000-8000-0000000000aa');
select t.login('aa');
select t.is(public.delete_my_account(), '[]'::jsonb, 'delete_my_account: nothing to clean up without photos');
select t.is(public.is_admin(), false, 'an old token of a deleted account is harmless');
select t.throws($$select public.record_scan('[{"id":"1","p":1}]', false, 'camera', 'v1')$$, '42501', 'and cannot add scans');
reset role;
select t.is((select count(*) from auth.users) || ' ' || (select count(*) from public.profiles) || ' ' ||
  (select count(*) from public.scans where user_id::text like '%aa') || ' ' || (select count(*) from auth.identities) || ' ' ||
  (select count(*) from private.rate_limits where bucket like '%aa/%'), '5 5 0 0 0', 'delete_my_account removes login, profile, scans and counters');
select t.is((select count(*) from public.scans), 5::bigint, 'everyone else''s scans are still there');

-- ---- snake removers and experts ------------------------------------------------------------------
truncate private.rate_limits;
create function t.join_as(k text, removes boolean, names boolean, phone text default '+27821234567') returns text language sql as $$
  select public.register_helper(repeat(k, 64), 'Test ' || k, phone, 'ZA', 'Durban', null, removes, names, false, 'free', k = 'a', case when k = 'a' then 'https://facebook.com/test' end, null, -29.858, 31.021, 'phone', 'h1') $$;
grant usage on schema t to service_role;
insert into public.photo_contributions (id, anon_device_id, storage_path, upload_expires_at, results, source, model_version, consent_version, consented_at, lat, lon, place_from)
  select ('eeeeeeee-0000-4000-8000-00000000000' || n)::uuid, gen_random_uuid(), 'eeeeffff-0000-4000-8000-00000000000' || n || '.jpg', now(),
         '[{"id":"10","p":0.9}]', 'camera', 'v1', case when n = 3 then '2026-12-24' else '2026-12-25' end, now(), -29.86, 31.02, 'phone' from generate_series(1, 3) n;
insert into storage.objects (bucket_id, name, metadata)
  select 'photo-contributions', 'eeeeffff-0000-4000-8000-00000000000' || n || '.jpg', '{"size":1}'::jsonb from generate_series(1, 3) n;
select t.visitor();
select t.is(t.join_as('a', true, true), 'waiting', 'helpers: a sign-up waits for approval');
select t.is(t.join_as('b', false, true), 'waiting', 'helpers: an expert who does not remove snakes can sign up');
select t.join_as('c', false, true);
select t.is((select count(*) from public.snake_removers()), 0::bigint, 'helpers: nobody is listed before approval');
select t.throws($$select public.name_photo(repeat('a', 64), 'eeeeffff-0000-4000-8000-000000000001', '10')$$, '42501', 'helpers: no photo work before approval');
select t.throws($$select public.photos_to_name(repeat('a', 64))$$, '42501', 'helpers: the photo list is only for the server function');
select t.throws($$select t.join_as('d', false, false)$$, '23514', 'helpers: must do at least one of the two');
select t.throws($$select t.join_as('d', true, false, '0821234567')$$, '23514', 'helpers: a number needs its country code');
select t.throws($$select public.my_helper('short')$$, '22023', 'helpers: a bad key is refused');
select t.is(public.my_helper(repeat('d', 64)), null, 'helpers: an unknown key finds nothing');
select t.throws($$select * from public.helpers$$, '42501', 'helpers: the table itself is closed');
reset role;
update public.helpers set status = 'approved';
select t.visitor();
select t.is((select string_agg(name || ' ' || phone || ' ' || lat || ' ' || lon, ',') from public.snake_removers()), 'Test a +27821234567 -29.9 31.0', 'helpers: only approved removers are listed, with a rough place');
reset role;
set role service_role;
select t.is((public.photos_to_name(repeat('b', 64)) -> 'photos' -> 0 ->> 'lat')::numeric, -30::numeric, 'helpers: experts only see a very rough place');
select t.ok(position('eeeeeeee' in public.photos_to_name(repeat('b', 64))::text) = 0, 'helpers: the secret id of a photo is not given out');
select t.is(public.photos_to_show(), '{"named": [], "waiting": []}'::jsonb, 'show: nothing before an expert has looked');
select t.throws($$select public.photos_to_name(repeat('d', 64))$$, '42501', 'helpers: no photos for an unknown key');
reset role;
select t.visitor();
select t.is(public.name_photo(repeat('a', 64), 'eeeeffff-0000-4000-8000-000000000001', '10'), 'saved', 'names: one expert is not enough');
select t.is(public.name_photo(repeat('a', 64), 'eeeeffff-0000-4000-8000-000000000001', '10'), 'saved', 'names: saying it twice is not enough either');
reset role;
select t.is(public.photos_to_show() -> 'waiting', '[{"path": "eeeeffff-0000-4000-8000-000000000001.jpg", "guess": "10"}]'::jsonb, 'show: a photo appears after the first expert');
select t.visitor();
select t.throws($$select public.photos_to_show()$$, '42501', 'show: visitors cannot ask the database directly');
select t.is(public.name_photo(repeat('b', 64), 'eeeeffff-0000-4000-8000-000000000001', '11'), 'saved', 'names: two experts who disagree decide nothing');
select t.is(public.name_photo(repeat('c', 64), 'eeeeffff-0000-4000-8000-000000000001', '10'), 'agreed', 'names: two against one confirms it');
select t.is(public.name_photo(repeat('b', 64), 'eeeeffff-0000-4000-8000-000000000001', '10'), 'closed', 'names: a decided photo is closed');
select public.name_photo(repeat('a', 64), 'eeeeffff-0000-4000-8000-000000000002', 'group:other');
select t.is(public.name_photo(repeat('b', 64), 'eeeeffff-0000-4000-8000-000000000002', 'group:other'), 'agreed', 'names: both say there is nothing to see');
select public.name_photo(repeat('a', 64), 'eeeeffff-0000-4000-8000-000000000003', null);
select t.is(public.name_photo(repeat('b', 64), 'eeeeffff-0000-4000-8000-000000000003', null), 'saved', 'names: two who cannot tell decide nothing');
select t.is(public.name_photo(repeat('b', 64), 'eeeeffff-0000-4000-8000-000000000003', '10'), 'saved', 'names: (an expert names the photo with older terms)');
select t.is((select string_agg(name || link || named, ',') from public.people_to_thank()), 'Test ahttps://facebook.com/test2', 'thanks: only people who asked for it');
reset role;
select t.is(public.photos_to_show(), '{"named": [{"path": "eeeeffff-0000-4000-8000-000000000001.jpg", "class_id": "10"}], "waiting": []}'::jsonb, 'show: a confirmed photo, and never one sent under older terms');
select t.is((select string_agg(status || coalesce(confirmed_class_id, ''), ',' order by id) from public.photo_contributions where id::text like 'eeeeeeee%'), 'confirmed10,rejected,pending', 'names: the photos end up right');
select t.visitor();
select t.is(t.join_as('a', true, true, '+27829999999'), 'waiting', 'helpers: a changed number must be approved again');
select t.is((select count(*) from public.snake_removers()), 0::bigint, 'helpers: and is not listed until then');
reset role;
update public.helpers set status = 'refused' where name = 'Test a';
select t.visitor();
select t.is(t.join_as('a', true, true), 'refused', 'helpers: refused stays refused');
select t.throws($$select public.owner_sign_ups(repeat('c', 64))$$, '42501', 'owner: an approved expert is not the owner');
select t.throws($$select public.owner_decide(repeat('c', 64), gen_random_uuid(), true)$$, '42501', 'owner: and cannot approve anyone');
reset role;
update public.helpers set is_owner = true where name = 'Test c';
select t.visitor();
select t.is((select string_agg(e ->> 'name', ',' order by e ->> 'name') from jsonb_array_elements(public.owner_sign_ups(repeat('c', 64))) e), 'Test a,Test b', 'owner: sees who signed up');
select t.is(public.owner_decide(repeat('c', 64), (select (e ->> 'id')::uuid from jsonb_array_elements(public.owner_sign_ups(repeat('c', 64))) e where e ->> 'name' = 'Test a'), true), true, 'owner: can approve');
select t.is((select count(*) from public.snake_removers()), 1::bigint, 'owner: and then the remover is listed');
select t.is(t.join_as('c', false, true), 'approved', 'owner: own changes need no approval');
select t.is(public.name_photo(repeat('c', 64), 'eeeeffff-0000-4000-8000-000000000003', 'group:private'), 'agreed', 'names: one expert can take away a photo of a person');
select t.is(public.delete_helper(repeat('b', 64)), true, 'helpers: anyone can remove their own sign-up');
select t.is(public.my_helper(repeat('b', 64)), null, 'helpers: and then it is gone');
reset role;
-- ---- catalogue checks: catch mistakes in later migrations too ----------------------------------
select t.is((select string_agg(c.relname, ',') from pg_class c where c.relnamespace in ('public'::regnamespace, 'private'::regnamespace)
  and c.relkind in ('r', 'p') and not c.relrowsecurity), null, 'row level security is on for every table');
select t.is((select string_agg(p.proname, ',') from pg_proc p where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace)
  and not coalesce(p.proconfig @> array['search_path=""'], false)), null, 'every function has an empty search_path');
select t.is((select string_agg(p.proname, ',' order by p.proname) from pg_proc p where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace)
  and has_function_privilege('anon', p.oid, 'execute')), 'delete_helper,my_helper,name_photo,owner_decide,owner_sign_ups,people_to_thank,photo_is_withdrawn,photo_upload_allowed,ping,record_scan,register_helper,set_anon_feedback,snake_removers,species_near,start_photo_upload,withdraw_photos', 'visitors can call these functions and nothing else');
select t.is((select string_agg(p.proname, ',' order by p.proname) from pg_proc p where p.pronamespace = 'private'::regnamespace
  and has_function_privilege('authenticated', p.oid, 'execute')), 'photo_admin_can_read', 'signed-in users cannot call private functions, except inside a policy');
select t.ok(not has_schema_privilege('anon', 'private', 'usage') and not has_schema_privilege('authenticated', 'private', 'usage'), 'the private schema is closed');
select t.is((select string_agg(distinct table_name || '.' || privilege_type, ',') from information_schema.role_table_grants
  where grantee = 'anon' and table_schema in ('public', 'private')), null, 'visitors have no table grants');
