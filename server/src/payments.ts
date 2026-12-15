import { createHmac } from 'node:crypto';

import { become } from './db.ts';
import type { Context } from './env.ts';
import { ApiError, json, readJson, readText } from './http.ts';
import { sameText } from './secrets.ts';
import { asPerson } from './sessions.ts';

const PAYSTACK = 'https://api.paystack.co';
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

type Request_ = {
  id: string; reference: string; amount_cents: number; currency: string; status: string;
  provider: string | null; provider_reference: string | null; checkout_url: string | null;
};
const COLUMNS = 'id, reference, amount_cents, currency, status, provider, provider_reference, checkout_url';

/**
 * Starts an online payment for one payment request and returns the provider's page. Card details are typed
 * there and never pass through the app or this server.
 */
export async function checkout(ctx: Context, req: Request): Promise<Response> {
  const id = (await readJson(req, 2_000)).payment_request_id;
  if (typeof id !== 'string' || !UUID.test(id)) throw new ApiError(400, 'bad_request', 'Bad request');
  const key = ctx.settings.PAYSTACK_SECRET_KEY;

  // Read as the patient, so the rules in the database decide whether this request is theirs.
  const mine = () => asPerson(ctx, req, async (tx, session) => ({
    email: session.email,
    request: (await tx.query<Request_>(`select ${COLUMNS} from public.payment_requests where id = $1::uuid`, [id])).rows[0],
  }));
  const { email, request } = await mine();
  if (!request) throw new ApiError(404, 'not_found', 'Payment request not found');
  if (request.status === 'paid') throw new ApiError(409, 'closed', 'This account is already paid');
  if (request.status === 'cancelled') throw new ApiError(409, 'closed', 'This payment request was cancelled');
  if (request.status === 'pending' && request.provider === 'paystack' && request.checkout_url) {
    return json(200, { checkout_url: request.checkout_url });
  }

  // One provider reference per attempt; the practice's reference stays in front for reconciling.
  const attempt = `${request.reference}-${crypto.randomUUID().slice(0, 8)}`;
  const answer = key ? await ctx.fetch(`${PAYSTACK}/transaction/initialize`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    // Only what the provider needs: no description, nothing clinical.
    body: JSON.stringify({
      email, amount: request.amount_cents, currency: request.currency, reference: attempt,
      callback_url: ctx.settings.PAYMENT_RETURN_URL, metadata: { payment_request_id: request.id },
    }),
  }).catch(() => null) : null;
  const started = (await answer?.json().catch(() => null)) as { status?: boolean; data?: { authorization_url?: string } } | null;
  const url = started?.data?.authorization_url;
  if (!answer?.ok || !started?.status || !url?.startsWith('https://')) {
    throw new ApiError(502, 'payments_down', 'The payment service is not available. Please try again later.');
  }

  const claimed = await ctx.db.transaction(async (tx) => {
    await become(tx, 'service_role');
    return (await tx.query(
      `update public.payment_requests set status = 'pending', provider = 'paystack', provider_reference = $2, checkout_url = $3
       where id = $1::uuid and status in ('open', 'failed') returning id`, [request.id, attempt, url])).rows.length > 0;
  });
  if (claimed) return json(200, { checkout_url: url });
  // Someone else got there first: another device opened the card page (use that one, so only one payment can be
  // made), or the practice closed the request while Paystack was answering.
  const now = (await mine()).request;
  if (now?.status === 'pending' && now.checkout_url) return json(200, { checkout_url: now.checkout_url });
  throw new ApiError(409, 'closed', 'This payment request has just been closed. Nothing was charged.');
}

/**
 * Receives Paystack's payment notifications and marks payment requests paid. Nothing in one is trusted by itself:
 *   1. it must carry a valid HMAC-SHA512 signature made with our secret key;
 *   2. the payment is then fetched again from Paystack;
 *   3. its amount and currency must match the payment request exactly.
 * Every notification that passes the signature check is logged in payment_events.
 */
export async function paystackWebhook(ctx: Context, req: Request): Promise<Response> {
  const done = () => new Response(null, { status: 200 });
  const key = ctx.settings.PAYSTACK_SECRET_KEY;
  if (!key) return new Response(null, { status: 503 });
  const body = await readText(req, 100_000);
  const signature = (req.headers.get('x-paystack-signature') ?? '').toLowerCase();
  if (!sameText(signature, createHmac('sha512', key).update(body).digest('hex'))) return new Response(null, { status: 401 });

  let event: { event?: unknown; data?: { reference?: unknown } } | null;
  try {
    event = JSON.parse(body);
  } catch {
    return new Response(null, { status: 400 });
  }
  const reference = typeof event?.data?.reference === 'string' ? event.data.reference : null;
  const name = String(event?.event ?? 'unknown').slice(0, 60);

  let paid: Record<string, unknown> | null = null;
  if (name === 'charge.success' && reference) {
    // Ask Paystack rather than believing the notification.
    const check = await ctx.fetch(`${PAYSTACK}/transaction/verify/${encodeURIComponent(reference)}`, {
      headers: { Authorization: `Bearer ${key}` },
    }).catch(() => null);
    paid = ((await check?.json().catch(() => null)) as { data?: Record<string, unknown> } | null)?.data ?? null;
    if (!check?.ok || !paid) {
      // Paystack sends a notification again when it gets anything but a 200.
      console.error('[payments] Paystack could not confirm a payment', reference);
      return new Response(null, { status: 503 });
    }
  }

  // One transaction: a payment is marked as paid and logged, or neither and Paystack tells us again.
  await ctx.db.transaction(async (tx) => {
    await become(tx, 'service_role');
    const log = (outcome: string, request?: Request_) => tx.query(
      `insert into public.payment_events (provider, event, provider_reference, outcome, payment_request_id, amount_cents, currency)
       values ('paystack', $1, $2, $3, $4::uuid, ($5::text)::integer, $6)`,
      [name, reference, outcome, request?.id ?? null, request && Number.isInteger(paid?.amount) ? String(paid!.amount) : null,
        request && typeof paid?.currency === 'string' ? paid.currency : null]);
    if (!paid || !reference) return log('ignored');

    let request = (await tx.query<Request_>(
      `select ${COLUMNS} from public.payment_requests where provider_reference = $1 for update`, [reference])).rows[0];
    const told = (paid.metadata as { payment_request_id?: unknown } | null | undefined)?.payment_request_id;
    if (!request && typeof told === 'string' && UUID.test(told)) {
      // A payment made on an earlier card page for the same request.
      const found = (await tx.query<Request_>(`select ${COLUMNS} from public.payment_requests where id = $1::uuid for update`, [told])).rows[0];
      if (found && reference.startsWith(`${found.reference}-`)) request = found;
    }
    if (!request) return log('ignored');
    if (paid.status !== 'success' || paid.amount !== request.amount_cents || paid.currency !== request.currency) return log('mismatch', request);
    // The same payment told twice.
    if (request.status === 'paid' && request.provider === 'paystack' && request.provider_reference === reference) return null;
    const { rows } = await tx.query(
      `update public.payment_requests set status = 'paid', provider = 'paystack', provider_reference = $2, paid_at = coalesce(($3::text)::timestamptz, now())
       where id = $1::uuid and status in ('open', 'pending', 'failed') returning id`,
      [request.id, reference, typeof paid.paid_at === 'string' ? paid.paid_at : null]);
    // Already paid another way, or cancelled: real money to refund.
    return log(rows.length ? 'applied' : 'duplicate', request);
  });
  return done();
}
