import {
  acceptCode, allowed, codeTryAllowed, emailOf, HOUR, inAuth, MAX_PASSWORD_LENGTH, MINUTE, refuse, refused, startSession, type Factor,
} from './auth.ts';
import { explain } from './data.ts';
import { become, type Tx } from './db.ts';
import type { Context } from './env.ts';
import { ApiError, json, network, readJson, text } from './http.ts';
import { hashToken, newToken, passwordMatches } from './secrets.ts';
import { bearer, findSession, type Session } from './sessions.ts';

// Forms mode: an iPad that patients may hold (db/migrations/20261216000100_forms_mode.sql).
//
//   lock     staff, with their password: the iPad's staff session is deleted, and it gets a token for forms only
//   list     the forms chosen for this iPad
//   send     one filled-in form
//   unlock   anyone who works at the practice, with everything a full sign-in needs
//
// The token for forms is not a session: every other address of this server refuses it.

const ended = () => new ApiError(401, 'forms_mode_ended', 'This iPad no longer takes forms. Please give it back to reception.');

type Device = { id: string; name: string };

/** The iPad behind a token. Leaves the transaction in the sign-in role. */
async function findDevice(tx: Tx, token: string): Promise<Device | null> {
  const { rows } = await tx.query<Device & { stale: boolean }>(
    `select d.id, d.name, d.seen_at < now() - interval '5 minutes' as stale
     from auth.forms_tokens t join public.forms_devices d on d.id = t.device_id
     where t.token_hash = $1 and d.ended_at is null and d.seen_at > now() - interval '30 days'`, [hashToken(token)]);
  const device = rows[0];
  if (device?.stale) await tx.query('update public.forms_devices set seen_at = now() where id = $1::uuid', [device.id]);
  return device ?? null;
}

/** One transaction as an iPad in forms mode: a role that can reach no table at all. */
async function asDevice<T>(ctx: Context, device: Device, work: (tx: Tx) => Promise<T>): Promise<T> {
  return ctx.db.transaction(async (tx) => {
    await become(tx, 'forms_device', { role: 'forms_device', forms_device: device.id }, { 'x-forwarded-for': ctx.ip, 'user-agent': ctx.userAgent.slice(0, 300) });
    return work(tx);
  });
}

const needsSecondStep = async (tx: Tx) =>
  (await tx.query<{ on: boolean }>('select require_staff_mfa as on from public.app_settings')).rows[0]?.on ?? true;

// -------------------------------------------------------------------- lock

async function lock(ctx: Context, req: Request, body: Record<string, unknown>) {
  const token = bearer(req);
  const password = text(body.password, MAX_PASSWORD_LENGTH);
  const name = text(body.name, 60).trim();
  const forms = Array.isArray(body.forms) ? [...new Set(body.forms)] : [];
  if (!name || !forms.length || forms.length > 30 || !forms.every((f) => typeof f === 'string' && /^[a-z0-9-]{1,60}$/.test(f))) {
    throw new ApiError(400, 'bad_request', 'Give the iPad a name and choose at least one form.');
  }
  const mayLock = async (tx: Tx, session: Session) => session.role !== 'patient' && (session.second_step_at !== null || !(await needsSecondStep(tx)));

  const hash = await inAuth(ctx, async (tx) => {
    const session = await findSession(tx, token);
    if (!(await mayLock(tx, session))) return refused('forms_mode_staff_only');
    if (!(await allowed(ctx, tx, [{ key: `forms-lock:${session.user_id}`, max: 10, seconds: 15 * MINUTE }]))) return refused('over_request_rate_limit');
    const { rows } = await tx.query<{ password_hash: string | null }>('select password_hash from auth.users where id = $1::uuid', [session.user_id]);
    return rows[0]!.password_hash;
  });
  if (!(await passwordMatches(ctx.settings.AUTH_KEY, password, hash))) return refuse('wrong_password');

  const fresh = newToken();
  await inAuth(ctx, async (tx) => {
    // Again, because checking the password took a while.
    const session = await findSession(tx, token);
    if (!(await mayLock(tx, session))) return refused('forms_mode_staff_only');
    // The log names who did it.
    await become(tx, 'auth_service', { role: 'auth_service', sub: session.user_id });
    const { rows } = await tx.query<{ id: string }>(
      `insert into public.forms_devices (name, form_slugs, locked_by)
       select $1, array(select jsonb_array_elements_text(($2::text)::jsonb)), $3::uuid returning id`, [name, JSON.stringify(forms), session.user_id]);
    await tx.query('insert into auth.forms_tokens (device_id, token_hash) values ($1::uuid, $2)', [rows[0]!.id, hashToken(fresh)]);
    // In the same transaction: there is never a moment in which the iPad is locked and still signed in.
    await tx.query('delete from auth.sessions where id = $1::uuid', [session.id]);
    return {};
  });
  return { forms_mode: { token: fresh, name } };
}

// ------------------------------------------------------------------ unlock

/**
 * A full sign-in in one step, for staff only: a patient's own account must not be a way out of forms mode. It also
 * works when the iPad was stopped from another device, so a locked iPad can always be opened again.
 */
async function unlock(ctx: Context, req: Request, body: Record<string, unknown>) {
  const email = emailOf(body.email);
  const password = text(body.password, MAX_PASSWORD_LENGTH);
  const code = text(body.code, 10).trim();
  const token = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(req.headers.get('authorization') ?? '')?.[1];
  const user = await inAuth(ctx, async (tx) => {
    // Counted for each iPad: everyone on the practice's Wi-Fi has the same address, and a phone in the waiting room
    // must not be able to keep the iPads locked. Only an iPad that was stopped, and tidied away that night
    // (auth.ts), is counted by its address.
    const device = token
      ? (await tx.query<{ device_id: string }>('select device_id from auth.forms_tokens where token_hash = $1', [hashToken(token)])).rows[0]?.device_id
      : undefined;
    const ok = await allowed(ctx, tx, [
      // Apart from the limits for signing in: a patient playing with this screen must not keep staff out elsewhere.
      { key: `forms-unlock-from:${device ?? `unknown:${network(ctx.ip)}`}`, max: 40, seconds: 15 * MINUTE },
      { key: `forms-unlock:${email}:${device ?? `unknown:${network(ctx.ip, 48)}`}`, max: 10, seconds: 15 * MINUTE },
      { key: `sign-in-to:${email}`, max: 1000, seconds: HOUR },
    ]);
    if (!ok) return refused('over_request_rate_limit');
    return (await tx.query<{ id: string; password_hash: string }>('select id, password_hash from auth.users where email = $1', [email])).rows[0] ?? null;
  });
  // Checked also when there is no such account, so the time does not tell.
  const right = await passwordMatches(ctx.settings.AUTH_KEY, password, user?.password_hash ?? null);
  if (!user || !right) return refuse('invalid_credentials');

  const session = await inAuth(ctx, async (tx) => {
    const { rows: [now] } = await tx.query<{ role: string }>(
      `select p.role::text as role from auth.users u join public.profiles p on p.id = u.id
       where u.id = $1::uuid and u.password_hash = $2 for share of u`, [user.id, user.password_hash]);
    if (!now) return refused('invalid_credentials');
    if (now.role === 'patient') return refused('forms_mode_staff_only');
    const { rows: [factor] } = await tx.query<Factor>(
      'select id, verified, secret, last_step from auth.factors where user_id = $1::uuid and verified for update', [user.id]);
    if (factor) {
      if (!(await codeTryAllowed(ctx, tx, user.id, 'new'))) return refused('over_request_rate_limit');
      if (!(await acceptCode(ctx, tx, user.id, factor, code))) return refused('otp_expired');
    } else if (await needsSecondStep(tx)) return refused('insufficient_aal');

    await become(tx, 'auth_service', { role: 'auth_service', sub: user.id });
    if (token) {
      const { rows } = await tx.query<{ device_id: string }>('delete from auth.forms_tokens where token_hash = $1 returning device_id', [hashToken(token)]);
      if (rows[0]) await tx.query('update public.forms_devices set ended_at = now() where id = $1::uuid and ended_at is null', [rows[0].device_id]);
    }
    return startSession(ctx, tx, user.id, { secondStep: Boolean(factor) });
  });
  return { session };
}

// ------------------------------------------------------------------- forms

type Section = { fields?: { type?: string }[] };

/** This iPad sends no files: choosing one would show patients the practice's own photos and files. */
const withoutUploads = (schema: { sections: Section[] }) => ({
  ...schema,
  sections: schema.sections
    .map((s) => ({ ...s, fields: (s.fields ?? []).filter((f) => f.type !== 'upload') }))
    .filter((s) => s.fields.length),
});

async function list(ctx: Context, req: Request) {
  const token = bearer(req);
  const device = await inAuth(ctx, (tx) => findDevice(tx, token));
  if (!device) throw ended();
  const { rows } = await asDevice(ctx, device, (tx) => tx.query<{ schema: { sections: Section[] } }>('select * from public.device_forms()'));
  return { name: device.name, forms: rows.map((r) => ({ ...r, schema: withoutUploads(r.schema) })) };
}

async function send(ctx: Context, req: Request, body: Record<string, unknown>) {
  const token = bearer(req);
  const device = await inAuth(ctx, async (tx) => {
    const found = await findDevice(tx, token);
    // Far more than a waiting room needs, and little enough that a stolen iPad cannot fill the practice's list.
    return found && !(await allowed(ctx, tx, [{ key: `forms-send:${found.id}`, max: 60, seconds: HOUR }])) ? refused('over_request_rate_limit') : found;
  });
  if (!device) throw ended();
  const { rows } = await asDevice(ctx, device, (tx) => tx.query<{ reference: string }>(
    `select public.send_device_form(($1::text)::uuid, ($2::text)::uuid, $3, $4, ($5::text)::date, ($6::text)::jsonb, $7) as reference`,
    [text(body.template_id, 40), text(body.attempt, 40), text(body.first_names, 100), text(body.surname, 100), text(body.birth_date, 10),
      JSON.stringify(body.answers ?? null), text(body.signed_name, 200)])).catch(explain);
  return { reference: rows[0]!.reference };
}

export async function formsMode(ctx: Context, req: Request, path: string): Promise<Response> {
  const body = await readJson(req);
  const actions: Record<string, () => Promise<unknown>> = {
    lock: () => lock(ctx, req, body),
    unlock: () => unlock(ctx, req, body),
    list: () => list(ctx, req),
    send: () => send(ctx, req, body),
  };
  const action = Object.hasOwn(actions, path) ? actions[path] : undefined;
  if (!action) throw new ApiError(404, 'not_found', 'Not found.');
  return json(200, await action());
}
