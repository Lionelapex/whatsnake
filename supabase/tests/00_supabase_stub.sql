-- Just enough of Supabase to test the migration: the roles, the auth schema, and the generous
-- default grants that a real project starts with (so forgetting a revoke fails the tests).
create role anon nologin noinherit;
create role authenticated nologin noinherit;
create role service_role nologin noinherit bypassrls;
create role supabase_auth_admin nologin noinherit;
-- On Supabase migrations run as "postgres", which is not a superuser. Here: "migrator".
create role migrator nologin bypassrls createrole;
grant anon, authenticated, service_role to migrator;

grant create on database snake_test to migrator;
alter schema public owner to migrator;
grant usage on schema public to anon, authenticated, service_role;
alter default privileges for role migrator in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges for role migrator in schema public grant all on functions to anon, authenticated, service_role;
alter default privileges for role migrator in schema public grant all on sequences to anon, authenticated, service_role;

create schema auth authorization supabase_auth_admin;
grant usage on schema auth to anon, authenticated, service_role, migrator;

set role supabase_auth_admin;
create table auth.users (
  id uuid primary key,
  email text,
  raw_user_meta_data jsonb,
  created_at timestamptz default now()
);
create table auth.identities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade
);
grant all on all tables in schema auth to migrator;
create function auth.uid() returns uuid language sql stable as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
  )::uuid
$$;
reset role;

-- Signed up before the migration: must be picked up by it.
insert into auth.users (id, email, raw_user_meta_data, created_at)
values ('00000000-0000-4000-8000-0000000000ee', 'early@example.test', '{"name":"Early Bird"}', now() - interval '100 days');
