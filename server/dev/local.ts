// The whole server on this computer, without any account: the real code and the real database rules, with Postgres
// inside this program (PGlite), files in a folder, and emails printed here instead of sent.
//
//   npm run server          then, in .env.local:  EXPO_PUBLIC_API_URL=http://localhost:8787
//
// Made-up people only. Everything is in server/.local: delete that folder to start again.

import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join, normalize } from 'node:path';
import { createInterface } from 'node:readline';
import { Readable } from 'node:stream';
import type { ReadableStream as NodeStream } from 'node:stream/web';
import { PGlite } from '@electric-sql/pglite';

import { migrate, removeAuthenticator, setRole, type Query } from '../scripts/migrate.ts';
import { handle } from '../src/app.ts';
import type { BlobStore } from '../src/blobs.ts';
import type { Db } from '../src/db.ts';
import type { Context, Settings } from '../src/env.ts';

/** The server's view of the database: the same login as on Cloudflare, which can do nothing by itself. */
export const asServer = (pglite: PGlite): Db => ({
  transaction: (work) => pglite.transaction(async (tx) => {
    await tx.exec('set local session authorization nns_api');
    return work({ query: (sql, params) => tx.query(sql, params) as never });
    // PGlite does not go back to its own login by itself after the transaction.
  }).finally(() => pglite.exec('set session authorization postgres')),
});

export async function openDatabase(folder?: string): Promise<PGlite> {
  const pglite = await PGlite.create(folder ? { dataDir: folder } : {});
  await migrate(async (sql) => (await pglite.exec(sql)).at(-1)?.rows ?? []);
  return pglite;
}

export const memoryBlobs = (): BlobStore & { all: Map<string, Uint8Array<ArrayBuffer>> } => {
  const all = new Map<string, Uint8Array<ArrayBuffer>>();
  return { all, put: async (name, body) => void all.set(name, body), get: async (name) => all.get(name) ?? null };
};

const folderBlobs = (folder: string): BlobStore => ({
  async put(name, body) {
    const path = join(folder, name);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, body);
  },
  get: async (name) => (existsSync(join(folder, name)) ? new Uint8Array(readFileSync(join(folder, name))) : null),
});

const TYPES: Record<string, string> = { html: 'text/html; charset=utf-8', css: 'text/css', js: 'text/javascript' };
const PUBLIC = join(import.meta.dirname, '..', 'public');

/** The check page, as Cloudflare serves it. */
function page(path: string): Response {
  const file = normalize(join(PUBLIC, path.endsWith('/') ? `${path}index.html` : path));
  if (!file.startsWith(PUBLIC) || !/\.(html|css|js)$/.test(file) || !existsSync(file)) return new Response('Not found', { status: 404 });
  const headers = Object.fromEntries(readFileSync(join(PUBLIC, '_headers'), 'utf8').split('\n').filter((l) => l.startsWith('  '))
    .map((l) => [l.slice(0, l.indexOf(':')).trim(), l.slice(l.indexOf(':') + 1).trim()]));
  return new Response(readFileSync(file), { headers: { ...headers, 'Content-Type': TYPES[file.split('.').pop()!]! } });
}

export function serve(ctx: Omit<Context, 'ip' | 'userAgent'>, port: number, host = '127.0.0.1') {
  const server = createServer(async (incoming, outgoing) => {
    const url = new URL(incoming.url ?? '/', `http://${incoming.headers.host}`);
    const hasBody = incoming.method !== 'GET' && incoming.method !== 'HEAD' && incoming.method !== 'OPTIONS';
    const req = new Request(url, {
      method: incoming.method, headers: incoming.headers as Record<string, string>,
      ...(hasBody ? { body: Readable.toWeb(incoming) as unknown as ReadableStream, duplex: 'half' } : {}),
    } as RequestInit);
    const answer = url.pathname.startsWith('/api/')
      ? await handle({ ...ctx, ip: incoming.socket.remoteAddress ?? 'unknown', userAgent: incoming.headers['user-agent'] ?? '' }, req)
      : page(url.pathname === '/check' ? '/check/' : url.pathname);
    outgoing.writeHead(answer.status, Object.fromEntries(answer.headers));
    if (answer.body) Readable.fromWeb(answer.body as unknown as NodeStream).pipe(outgoing);
    else outgoing.end();
  });
  return new Promise<typeof server>((resolve) => server.listen(port, host, () => resolve(server)));
}

if (import.meta.main) {
  const home = join(import.meta.dirname, '..', '.local');
  mkdirSync(home, { recursive: true });
  const keyFile = join(home, 'auth-key');
  if (!existsSync(keyFile)) writeFileSync(keyFile, randomBytes(32).toString('base64'));
  const settings: Settings = {
    AUTH_KEY: readFileSync(keyFile, 'utf8'), RESEND_API_KEY: 'local', EMAIL_FROM: 'local', EMAILS_PER_HOUR: '1000',
    WEBSITE_REFERRAL_SECRET: process.env.WEBSITE_REFERRAL_SECRET,
  };
  const pglite = await openDatabase(join(home, 'database'));
  const send: typeof fetch = async (input, init) => {
    if (String(input) !== 'https://api.resend.com/emails') return Response.error();
    const email = JSON.parse(String(init?.body)) as { to: string[]; subject: string; text: string };
    console.log(`\n--- email to ${email.to[0]}: ${email.subject}\n${email.text}\n---`);
    return Response.json({ id: 'local' });
  };
  const port = Number(process.env.PORT) || 8787;
  // HOST=0.0.0.0 lets a phone or tablet on the same Wi-Fi in.
  await serve({ settings, db: asServer(pglite), blobs: folderBlobs(join(home, 'files')), fetch: send, later: (work) => void work }, port, process.env.HOST);
  console.log(`The server runs on http://localhost:${port}. Made-up people only.\n`
    + 'Type "role someone@example.com admin" (or doctor, staff, patient), or "remove-authenticator someone@example.com".');

  const query: Query = async (sql, params) => (await pglite.query(sql, params)).rows as any[];
  createInterface({ input: process.stdin }).on('line', async (line) => {
    const [command, email = '', role = ''] = line.trim().split(/\s+/);
    if (!command) return;
    try {
      if (command === 'role') await setRole(query, email, role);
      else if (command === 'remove-authenticator') await removeAuthenticator(query, email);
      else throw new Error('Not a command.');
      console.log('Done.');
    } catch (error) {
      console.log((error as Error).message);
    }
  });
}
