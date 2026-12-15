-- The ground the rest of the database stands on: who a request comes from, accounts, sign-in and stored files.
--
-- The app never talks to the database. The server (server/) does, with one login role that can do nothing by
-- itself. For every request it takes on one of these roles, for one transaction:
--
--   anon           nobody signed in
--   authenticated  a signed-in person; row-level security decides which rows
--   service_role   the server's own work (payments, website referrals)
--   auth_service   sign-in only: the one role that can read the auth tables
--
-- and says who is asking in the setting request.jwt.claims, which auth.uid() and auth.jwt() read.

do $$
declare
  r text;
begin
  foreach r in array array['anon', 'authenticated', 'service_role', 'auth_service'] loop
    if not exists (select 1 from pg_catalog.pg_roles where rolname = r) then
      execute format('create role %I nologin noinherit', r);
    end if;
  end loop;
end;
$$;

-- The server's login. It inherits nothing and owns nothing: without taking on a role it can read no table.
-- It has no password, so it cannot log in, until server/scripts/db.ts sets one.
do $$
begin
  if not exists (select 1 from pg_catalog.pg_roles where rolname = 'nns_api') then
    create role nns_api login noinherit;
  end if;
end;
$$;
grant anon, authenticated, service_role, auth_service to nns_api;

revoke all on schema public from public;
grant usage on schema public to anon, authenticated, service_role, auth_service;

create schema auth;
grant usage on schema auth to anon, authenticated, service_role, auth_service;

create function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb
$$;
create function auth.uid() returns uuid language sql stable as $$
  select nullif(auth.jwt() ->> 'sub', '')::uuid
$$;

-- --------------------------------------------------------------- accounts

-- Only confirmed accounts are here: an account is made when the code from the email is typed.
create table auth.users (
  id                  uuid primary key default gen_random_uuid(),
  email               text not null unique check (email = lower(email) and char_length(email) between 3 and 254),
  password_hash       text,
  raw_user_meta_data  jsonb not null default '{}'::jsonb,
  password_changed_at timestamptz,
  created_at          timestamptz not null default now()
);

-- A code sent by email. Whoever asked for it holds a secret, and the code works only together with that secret,
-- so nobody can have their own password confirmed by someone else typing a code.
create table auth.codes (
  id            uuid primary key default gen_random_uuid(),
  kind          text not null check (kind in ('email', 'recovery')),
  email         text not null check (email = lower(email)),
  asker_hash    text not null unique,
  user_id       uuid references auth.users (id) on delete cascade,
  password_hash text,
  full_name     text check (char_length(full_name) <= 200),
  code_hash     text,
  attempts      integer not null default 0,
  code_until    timestamptz,
  created_at    timestamptz not null default now(),
  check (kind = 'recovery' or password_hash is not null),
  check (kind = 'email' or user_id is not null)
);
create index codes_email on auth.codes (email, created_at desc);

-- A signed-in device. The app holds the token; only its hash is kept here.
create table auth.sessions (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users (id) on delete cascade,
  token_hash     text not null unique,
  created_at     timestamptz not null default now(),
  seen_at        timestamptz not null default now(),
  second_step_at timestamptz,
  -- Set when a "forgot your password" code was accepted: only then may a new password be chosen.
  recovery_until timestamptz,
  user_agent     text check (char_length(user_agent) <= 300)
);
create index sessions_user on auth.sessions (user_id);

-- An authenticator app. The secret is encrypted by the server; the database never sees it in the clear.
create table auth.factors (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users (id) on delete cascade,
  verified      boolean not null default false,
  secret        text not null,
  -- The last 30-second step a code was accepted for, so no code works twice.
  last_step     bigint not null default 0,
  created_at    timestamptz not null default now()
);
create unique index factors_one_verified on auth.factors (user_id) where verified;
create index factors_user on auth.factors (user_id);

-- Counts tries, for the limits on passwords, codes and emails. Keys are hashed: no address is kept here.
create table auth.hits (
  key text not null,
  at  timestamptz not null default clock_timestamp()
);
create index hits_key on auth.hits (key, at);
create index hits_at on auth.hits (at);

alter table auth.users    enable row level security;
alter table auth.codes    enable row level security;
alter table auth.sessions enable row level security;
alter table auth.factors  enable row level security;
alter table auth.hits     enable row level security;

do $$
declare
  t text;
begin
  foreach t in array array['users', 'codes', 'sessions', 'factors', 'hits'] loop
    execute format('revoke all on auth.%I from public', t);
    execute format('grant select, insert, update, delete on auth.%I to auth_service', t);
    execute format('create policy "auth: the sign-in service" on auth.%I to auth_service using (true) with check (true)', t);
  end loop;
end;
$$;

-- ------------------------------------------------------------ stored files

-- The files themselves are in private storage that only the server can reach. Before it sends or takes one,
-- it reads or adds the row here as the person who asks, so the rules on this table decide.
create schema storage;
grant usage on schema storage to anon, authenticated, service_role;
create table storage.buckets (
  id                 text primary key,
  name               text not null,
  public             boolean not null default false check (not public),
  file_size_limit    bigint,
  allowed_mime_types text[],
  created_at         timestamptz not null default now()
);
create table storage.objects (
  id         uuid primary key default gen_random_uuid(),
  bucket_id  text not null references storage.buckets (id),
  name       text not null check (name ~ '^[A-Za-z0-9_-]+(/[A-Za-z0-9_-]+)*\.[a-z0-9]{1,5}$' and char_length(name) <= 300),
  owner      uuid default auth.uid(),
  metadata   jsonb,
  created_at timestamptz not null default now(),
  unique (bucket_id, name)
);
alter table storage.objects enable row level security;
revoke all on storage.buckets, storage.objects from public;
grant select on storage.buckets to authenticated, service_role;
grant select, insert on storage.objects to authenticated;
grant select, insert, delete on storage.objects to service_role;

create function storage.foldername(name text) returns text[] language plpgsql immutable as $$
declare
  parts text[] := string_to_array(name, '/');
begin
  return parts[1:array_length(parts, 1) - 1];
end;
$$;
