// The real server against the real migrations: requests go in as the app would send them, and the database is
// reached with the same powerless login as on Cloudflare. Only Resend, Paystack and the file storage are stand-ins.

import type { PGlite } from '@electric-sql/pglite';
import { asServer, memoryBlobs, openDatabase } from '../../server/dev/local.ts';
import { handle } from '../../server/src/app.ts';
import type { Context } from '../../server/src/env.ts';
import { base32, totp } from '../../server/src/secrets.ts';

export const PASSWORD = 'correct horse battery';
export type Answer = { status: number; body: any; headers: Headers };
export type Account = { email: string; id: string; token: string };

export class TestServer {
  readonly pglite: PGlite;
  readonly ctx: Context;
  readonly blobs = memoryBlobs();
  readonly emails: { to: string; subject: string; text: string }[] = [];
  /** Answers for anything that is not an email: url -> answer. */
  outside: (url: string, init?: RequestInit) => Response | Promise<Response> = () => new Response(null, { status: 500 });
  private waiting: Promise<unknown>[] = [];

  private constructor(pglite: PGlite) {
    this.pglite = pglite;
    this.ctx = {
      settings: {
        AUTH_KEY: Buffer.alloc(32, 7).toString('base64'), RESEND_API_KEY: 'resend', EMAIL_FROM: 'a@example.test', EMAILS_PER_HOUR: '1000',
        PAYSTACK_SECRET_KEY: 'paystack-key', WEBSITE_REFERRAL_SECRET: 'x'.repeat(40),
      },
      db: asServer(pglite),
      blobs: this.blobs,
      fetch: (async (url: string, init?: RequestInit) => {
        if (!String(url).startsWith('https://api.resend.com/')) return this.outside(String(url), init);
        const e = JSON.parse(String(init?.body));
        this.emails.push({ to: e.to[0], subject: e.subject, text: e.text });
        return Response.json({ id: 'x' });
      }) as typeof fetch,
      later: (work) => void this.waiting.push(work),
      ip: '203.0.113.7',
      userAgent: 'test-app',
    };
  }

  static async create() {
    return new TestServer(await openDatabase());
  }

  async raw(path: string, init: RequestInit & { ip?: string } = {}): Promise<Response> {
    const { ip, ...rest } = init;
    const answer = await handle({ ...this.ctx, ip: ip ?? this.ctx.ip }, new Request(`https://app.example.test/api/${path}`, rest));
    await Promise.all(this.waiting.splice(0));
    return answer;
  }

  /** A request as the app makes it. */
  async ask(path: string, body: unknown = {}, token?: string, ip?: string): Promise<Answer> {
    const answer = await this.raw(path, {
      method: 'POST', ip, body: JSON.stringify(body),
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    });
    const text = await answer.text();
    return { status: answer.status, headers: answer.headers, body: text ? JSON.parse(text) : null };
  }

  data = (token: string | undefined, plan: Record<string, unknown>) =>
    this.ask('data', { action: 'select', select: '*', ...plan }, token);

  sql = async (text: string, params: unknown[] = []) => (await this.pglite.query<any>(text, params)).rows;

  /** As if enough time has passed since codes and emails were last asked for. */
  forgetLimits = () => this.sql('delete from auth.hits');

  codeFor(email: string): string {
    const code = this.emails.filter((e) => e.to === email).at(-1)?.text.match(/\b\d{8}\b/)?.[0];
    if (!code) throw new Error(`No code was sent to ${email}`);
    return code;
  }

  /** Signs up and types the code, as a person would. */
  async account(email: string, role = 'patient'): Promise<Account> {
    await this.forgetLimits();
    const { body } = await this.ask('auth/sign-up', { email, password: PASSWORD, full_name: 'Test Person' });
    const done = await this.ask('auth/verify', { asker: body.asker, code: this.codeFor(email) });
    const { access_token: token, user } = done.body.session;
    if (role !== 'patient') await this.sql('update public.profiles set role = $2 where id = $1', [user.id, role]);
    return { email, id: user.id, token };
  }

  /** Sets up an authenticator app, and replaces the token of this account. */
  async authenticator(who: Account) {
    const { body: made } = await this.ask('auth/second-step/new', {}, who.token);
    const { body } = await this.ask('auth/second-step', { factor_id: made.id, code: codeAt(made.secret) }, who.token);
    who.token = body.session.access_token;
    return { factorId: made.id as string, secret: made.secret as string };
  }

  async member(email: string, role: 'staff' | 'doctor' | 'admin') {
    const who = await this.account(email, role);
    const factor = await this.authenticator(who);
    return { ...who, ...factor };
  }

  /** A patient whose account is linked to a file. */
  async patient(email: string) {
    const who = await this.account(email);
    const [file] = await this.sql(
      `insert into public.patients (user_id, first_names, surname, id_number, date_of_birth, sex, address)
       values ($1, 'Test', $2, '8001015009087', '1980-01-01', 'female', '1 Test Street') returning id`, [who.id, email.split('@')[0]]);
    return { ...who, patientId: file.id as string };
  }

  close = () => this.pglite.close();
}

/** What an authenticator app shows, `steps` half-minutes from now. */
export function codeAt(secret: string, steps = 0): string {
  let bits = '';
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  for (const ch of secret) bits += alphabet.indexOf(ch).toString(2).padStart(5, '0');
  const bytes = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)));
  if (base32(bytes) !== secret) throw new Error('not a secret');
  return totp(bytes, Math.floor(Date.now() / 30_000) + steps);
}
