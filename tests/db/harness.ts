// Runs the real migrations in PGlite (Postgres compiled to WebAssembly) with a
// small stand-in for the parts of Supabase they rely on: the anon,
// authenticated and service_role roles, auth.users / auth.uid() / auth.jwt(),
// and storage.buckets / storage.objects. No Docker and no network needed.
//
// Every query a test makes "as" someone runs inside a transaction with the
// same role and JWT claims Supabase's API would set, so row-level security is
// exercised exactly as it is in production.

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite, type Transaction } from '@electric-sql/pglite';

const MIGRATIONS = join(import.meta.dirname, '..', '..', 'supabase', 'migrations');

const SUPABASE_STANDIN = `
create role anon nologin noinherit;
create role authenticated nologin noinherit;
create role service_role nologin noinherit bypassrls;

grant usage on schema public to anon, authenticated, service_role;
-- No default table grants: Supabase stopped giving them (30 May 2026 for new projects).
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;

create schema auth;
grant usage on schema auth to anon, authenticated, service_role;
create table auth.users (
  id                 uuid primary key default gen_random_uuid(),
  email              text unique,
  raw_user_meta_data jsonb not null default '{}'::jsonb,
  created_at         timestamptz not null default now()
);
create function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb
$$;
create function auth.uid() returns uuid language sql stable as $$
  select nullif(auth.jwt() ->> 'sub', '')::uuid
$$;
create function auth.role() returns text language sql stable as $$
  select auth.jwt() ->> 'role'
$$;

create schema storage;
grant usage on schema storage to anon, authenticated, service_role;
create table storage.buckets (
  id                 text primary key,
  name               text not null,
  public             boolean default false,
  file_size_limit    bigint,
  allowed_mime_types text[],
  created_at         timestamptz default now()
);
create table storage.objects (
  id         uuid primary key default gen_random_uuid(),
  bucket_id  text references storage.buckets (id),
  name       text not null,
  owner      uuid,
  metadata   jsonb,
  created_at timestamptz default now(),
  unique (bucket_id, name)
);
alter table storage.objects enable row level security;
grant select on storage.buckets to anon, authenticated, service_role;
grant select, insert, update, delete on storage.objects to anon, authenticated, service_role;
create function storage.foldername(name text) returns text[] language plpgsql immutable as $$
declare
  parts text[] := string_to_array(name, '/');
begin
  return parts[1:array_length(parts, 1) - 1];
end;
$$;
`;

export type Role = 'patient' | 'staff' | 'doctor' | 'admin';

export interface Person {
  id: string;
  email: string;
  role: Role;
}

export interface Session {
  /** aal2 means the person passed MFA in this session. */
  aal?: 'aal1' | 'aal2';
  /** How long ago they typed an authenticator code (aal2 only; default just now). */
  codeMinutesAgo?: number;
}

export class TestDb {
  readonly db: PGlite;

  private constructor(db: PGlite) {
    this.db = db;
  }

  static async create(): Promise<TestDb> {
    const db = await PGlite.create();
    await db.exec(SUPABASE_STANDIN);
    const files = readdirSync(MIGRATIONS).filter((f) => f.endsWith('.sql')).sort();
    for (const file of files) {
      try {
        await db.exec(readFileSync(join(MIGRATIONS, file), 'utf8'));
      } catch (error) {
        throw new Error(`Migration ${file} failed: ${(error as Error).message}`);
      }
    }
    return new TestDb(db);
  }

  /** Signs someone up (as Supabase Auth would), then sets their role on the server. */
  async person(email: string, role: Role = 'patient', fullName?: string): Promise<Person> {
    const meta = JSON.stringify({ full_name: fullName ?? email.split('@')[0], role: 'admin' });
    const { rows } = await this.db.query<{ id: string }>(
      'insert into auth.users (email, raw_user_meta_data) values ($1, $2::jsonb) returning id',
      [email, meta],
    );
    const id = rows[0]!.id;
    if (role !== 'patient') {
      await this.db.query('update public.profiles set role = $2 where id = $1', [id, role]);
    }
    return { id, email, role };
  }

  /**
   * Runs fn as the given person through the API roles; rolls back if fn throws.
   * PGlite has one connection: inside fn use only tx, never t.sql (it would wait forever).
   */
  async as<T>(who: Person | 'anon', fn: (tx: Transaction) => Promise<T>, session: Session = {}): Promise<T> {
    return this.db.transaction(async (tx) => {
      if (who === 'anon') {
        await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ role: 'anon' })]);
        await tx.exec('set local role anon');
      } else {
        const now = Math.floor(Date.now() / 1000);
        const amr = [{ method: 'password', timestamp: now - 6 * 3600 }];
        if (session.aal === 'aal2') amr.push({ method: 'totp', timestamp: now - (session.codeMinutesAgo ?? 0) * 60 });
        const claims = { sub: who.id, role: 'authenticated', aal: session.aal ?? 'aal1', email: who.email, amr, session_id: 'test-session' };
        await tx.query(`select set_config('request.headers', $1, true)`, [
          JSON.stringify({ 'x-forwarded-for': '203.0.113.7, 10.0.0.1', 'user-agent': 'test-app' })]);
        await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(claims)]);
        await tx.exec('set local role authenticated');
      }
      return fn(tx);
    });
  }

  /** As someone who signed in with MFA. */
  asMfa<T>(who: Person, fn: (tx: Transaction) => Promise<T>, session: Session = {}): Promise<T> {
    return this.as(who, fn, { aal: 'aal2', ...session });
  }

  /** As the server (service role), e.g. the payment webhook. */
  async asService<T>(fn: (tx: Transaction) => Promise<T>): Promise<T> {
    return this.db.transaction(async (tx) => {
      await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ role: 'service_role' })]);
      await tx.exec('set local role service_role');
      return fn(tx);
    });
  }

  /** Superuser query, for setting up test data. */
  sql<T = Record<string, unknown>>(text: string, params: unknown[] = []) {
    return this.db.query<T>(text, params);
  }

  /** A patient with a linked patient file, as reception would set it up. */
  async linkedPatient(email: string, details: Record<string, unknown> = {}): Promise<Person & { patientId: string }> {
    const person = await this.person(email);
    const pick = (key: string, fallback: unknown) => (key in details ? details[key] : fallback);
    const { rows } = await this.db.query<{ id: string }>(
      `insert into public.patients (user_id, first_names, surname, id_number, date_of_birth, sex, address)
       values ($1, $2, $3, $4, $5, $6, $7) returning id`,
      [
        person.id,
        pick('first_names', 'Test'),
        pick('surname', 'Patient'),
        pick('id_number', '8001015009087'),
        pick('date_of_birth', '1980-01-01'),
        pick('sex', 'female'),
        pick('address', '1 Test Street, Testville'),
      ],
    );
    return { ...person, patientId: rows[0]!.id };
  }

  close() {
    return this.db.close();
  }
}

/** Resolves to the Postgres error message, or fails if the promise succeeds. */
export async function refused(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    return (error as Error).message;
  }
  throw new Error('Expected the database to refuse this, but it was allowed');
}
