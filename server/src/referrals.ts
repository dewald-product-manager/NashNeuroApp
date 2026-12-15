import { createHmac } from 'node:crypto';

import { become } from './db.ts';
import type { Context } from './env.ts';
import { readText, text } from './http.ts';
import { sameText } from './secrets.ts';

/**
 * Receives a referral sent on the practice's website and puts the referring doctor on the feedback list.
 *
 * The website signs every message (functions/_lib/practice-app.js in the NashNeuroSurgery repository):
 *   X-NNS-Timestamp   seconds since 1970, refused when more than five minutes out
 *   X-NNS-Signature   HMAC-SHA256, in hex, of "<timestamp>.<body>" with the shared secret
 * A reference that is already on the list is acknowledged and changes nothing.
 */
export async function websiteReferral(ctx: Context, req: Request): Promise<Response> {
  const answer = (status: number) => new Response(null, { status });
  const secret = ctx.settings.WEBSITE_REFERRAL_SECRET ?? '';
  if (secret.length < 32) return answer(503);

  const timestamp = req.headers.get('x-nns-timestamp') ?? '';
  if (!/^\d{9,11}$/.test(timestamp) || Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) return answer(401);
  const body = await readText(req, 10_000);
  const signature = (req.headers.get('x-nns-signature') ?? '').toLowerCase();
  if (!sameText(signature, createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex'))) return answer(401);

  let m: Record<string, unknown> | null;
  try {
    m = JSON.parse(body);
  } catch {
    return answer(400);
  }
  const short = (v: unknown, max: number) => text(typeof v === 'string' ? v.trim().slice(0, max) : v, max);
  const doctor = (m?.doctor ?? {}) as Record<string, unknown>;
  const reference = short(m?.reference, 30);
  const email = short(doctor.email, 254);
  const name = short(doctor.name, 120);
  const patient = short(m?.patientName, 120);
  const received = new Date(short(m?.receivedAt, 40));
  if (m?.type !== 'referral' || !/^NNS-[A-Z0-9]{4,20}$/.test(reference) || !email.includes('@') || !name || !patient
      || Number.isNaN(received.getTime())) return answer(422);

  await ctx.db.transaction(async (tx) => {
    await become(tx, 'service_role');
    await tx.query('select public.record_website_referral($1, ($2::text)::timestamptz, $3, $4, $5, $6, $7, $8, $9)', [
      reference, received.toISOString(), patient, short(m.urgency, 20), name, email,
      short(doctor.phone, 40), short(doctor.practiceNumber, 40), short(doctor.hpcsaNumber, 40)]);
  });
  return answer(204);
}
