-- Profiles: one row per signed-in person, created automatically at sign-up.
--
-- The role decides whether the app shows the patient or the staff area. It is
-- always 'patient' at sign-up and can only be changed on the server (SQL
-- editor or a future admin function), never from the app or from anything the
-- person typed when they registered.

create type public.app_role as enum ('patient', 'staff', 'admin');

create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  role        public.app_role not null default 'patient',
  full_name   text check (char_length(full_name) <= 200),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

comment on table public.profiles is 'One row per account. Role is set on the server only.';

alter table public.profiles enable row level security;

-- A signed-in person may read their own profile, and nothing else.
-- There are deliberately no insert, update or delete policies: clients cannot
-- create profiles or change roles. Staff access to patient profiles comes with
-- the patient-file tables in a later migration.
create policy "profiles: read own"
  on public.profiles
  for select
  to authenticated
  using ((select auth.uid()) = id);

revoke all on public.profiles from anon;
revoke all on public.profiles from authenticated;
grant select on public.profiles to authenticated;

-- Create the profile when an account is created.
-- security definer so it can write past RLS; an empty search_path so nothing
-- can be swapped in under it. The full name is taken from sign-up data, but
-- the role never is.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, nullif(left(trim(new.raw_user_meta_data ->> 'full_name'), 200), ''));
  return new;
end;
$$;

-- Postgres lets everyone run a new function by default. Only the trigger should.
revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
