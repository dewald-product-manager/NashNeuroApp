import { become, type Tx } from './db.ts';
import type { Context } from './env.ts';
import { ApiError } from './http.ts';
import { hashToken } from './secrets.ts';

export interface Session {
  id: string;
  user_id: string;
  email: string;
  role: string;
  created_at: Date | string;
  second_step_at: Date | string | null;
  recovery: boolean;
  /** The person's authenticator app, if they finished setting one up. */
  factor_id: string | null;
}

// How long a device stays signed in: without being used, and at the most. Staff see every patient, so less.
const ALIVE = `
  s.seen_at > now() - case when p.role = 'patient' then interval '30 days' else interval '3 days' end
  and s.created_at > now() - case when p.role = 'patient' then interval '90 days' else interval '14 days' end`;

const signedOut = () => new ApiError(401, 'session_expired', 'You are signed out. Sign in again.');

export function bearer(req: Request): string {
  const token = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(req.headers.get('authorization') ?? '')?.[1];
  if (!token) throw signedOut();
  return token;
}

/** The session behind a token. Leaves the transaction in the sign-in role. */
export async function findSession(tx: Tx, token: string): Promise<Session> {
  await become(tx, 'auth_service');
  const { rows } = await tx.query<Session & { stale: boolean }>(
    `select s.id, s.user_id, u.email, p.role::text as role, s.created_at, s.second_step_at, coalesce(s.recovery_until > now(), false) as recovery,
            (select f.id from auth.factors f where f.user_id = s.user_id and f.verified) as factor_id,
            s.seen_at < now() - interval '5 minutes' as stale
     from auth.sessions s join auth.users u on u.id = s.user_id join public.profiles p on p.id = s.user_id
     where s.token_hash = $1 and ${ALIVE}`,
    [hashToken(token)],
  );
  const session = rows[0];
  if (!session) throw signedOut();
  if (session.stale) await tx.query('update auth.sessions set seen_at = now() where id = $1::uuid', [session.id]);
  return session;
}

const seconds = (at: Date | string) => Math.floor(new Date(at).getTime() / 1000);

/** How this person signed in, in the words the database's rules look for. */
export const methods = (s: Session) => [
  { method: 'password', timestamp: seconds(s.created_at) },
  ...(s.second_step_at ? [{ method: 'totp', timestamp: seconds(s.second_step_at) }] : []),
];

/** One transaction as the signed-in person: the rules in the database decide what they see and change. */
export async function asPerson<T>(ctx: Context, req: Request, work: (tx: Tx, session: Session) => Promise<T>): Promise<T> {
  const token = bearer(req);
  return ctx.db.transaction(async (tx) => {
    const session = await findSession(tx, token);
    await become(
      tx,
      'authenticated',
      {
        sub: session.user_id, role: 'authenticated', email: session.email, session_id: session.id,
        aal: session.second_step_at ? 'aal2' : 'aal1', amr: methods(session),
      },
      { 'x-forwarded-for': ctx.ip, 'user-agent': ctx.userAgent.slice(0, 300) },
    );
    return work(tx, session);
  });
}
