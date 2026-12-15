// Looks after the practice's database, from the practice's own computer:
//
//   npm run db -- migrate                        bring the tables up to date
//   npm run db -- connect CERTIFICATE_ID         let the server on Cloudflare in (run again for a new password)
//   npm run db -- role someone@example.com admin
//   npm run db -- remove-authenticator someone@example.com
//
// It reads the administrator's address of the database from .env.server, which is never committed:
//   DATABASE_ADMIN_URL=postgres://nnsadmin:PASSWORD@NAME.postgres.database.azure.com:5432/nashneurospine
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';
import pg from 'pg';
import { migrate, removeAuthenticator, setRole, type Query } from './migrate.ts';

const [command = '', first = '', role = ''] = process.argv.slice(2);
const given = process.env.DATABASE_ADMIN_URL;
if (!given) throw new Error('.env.server needs DATABASE_ADMIN_URL (docs/SERVER.md)');
const parsed = URL.parse(given);
// Never shows what was typed: the password is in it.
if (!parsed) throw new Error('DATABASE_ADMIN_URL in .env.server could not be read. Use only letters, digits and dashes in the password.');
const url: URL = parsed;
url.search = '';
const database = url.pathname.slice(1);
if (!/^[a-z_]+$/.test(database)) throw new Error('DATABASE_ADMIN_URL must end with the name of the database: /nashneurospine');
const isLocal = ['localhost', '127.0.0.1'].includes(url.hostname);

async function open(name: string) {
  const to = new URL(url);
  to.pathname = `/${name}`;
  // Encrypted, and only to the server whose certificate proves it is the right one.
  const client = new pg.Client({ connectionString: to.href, ssl: isLocal ? false : { rejectUnauthorized: true } });
  await client.connect();
  return client;
}

const commands: Record<string, () => Promise<void>> = {
  async migrate() {
    const server = await open('postgres');
    const { rows } = await server.query('select 1 from pg_database where datname = $1', [database]);
    if (!rows.length) await server.query(`create database "${database}"`);
    await server.end();
    await withDatabase(async (client) => {
      await migrate(async (sql) => {
        // Several statements give several results.
        const result = [await client.query(sql)].flat();
        return result.at(-1)!.rows;
      }, console.log);
      console.log('The database is up to date.');
    });
  },

  async connect() {
    if (!/^[0-9a-f-]{32,36}$/.test(first)) throw new Error('Give the id of the certificate you uploaded to Cloudflare (docs/SERVER.md)');
    const password = randomBytes(32).toString('base64url');
    const to = new URL(url);
    to.username = 'nns_api';
    to.password = password;
    const wrangler = (...args: string[]) => spawnSync(process.execPath, [join(import.meta.dirname, '../../node_modules/wrangler/bin/wrangler.js'), ...args], { encoding: 'utf8' });
    const list = wrangler('hyperdrive', 'list');
    if (list.status !== 0) throw new Error('Sign in to Cloudflare first: npx wrangler login');
    const id = list.stdout.split('\n').find((line) => line.includes('nashneurospine-db'))?.match(/[0-9a-f]{32}/)?.[0];
    await withDatabase((client) => client.query(`alter role nns_api password '${password}'`));
    // Encrypted, and only to a database whose certificate proves it is ours.
    const sure = [`--ca-certificate-id=${first}`, '--sslmode=verify-full',
      // The smallest Azure database takes 35; some stay free for looking after it.
      '--origin-connection-limit=20'];
    // Without its memory: answers are about patients, and must never be given to the next person who asks.
    const done = id
      ? wrangler('hyperdrive', 'update', id, `--connection-string=${to.href}`, '--caching-disabled', ...sure)
      : wrangler('hyperdrive', 'create', 'nashneurospine-db', `--connection-string=${to.href}`, '--caching-disabled', ...sure);
    if (done.status !== 0) {
      throw new Error(`Cloudflare refused: ${(done.stderr || done.stdout).replaceAll(password, '…')}\n`
        + 'The server cannot reach the database until this works: put it right, then run the same command again.');
    }
    const made = id ?? done.stdout.match(/[0-9a-f]{32}/)?.[0];
    console.log(`The server can reach the database now. In server/wrangler.jsonc, under "hyperdrive", the id is:\n  ${made}`);
  },

  role: () => withDatabase(async (client) => {
    await inOne(client, (query) => setRole(query, first, role));
    console.log(`${first} is now ${role}, and signs in again on every device.`);
  }),

  'remove-authenticator': () => withDatabase(async (client) => {
    await inOne(client, (query) => removeAuthenticator(query, first));
    console.log(`${first} sets up an authenticator app again at the next sign-in.`);
  }),
};

async function withDatabase(work: (client: pg.Client) => Promise<unknown>) {
  const client = await open(database);
  try {
    await work(client);
  } finally {
    await client.end();
  }
}

async function inOne(client: pg.Client, work: (query: Query) => Promise<void>) {
  await client.query('begin');
  await work(async (sql, params) => (await client.query(sql, params)).rows);
  await client.query('commit');
}

const chosen = Object.hasOwn(commands, command) ? commands[command] : undefined;
if (!chosen) {
  console.error('Use: npm run db -- migrate | connect CERTIFICATE_ID | role EMAIL ROLE | remove-authenticator EMAIL');
  process.exit(1);
}
try {
  await chosen();
} catch (error) {
  console.error((error as Error).message);
  process.exit(1);
}
