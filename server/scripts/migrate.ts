import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const FOLDER = join(import.meta.dirname, '..', '..', 'db', 'migrations');

export type Query = (sql: string, params?: unknown[]) => Promise<any[]>;

/**
 * Brings a database up to date: runs every migration it has not had yet, each in one transaction, and writes
 * down which. `run` takes one or more statements and gives the rows of the last.
 */
export async function migrate(run: (sql: string) => Promise<any[]>, log: (line: string) => void = () => undefined) {
  await run(`create schema if not exists ops;
    create table if not exists ops.migrations (name text primary key, sha256 text not null, at timestamptz not null default now());`);
  // Two people at once: the second waits, then finds nothing left to do.
  await run(`select pg_advisory_lock(hashtext('ops.migrations'))`);
  try {
    const had = new Map<string, string>((await run('select name, sha256 from ops.migrations')).map((r) => [r.name, r.sha256]));
    for (const name of readdirSync(FOLDER).filter((f) => f.endsWith('.sql')).sort()) {
      const sql = readFileSync(join(FOLDER, name), 'utf8');
      const sha256 = createHash('sha256').update(sql.replaceAll('\r\n', '\n')).digest('hex');
      if (had.has(name)) {
        if (had.get(name) !== sha256) throw new Error(`${name} was changed after this database had it. Put the change in a new file.`);
        continue;
      }
      if (!/^\d{14}_[a-z_]+\.sql$/.test(name)) throw new Error(`${name} is not named like the other migrations`);
      try {
        await run('begin');
        await run(sql);
        await run(`insert into ops.migrations (name, sha256) values ('${name}', '${sha256}')`);
        await run('commit');
      } catch (error) {
        await run('rollback');
        throw new Error(`${name} failed, and nothing of it was kept: ${(error as Error).message}`);
      }
      log(`  ${name}`);
    }
  } finally {
    await run(`select pg_advisory_unlock(hashtext('ops.migrations'))`);
  }
}

/** Gives an account a role. Only the practice does this, here: nobody can ask for a role in the app. */
export async function setRole(query: Query, email: string, role: string) {
  if (!['patient', 'staff', 'doctor', 'admin'].includes(role)) throw new Error('The role is one of: patient, staff, doctor, admin');
  const rows = await query(
    'update public.profiles p set role = $2::public.app_role from auth.users u where u.id = p.id and u.email = lower($1) returning p.id', [email, role]);
  if (!rows.length) throw new Error(`There is no account with the address ${email}. Create it in the app first.`);
  // Whatever was signed in under the old role signs in again.
  await query('delete from auth.sessions where user_id = $1', [rows[0].id]);
}

/** For someone who lost the phone with their authenticator app. Check who is asking first. */
export async function removeAuthenticator(query: Query, email: string) {
  const rows = await query('delete from auth.factors f using auth.users u where u.id = f.user_id and u.email = lower($1) returning f.user_id', [email]);
  if (!rows.length) throw new Error(`${email} has no authenticator app.`);
  await query('delete from auth.sessions where user_id = $1', [rows[0].user_id]);
}
