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
  and column_name ~ 'email|photo|image|lat|lon|location|address'), 'no column for email, photo or location');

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

-- ---- last seen ------------------------------------------------------------------------
select t.login('ee');
select public.touch_last_seen();
select t.ok((select last_seen_at > now() - interval '1 minute' from public.profiles), 'touch_last_seen updates the caller');
reset role;
select t.is((select count(*) from public.profiles where last_seen_at > now() - interval '1 minute'), 1::bigint, 'and nobody else');

-- ---- delete account ----------------------------------------------------------------------
insert into auth.identities (user_id) values ('00000000-0000-4000-8000-0000000000aa');
select t.login('aa');
select public.delete_my_account();
select t.is(public.is_admin(), false, 'an old token of a deleted account is harmless');
select t.throws($$select public.record_scan('[{"id":"1","p":1}]', false, 'camera', 'v1')$$, '42501', 'and cannot add scans');
reset role;
select t.is((select count(*) from auth.users) || ' ' || (select count(*) from public.profiles) || ' ' ||
  (select count(*) from public.scans where user_id::text like '%aa') || ' ' || (select count(*) from auth.identities) || ' ' ||
  (select count(*) from private.rate_limits where bucket like '%aa/%'), '5 5 0 0 0', 'delete_my_account removes login, profile, scans and counters');
select t.is((select count(*) from public.scans), 6::bigint, 'everyone else''s scans are still there');

-- ---- catalogue checks: catch mistakes in later migrations too ----------------------------------
select t.is((select string_agg(c.relname, ',') from pg_class c where c.relnamespace in ('public'::regnamespace, 'private'::regnamespace)
  and c.relkind in ('r', 'p') and not c.relrowsecurity), null, 'row level security is on for every table');
select t.is((select string_agg(p.proname, ',') from pg_proc p where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace)
  and not coalesce(p.proconfig @> array['search_path=""'], false)), null, 'every function has an empty search_path');
select t.is((select string_agg(p.proname, ',' order by p.proname) from pg_proc p where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace)
  and has_function_privilege('anon', p.oid, 'execute')), 'ping,record_scan,set_anon_feedback', 'visitors can call ping, record_scan and set_anon_feedback, nothing else');
select t.is((select string_agg(p.proname, ',' order by p.proname) from pg_proc p where p.pronamespace = 'private'::regnamespace
  and has_function_privilege('authenticated', p.oid, 'execute')), null, 'signed-in users cannot call private functions');
select t.is((select string_agg(distinct table_name || '.' || privilege_type, ',') from information_schema.role_table_grants
  where grantee = 'anon' and table_schema in ('public', 'private')), null, 'visitors have no table grants');
