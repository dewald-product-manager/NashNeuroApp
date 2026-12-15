// Receives Paystack's payment notifications and marks payment requests paid.
//
// Nothing in the notification is trusted on its own:
//   1. the body must carry a valid HMAC-SHA512 signature made with our secret key;
//   2. the transaction is then fetched again from Paystack's verify API;
//   3. its amount and currency must match the payment request exactly.
// Every notification that passes the signature check is logged in payment_events.
//
// Deploy without Supabase's JWT check (Paystack cannot send one); the signature replaces it:
//   supabase functions deploy payments-webhook --no-verify-jwt
// Secrets: PAYSTACK_SECRET_KEY. SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY come from the platform.

import { createClient } from 'npm:@supabase/supabase-js@2';

const PAYSTACK = 'https://api.paystack.co';
const encoder = new TextEncoder();

async function hmacSha512Hex(key: string, body: string): Promise<string> {
  const cryptoKey = await crypto.subtle.importKey(
    'raw', encoder.encode(key), { name: 'HMAC', hash: 'SHA-512' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', cryptoKey, encoder.encode(body)));
  return Array.from(mac, (b) => b.toString(16).padStart(2, '0')).join('');
}

function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response(null, { status: 405 });

  const secret = Deno.env.get('PAYSTACK_SECRET_KEY')!;
  const body = await req.text();
  if (body.length > 100_000) return new Response(null, { status: 413 });
  const signature = (req.headers.get('x-paystack-signature') ?? '').toLowerCase();
  if (!signature || !sameText(signature, await hmacSha512Hex(secret, body))) {
    return new Response(null, { status: 401 });
  }

  let event: { event?: string; data?: { reference?: string } };
  try {
    event = JSON.parse(body);
  } catch {
    return new Response(null, { status: 400 });
  }

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });
  const reference = typeof event.data?.reference === 'string' ? event.data.reference : null;
  const log = async (outcome: string, extra: Record<string, unknown> = {}) => {
    const { error } = await db.from('payment_events').insert({
      provider: 'paystack', event: String(event.event ?? 'unknown').slice(0, 60),
      provider_reference: reference, outcome, ...extra,
    });
    if (error) console.error('payment event not logged', outcome, reference, error.message);
  };
  // Paystack sends a notification again when it gets anything but a 200.
  const tryAgain = (why: string) => {
    console.error(why, reference);
    return new Response(null, { status: 503 });
  };

  if (event.event !== 'charge.success' || !reference) {
    await log('ignored');
    return new Response(null, { status: 200 });
  }

  // Ask Paystack directly rather than believing the notification.
  const check = await fetch(`${PAYSTACK}/transaction/verify/${encodeURIComponent(reference)}`, {
    headers: { Authorization: `Bearer ${secret}` },
  }).catch(() => null);
  const tx = (await check?.json().catch(() => null))?.data;
  if (!check?.ok || !tx) return tryAgain('Paystack could not confirm the payment');

  const columns = 'id, reference, amount_cents, currency, status, provider, provider_reference';
  let { data: request, error: readError } = await db
    .from('payment_requests').select(columns).eq('provider_reference', reference).maybeSingle();
  if (readError) return tryAgain('could not read the payment request');
  if (!request) {
    // A payment made on an earlier card page for the same request.
    const id = tx.metadata?.payment_request_id;
    if (typeof id === 'string' && /^[0-9a-f-]{36}$/i.test(id)) {
      const found = await db.from('payment_requests').select(columns).eq('id', id).maybeSingle();
      if (found.error) return tryAgain('could not read the payment request');
      if (found.data && reference.startsWith(`${found.data.reference}-`)) request = found.data;
    }
  }
  if (!request) {
    await log('ignored');
    return new Response(null, { status: 200 });
  }

  const details = {
    payment_request_id: request.id,
    amount_cents: typeof tx.amount === 'number' ? tx.amount : null,
    currency: typeof tx.currency === 'string' ? tx.currency : null,
  };
  if (tx.status !== 'success' || tx.amount !== request.amount_cents || tx.currency !== request.currency) {
    await log('mismatch', details);
    return new Response(null, { status: 200 });
  }

  // The same payment told twice.
  if (request.status === 'paid' && request.provider === 'paystack' && request.provider_reference === reference) {
    return new Response(null, { status: 200 });
  }

  const { data: updated, error: updateError } = await db
    .from('payment_requests')
    .update({ status: 'paid', provider: 'paystack', provider_reference: reference, paid_at: tx.paid_at ?? new Date().toISOString() })
    .eq('id', request.id)
    .in('status', ['open', 'pending', 'failed'])
    .select('id');
  if (updateError) return tryAgain('could not mark the payment as paid');
  // Already paid another way, or cancelled: real money to refund.
  await log(updated?.length ? 'applied' : 'duplicate', details);
  return new Response(null, { status: 200 });
});
