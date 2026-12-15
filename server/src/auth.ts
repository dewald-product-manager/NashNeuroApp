import { become, type Tx } from './db.ts';
import { CODE_LENGTH, CODE_MINUTES, emailReady, sendEmail } from './emails.ts';
import type { Context } from './env.ts';
import { ApiError, json, network, readJson, text } from './http.ts';
import {
  base32, hashPassword, hashToken, keyedHash, newCode, newToken, newTotpSecret, passwordMatches, sameText, seal, totpStep, unseal,
} from './secrets.ts';
import { bearer, findSession, methods, type Session } from './sessions.ts';

// Sign-up, sign-in, "forgot your password" and authenticator apps.
//
// Two rules run through all of it:
//   * Nobody learns from an answer, or from how long it took, whether an address has an account.
//   * A count of failed tries must stay even when the answer is a refusal. So work inside a transaction
//     returns its refusal, and only a programming error throws there.

export const MIN_PASSWORD_LENGTH = 10;
export const RESEND_WAIT_SECONDS = 60;
export const MAX_PASSWORD_LENGTH = 200;
const CODE_TRIES = 5;
/** How many unfinished sign-ups for one address a password is checked against. */
const SIGN_UPS_CHECKED = 2;

const REFUSALS = {
  invalid_credentials: [400, 'That email and password do not match.'],
  email_not_confirmed: [400, 'This email address was not confirmed yet.'],
  otp_expired: [400, 'That code is wrong or has expired.'],
  over_request_rate_limit: [429, 'Too many tries. Wait a while, then try again.'],
  over_email_send_rate_limit: [429, 'Too many codes were asked for. Wait a few minutes, then try again.'],
  email_address_invalid: [400, 'That email address does not work.'],
  weak_password: [400, 'That password is too easy to guess.'],
  same_password: [400, 'That is already your password.'],
  insufficient_aal: [403, 'The code from your authenticator app is needed first.'],
  recovery_needed: [403, 'Ask for a new code first, under "Forgot your password?".'],
  staff_only: [403, 'Only the practice needs an authenticator app.'],
  factor_exists: [409, 'This account already has an authenticator app.'],
  wrong_password: [400, 'That password is not right.'],
  forms_mode_staff_only: [403, 'Only someone who works at the practice can do this.'],
  unexpected_failure: [503, 'The email could not be sent. Please try again later.'],
} as const;
type Refusal = keyof typeof REFUSALS;

export function refuse(code: Refusal): never {
  const [status, message] = REFUSALS[code];
  throw new ApiError(status, code, message);
}

class Refused {
  readonly code: Refusal;
  constructor(code: Refusal) {
    this.code = code;
  }
}
export const refused = (code: Refusal) => new Refused(code);

/** Runs `work` as the sign-in service. A refusal it returns is thrown only after the transaction was kept. */
export async function inAuth<T>(ctx: Context, work: (tx: Tx) => Promise<T | Refused>): Promise<T> {
  const result = await ctx.db.transaction(async (tx) => {
    await become(tx, 'auth_service');
    return work(tx);
  });
  return result instanceof Refused ? refuse(result.code) : result;
}

type Limit = { key: string; max: number; seconds: number };

/**
 * Counts this try against every limit. False when one of them is used up. A lock for the length of the
 * transaction makes simultaneous tries count one after the other.
 */
export async function allowed(ctx: Context, tx: Tx, limits: Limit[]): Promise<boolean> {
  for (const { key, max, seconds } of limits) {
    const hashed = keyedHash(ctx.settings.AUTH_KEY, 'limit', key);
    await tx.query('select pg_advisory_xact_lock(hashtextextended($1, 0))', [hashed]);
    const { rows } = await tx.query<{ n: number }>(
      'select count(*)::int as n from auth.hits where key = $1 and at > now() - ($2::text)::interval', [hashed, `${seconds} seconds`]);
    if (rows[0]!.n >= max) return false;
    await tx.query('insert into auth.hits (key) values ($1)', [hashed]);
  }
  return true;
}

export const MINUTE = 60;
export const HOUR = 3600;

/** Password tries. One address from anywhere has a high limit: a low one would let a stranger lock a doctor out. */
const signInLimits = (ctx: Context, email: string): Limit[] => [
  { key: `sign-in-from:${network(ctx.ip)}`, max: 60, seconds: 15 * MINUTE },
  { key: `sign-in:${email}:${network(ctx.ip, 48)}`, max: 10, seconds: 15 * MINUTE },
  { key: `sign-in-to:${email}`, max: 1000, seconds: HOUR },
];

/** Counted for every address, so a refusal does not reveal that an address has an account. */
const emailLimits = (ctx: Context, email: string): Limit[] => [
  { key: `email-from:${network(ctx.ip)}`, max: 12, seconds: HOUR },
  // A little under the minute the app counts down, so its button never comes back too early.
  { key: `email-wait:${email}:${network(ctx.ip, 48)}`, max: 1, seconds: RESEND_WAIT_SECONDS - 5 },
  { key: `email-to:${email}:${network(ctx.ip, 48)}`, max: 6, seconds: HOUR },
  // From everywhere together more, so a stranger cannot easily keep the owner from getting a code.
  { key: `email-to:${email}`, max: 20, seconds: HOUR },
];

type CodeKind = 'email' | 'recovery';

/**
 * An allowance for all codes together, so the app can never use up what it shares with the website's forms.
 * New passwords have their own, and the practice's people one more: neither made-up sign-ups nor someone's many
 * patient accounts must keep a doctor from a new password.
 */
async function emailsLeft(ctx: Context, tx: Tx, kind: CodeKind, email: string): Promise<boolean> {
  const staff = kind === 'recovery' && (await tx.query(
    `select 1 from public.profiles p join auth.users u on u.id = p.id where u.email = $1 and p.role <> 'patient'`, [email])).rows.length > 0;
  const allowance = staff ? 'recovery:staff' : kind;
  const ok = await allowed(ctx, tx, [{ key: `emails:${allowance}`, max: Number(ctx.settings.EMAILS_PER_HOUR) || 30, seconds: HOUR }]);
  if (!ok) console.error('[email] the hourly limit for codes is used up (EMAILS_PER_HOUR):', allowance);
  return ok;
}

export function emailOf(value: unknown): string {
  const email = text(value, 254).trim().toLowerCase();
  return /^[^\s@<>",;:\\()[\]]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(email) ? email : refuse('email_address_invalid');
}

function newPassword(value: unknown): string {
  const password = text(value, MAX_PASSWORD_LENGTH);
  return password.length >= MIN_PASSWORD_LENGTH && new Set(password).size >= 4 ? password : refuse('weak_password');
}

/**
 * Emails a fresh code for the request that `find` gives; older codes for it stop working. It runs after the answer
 * was sent, because everything here depends on whether the address has an account, and takes time. One
 * transaction: the connection closes after it.
 */
async function sendCode(ctx: Context, find: (tx: Tx) => Promise<{ id: string; kind: CodeKind; email: string } | undefined>): Promise<void> {
  try {
    const send = await inAuth(ctx, async (tx) => {
      const request = await find(tx);
      if (!request || !(await emailsLeft(ctx, tx, request.kind, request.email))) return null;
      const { id, kind, email } = request;
      if (kind === 'email' && (await tx.query('select 1 from auth.users where email = $1', [email])).rows.length) {
        return { email, what: 'alreadyThere' as const, code: undefined };
      }
      const code = newCode(CODE_LENGTH);
      await tx.query(
        'update auth.codes set code_hash = $2, attempts = 0, code_until = now() + ($3::text)::interval where id = $1::uuid',
        [id, keyedHash(ctx.settings.AUTH_KEY, 'code', `${id}:${code}`), `${CODE_MINUTES} minutes`]);
      return { email, what: kind === 'email' ? 'confirm' as const : 'recovery' as const, code };
    });
    if (send) await sendEmail(ctx, send.email, send.what, send.code);
  } catch (error) {
    console.error('[email] a code could not be made', (error as { code?: string }).code ?? 'unknown');
  }
}

const describe = (s: Session, token: string) => ({
  access_token: token,
  user: { id: s.user_id, email: s.email },
  aal: s.second_step_at ? 'aal2' : 'aal1',
  amr: methods(s),
  factor_id: s.factor_id,
  recovery: s.recovery,
});

export async function startSession(ctx: Context, tx: Tx, userId: string, options: { recovery?: boolean; secondStep?: boolean } = {}) {
  const token = newToken();
  await tx.query(
    `insert into auth.sessions (user_id, token_hash, user_agent, recovery_until, second_step_at)
     values ($1::uuid, $2, $3, now() + ($4::text)::interval, case when $5 = 'yes' then now() end)`,
    [userId, hashToken(token), ctx.userAgent.slice(0, 300), options.recovery ? '30 minutes' : null, options.secondStep ? 'yes' : 'no']);
  return describe(await findSession(tx, token), token);
}

// ------------------------------------------------------------------ accounts

async function signUp(ctx: Context, body: Record<string, unknown>) {
  const email = emailOf(body.email);
  const password = newPassword(body.password);
  const fullName = text(body.full_name, 200).trim();
  if (!emailReady(ctx)) refuse('unexpected_failure');
  const asker = newToken();
  const passwordHash = await hashPassword(ctx.settings.AUTH_KEY, password);
  // Kept for every address, also one that has an account: otherwise signing in afterwards would tell them apart.
  const id = await inAuth(ctx, async (tx) => {
    if (!(await allowed(ctx, tx, emailLimits(ctx, email)))) return refused('over_email_send_rate_limit');
    const { rows } = await tx.query<{ id: string }>(
      `insert into auth.codes (kind, email, asker_hash, password_hash, full_name) values ('email', $1, $2, $3, $4) returning id`,
      [email, hashToken(asker), passwordHash, fullName]);
    return rows[0]!.id;
  });
  ctx.later(sendCode(ctx, async () => ({ id, kind: 'email', email })));
  return { asker };
}

async function recover(ctx: Context, body: Record<string, unknown>) {
  const email = emailOf(body.email);
  if (!emailReady(ctx)) refuse('unexpected_failure');
  const asker = newToken();
  await inAuth(ctx, async (tx) => ((await allowed(ctx, tx, emailLimits(ctx, email))) ? {} : refused('over_email_send_rate_limit')));
  ctx.later(sendCode(ctx, async (tx) =>
    (await tx.query<{ id: string; kind: CodeKind; email: string }>(
      `insert into auth.codes (kind, email, asker_hash, user_id) select 'recovery', email, $2, id from auth.users where email = $1
       returning id, kind, email`, [email, hashToken(asker)])).rows[0]));
  return { asker };
}

/** A new code for the same request. */
async function resend(ctx: Context, body: Record<string, unknown>) {
  const email = emailOf(body.email);
  const asker = text(body.asker, 100);
  if (!emailReady(ctx)) refuse('unexpected_failure');
  await inAuth(ctx, async (tx) => ((await allowed(ctx, tx, emailLimits(ctx, email))) ? {} : refused('over_email_send_rate_limit')));
  ctx.later(sendCode(ctx, async (tx) =>
    (await tx.query<{ id: string; kind: CodeKind; email: string }>(
      `select id, kind, email from auth.codes where asker_hash = $1 and email = $2 and created_at > now() - interval '1 day' for update`,
      [hashToken(asker), email])).rows[0]));
  return {};
}

type Waiting = {
  id: string; kind: CodeKind; email: string; user_id: string | null; password_hash: string | null;
  full_name: string | null; code_hash: string; attempts: number;
};

/** The code from the email. It makes the account, or opens the way to a new password, and signs in. */
async function verify(ctx: Context, body: Record<string, unknown>) {
  const asker = text(body.asker, 100);
  const code = text(body.code, 20);
  const session = await inAuth(ctx, async (tx) => {
    if (!(await allowed(ctx, tx, [{ key: `code-from:${network(ctx.ip)}`, max: 60, seconds: HOUR }]))) return refused('over_request_rate_limit');
    // Simultaneous tries wait for each other, also when there is nothing to find: the waiting must not tell either.
    await tx.query('select pg_advisory_xact_lock(hashtextextended($1, 0))', [hashToken(asker)]);
    const { rows } = await tx.query<Waiting>(
      `select id, kind, email, user_id, password_hash, full_name, code_hash, attempts from auth.codes
       where asker_hash = $1 and code_until > now() and code_hash is not null for update`, [hashToken(asker)]);
    const request = rows[0];
    const right = request && request.attempts < CODE_TRIES
      && sameText(request.code_hash, keyedHash(ctx.settings.AUTH_KEY, 'code', `${request.id}:${code}`));
    if (!right) {
      // Also without a request, so it takes as long.
      await tx.query('update auth.codes set attempts = attempts + 1 where id = $1::uuid', [request?.id ?? null]);
      return refused('otp_expired');
    }
    // Used: this code, and every other one of its kind waiting for the address.
    if (request.kind === 'recovery') {
      await tx.query(`delete from auth.codes where email = $1 and kind = 'recovery'`, [request.email]);
      return startSession(ctx, tx, request.user_id!, { recovery: true });
    }
    await tx.query('delete from auth.codes where id = $1::uuid', [request.id]);
    // Someone else's sign-up for this address stays, without a code that works: if it vanished, they would learn
    // the day the owner joined.
    await tx.query(`update auth.codes set code_hash = null where email = $1 and kind = 'email'`, [request.email]);
    const { rows: made } = await tx.query<{ id: string }>(
      `insert into auth.users (email, password_hash, raw_user_meta_data) values ($1, $2, jsonb_build_object('full_name', $3::text))
       on conflict (email) do nothing returning id`, [request.email, request.password_hash, request.full_name]);
    return made[0] ? startSession(ctx, tx, made[0].id) : refused('otp_expired');
  });
  return { session };
}

async function signIn(ctx: Context, body: Record<string, unknown>) {
  const email = emailOf(body.email);
  const password = text(body.password, MAX_PASSWORD_LENGTH);
  const { user, signUps } = await inAuth(ctx, async (tx) => {
    if (!(await allowed(ctx, tx, signInLimits(ctx, email)))) return refused('over_request_rate_limit');
    const { rows: users } = await tx.query<{ id: string; password_hash: string }>('select id, password_hash from auth.users where email = $1', [email]);
    // Signed up, but never typed the code.
    const { rows: signUps } = await tx.query<{ id: string; password_hash: string }>(
      `select id, password_hash from auth.codes where kind = 'email' and email = $1 and created_at > now() - interval '1 day'
       order by created_at desc limit ${SIGN_UPS_CHECKED}`, [email]);
    return { user: users[0], signUps };
  });
  // Always the same number of checks, whatever exists, so neither the answer nor the time tells who has an account.
  // One after the other: each needs 16 MB of the Worker's 128.
  const isUser = await passwordMatches(ctx.settings.AUTH_KEY, password, user?.password_hash ?? null);
  let waiting: { id: string } | undefined;
  for (let i = 0; i < SIGN_UPS_CHECKED; i++) {
    const matches = await passwordMatches(ctx.settings.AUTH_KEY, password, signUps[i]?.password_hash ?? null);
    if (matches) waiting ??= signUps[i];
  }

  if (!isUser) {
    if (!waiting) return refuse('invalid_credentials');
    // The password shows this is who signed up, so this device may finish it with the code.
    const asker = newToken();
    await inAuth(ctx, async (tx) => {
      const { rows } = await tx.query('update auth.codes set asker_hash = $2 where id = $1::uuid returning id', [waiting.id, hashToken(asker)]);
      return rows.length ? {} : refused('invalid_credentials');
    });
    throw new ApiError(400, 'email_not_confirmed', REFUSALS.email_not_confirmed[1], { asker });
  }
  const session = await inAuth(ctx, async (tx) => {
    // The password may have been changed while it was being checked.
    const { rows } = await tx.query('select 1 from auth.users where id = $1::uuid and password_hash = $2 for share', [user!.id, user!.password_hash]);
    return rows.length ? startSession(ctx, tx, user!.id) : refused('invalid_credentials');
  });
  return { session };
}

/** Choosing a new password, after a "forgot your password" code. Every other device is signed out with it. */
async function setPassword(ctx: Context, req: Request, body: Record<string, unknown>) {
  const token = bearer(req);
  const password = newPassword(body.password);
  const before = await inAuth(ctx, async (tx) => {
    const session = await findSession(tx, token);
    // Someone who can read the mailbox still needs the authenticator app.
    if (session.factor_id && !session.second_step_at) return refused('insufficient_aal');
    if (!(await allowed(ctx, tx, [{ key: `password:${session.user_id}`, max: 10, seconds: HOUR }]))) return refused('over_request_rate_limit');
    const { rows } = await tx.query<{ password_hash: string | null }>('select password_hash from auth.users where id = $1::uuid', [session.user_id]);
    return { session, hash: rows[0]!.password_hash };
  });
  const { session } = before;
  const same = await passwordMatches(ctx.settings.AUTH_KEY, password, before.hash);
  // Asked again because the first answer got lost: it was saved.
  if (!session.recovery) return same ? {} : refuse('recovery_needed');
  if (same) return refuse('same_password');
  const hash = await hashPassword(ctx.settings.AUTH_KEY, password);
  await inAuth(ctx, async (tx) => {
    const { rows } = await tx.query(
      'update auth.sessions set recovery_until = null where id = $1::uuid and recovery_until > now() returning id', [session.id]);
    if (!rows.length) return refused('recovery_needed');
    await tx.query('update auth.users set password_hash = $2, password_changed_at = now() where id = $1::uuid', [session.user_id, hash]);
    await tx.query('delete from auth.sessions where user_id = $1::uuid and id <> $2::uuid', [session.user_id, session.id]);
    await tx.query('delete from auth.codes where user_id = $1::uuid', [session.user_id]);
    return {};
  });
  if (emailReady(ctx)) ctx.later(sendEmail(ctx, session.email, 'passwordChanged'));
  return {};
}

/** This device only: whoever has just the password must not be able to sign the owner out everywhere else. */
async function signOut(ctx: Context, req: Request) {
  const token = bearer(req);
  return inAuth(ctx, async (tx) => {
    await tx.query('delete from auth.sessions where id = $1::uuid', [(await findSession(tx, token)).id]);
    return {};
  });
}

async function readSession(ctx: Context, req: Request) {
  const token = bearer(req);
  return inAuth(ctx, async (tx) => ({ session: describe(await findSession(tx, token), token) }));
}

// --------------------------------------------------------- authenticator app

async function enrol(ctx: Context, req: Request) {
  const token = bearer(req);
  return inAuth(ctx, async (tx) => {
    const session = await findSession(tx, token);
    // A patient never needs one, and a thief with the password could use it to keep the owner out for good.
    if (session.role === 'patient') return refused('staff_only');
    if (session.factor_id) return refused('factor_exists');
    const secret = newTotpSecret();
    await tx.query('delete from auth.factors where user_id = $1::uuid and not verified', [session.user_id]);
    const { rows } = await tx.query<{ id: string }>(
      'insert into auth.factors (user_id, secret) values ($1::uuid, $2) returning id',
      [session.user_id, seal(ctx.settings.AUTH_KEY, session.user_id, secret)]);
    const shown = base32(secret);
    const label = encodeURIComponent(`NashNeuroSpine:${session.email}`);
    return { id: rows[0]!.id, secret: shown, uri: `otpauth://totp/${label}?secret=${shown}&issuer=NashNeuroSpine&algorithm=SHA1&digits=6&period=30` };
  });
}

export type Factor = { id: string; verified: boolean; secret: string; last_step: string };

/** Counts a try at an authenticator code. `standing` says what the person already showed. */
export async function codeTryAllowed(ctx: Context, tx: Tx, userId: string, standing: string): Promise<boolean> {
  const { rows: [user] } = await tx.query<{ since: string }>('select coalesce(password_changed_at::text, \'\') as since from auth.users where id = $1::uuid', [userId]);
  return allowed(ctx, tx, [
    { key: `totp:${userId}:${standing}`, max: 10, seconds: 10 * MINUTE },
    // Guessing for weeks with a stolen password must not pay. A new password starts the count again.
    ...(standing === 'new' ? [{ key: `totp-day:${userId}:${user!.since}`, max: 100, seconds: 24 * HOUR }] : []),
  ]);
}

/** Whether the code is right and was not used before. The factor must have been read "for update". */
export async function acceptCode(ctx: Context, tx: Tx, userId: string, factor: Factor, code: string): Promise<boolean> {
  const step = totpStep(unseal(ctx.settings.AUTH_KEY, userId, factor.secret), code);
  // A code someone read over a shoulder does not work a second time.
  if (step === null || step <= Number(factor.last_step)) return false;
  await tx.query('update auth.factors set verified = true, last_step = ($2::text)::bigint where id = $1::uuid', [factor.id, String(step)]);
  return true;
}

/** A code from the authenticator app: finishes setting it up, signs staff in, and proves the doctor is there to sign. */
async function secondStep(ctx: Context, req: Request, body: Record<string, unknown>) {
  const token = bearer(req);
  const code = text(body.code, 10);
  const { session, added } = await inAuth(ctx, async (tx) => {
    const now = await findSession(tx, token);
    // Someone who has only the password must not use up the tries of the doctor's own device, or of a password reset.
    const standing = now.second_step_at ? now.id : now.recovery ? 'recovery' : 'new';
    if (!(await codeTryAllowed(ctx, tx, now.user_id, standing))) return refused('over_request_rate_limit');
    const { rows } = await tx.query<Factor>(
      'select id, verified, secret, last_step from auth.factors where user_id = $1::uuid and id::text = $2 for update', [now.user_id, text(body.factor_id, 40)]);
    const factor = rows[0];
    // Once there is a working authenticator app, an unfinished other one counts for nothing.
    if (!factor || (now.factor_id && now.factor_id !== factor.id) || (!factor.verified && now.role === 'patient')) return refused('otp_expired');
    if (!(await acceptCode(ctx, tx, now.user_id, factor, code))) return refused('otp_expired');
    // A new token for a new standing, so an older copy of the token never gains it. A device that had it already
    // keeps its token: if this answer got lost, the doctor would be thrown out in the middle of signing.
    const fresh = now.second_step_at ? token : newToken();
    await tx.query('update auth.sessions set second_step_at = now(), token_hash = $2 where id = $1::uuid', [now.id, hashToken(fresh)]);
    // Setting one up: every other device signed in with the password alone has to sign in again.
    if (!factor.verified) await tx.query('delete from auth.sessions where user_id = $1::uuid and id <> $2::uuid', [now.user_id, now.id]);
    return { session: describe(await findSession(tx, fresh), fresh), added: !factor.verified };
  });
  if (added && emailReady(ctx)) ctx.later(sendEmail(ctx, session.user.email, 'authenticatorAdded'));
  return { session };
}

/** Removes what is no longer needed. Runs once a day. */
export const tidy = (ctx: Context) =>
  inAuth(ctx, async (tx) => {
    await tx.query(`delete from auth.hits where at < now() - interval '1 day'`);
    await tx.query(`delete from auth.codes where created_at < now() - interval '1 day'`);
    await tx.query(`delete from auth.sessions where seen_at < now() - interval '30 days' or created_at < now() - interval '90 days'`);
    await tx.query(`update public.forms_devices set ended_at = now() where ended_at is null and seen_at < now() - interval '30 days'`);
    await tx.query('delete from auth.forms_tokens t using public.forms_devices d where d.id = t.device_id and d.ended_at is not null');
    await tx.query(`delete from auth.factors where not verified and created_at < now() - interval '1 day'`);
    return {};
  });

export async function auth(ctx: Context, req: Request, path: string): Promise<Response> {
  if (path === 'session' && req.method === 'GET') return json(200, await readSession(ctx, req));
  if (req.method !== 'POST') throw new ApiError(405, 'bad_request', 'Use POST.');
  const body = await readJson(req, 10_000);
  const actions: Record<string, () => Promise<unknown>> = {
    'sign-up': () => signUp(ctx, body),
    'sign-in': () => signIn(ctx, body),
    recover: () => recover(ctx, body),
    resend: () => resend(ctx, body),
    verify: () => verify(ctx, body),
    password: () => setPassword(ctx, req, body),
    'sign-out': () => signOut(ctx, req),
    'second-step/new': () => enrol(ctx, req),
    'second-step': () => secondStep(ctx, req, body),
  };
  const action = Object.hasOwn(actions, path) ? actions[path] : undefined;
  if (!action) throw new ApiError(404, 'not_found', 'Not found.');
  return json(200, await action());
}
