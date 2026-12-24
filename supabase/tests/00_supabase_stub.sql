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

-- Storage, as far as the database part of it goes. The real service also moves the files.
create role supabase_storage_admin nologin noinherit;
create schema storage authorization supabase_storage_admin;
grant usage on schema storage to anon, authenticated, service_role, migrator;
grant supabase_storage_admin to migrator with inherit true; -- real projects let "postgres" add storage policies
set role supabase_storage_admin;
create table storage.buckets (
  id text primary key,
  name text not null unique,
  public boolean default false,
  file_size_limit bigint,
  allowed_mime_types text[]
);
create table storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets (id),
  name text,
  owner uuid,
  metadata jsonb,
  unique (bucket_id, name)
);
alter table storage.buckets enable row level security;
alter table storage.objects enable row level security;
grant all on all tables in schema storage to anon, authenticated, service_role, migrator;
-- Real projects refuse deletes by SQL, because the file would stay behind.
create function storage.protect_delete() returns trigger language plpgsql as $$
begin
  if coalesce(current_setting('storage.allow_delete_query', true), 'false') <> 'true' then
    raise exception 'Direct deletion from storage tables is not allowed. Use the Storage API instead.' using errcode = '42501';
  end if;
  return null;
end $$;
create trigger protect_objects_delete before delete on storage.objects
  for each statement execute function storage.protect_delete();
reset role;

-- Signed up before the migration: must be picked up by it.
insert into auth.users (id, email, raw_user_meta_data, created_at)
values ('00000000-0000-4000-8000-0000000000ee', 'early@example.test', '{"name":"Early Bird"}', now() - interval '100 days');
