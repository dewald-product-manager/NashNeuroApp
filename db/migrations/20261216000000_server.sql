-- What the server needs now that it runs on Cloudflare with its own sign-in.

-- The server's own work goes through row-level security like everything else: no role here may skip it.
create policy "payments: the server" on public.payment_requests to service_role using (true) with check (true);
create policy "payment events: the server" on public.payment_events to service_role using (true) with check (true);
create policy "files: the server" on storage.objects to service_role using (true) with check (true);

-- Sign-in looks at the role (staff sessions are shorter) and nothing else.
grant select (id, role) on public.profiles to auth_service;
create policy "profiles: the sign-in service" on public.profiles for select to auth_service using (true);

-- Functions are open only to whoever was given them by name.
do $$
declare
  f regprocedure;
begin
  for f in
    select p.oid::regprocedure from pg_catalog.pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.prorettype = 'pg_catalog.trigger'::regtype
  loop
    execute format('revoke execute on function %s from public, anon, authenticated, service_role', f);
  end loop;
end;
$$;
