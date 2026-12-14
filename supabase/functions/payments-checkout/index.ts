// Starts an online payment for one payment request and returns the provider's
// checkout page. The app opens that page in the system browser; card details
// are typed on the provider's page and never pass through the app or this server.
//
// Runs on Supabase Edge Functions (Deno). Secrets, set with `supabase secrets set`:
//   PAYSTACK_SECRET_KEY   the practice's Paystack secret key (sk_test_... while testing)
//   PAYMENT_RETURN_URL    the https page Paystack sends the patient back to afterwards
// SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY are provided by the platform.

import { createClient } from 'npm:@supabase/supabase-js@2';

const PAYSTACK = 'https://api.paystack.co';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'Use POST' });

  const authorization = req.headers.get('Authorization') ?? '';
  if (!authorization.startsWith('Bearer ')) return json(401, { error: 'Sign in first' });

  let id: unknown;
  try {
    ({ payment_request_id: id } = await req.json());
  } catch {
    return json(400, { error: 'Bad request' });
  }
  if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id)) return json(400, { error: 'Bad request' });

  const url = Deno.env.get('SUPABASE_URL')!;
  // Read as the patient, so row-level security decides whether this request is theirs.
  const asPatient = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false },
  });
  const { data: user } = await asPatient.auth.getUser();
  if (!user.user?.email) return json(401, { error: 'Sign in first' });

  const { data: request } = await asPatient
    .from('payment_requests')
    .select('id, reference, amount_cents, currency, status, checkout_url, provider')
    .eq('id', id)
    .maybeSingle();
  if (!request) return json(404, { error: 'Payment request not found' });
  if (request.status === 'paid') return json(409, { error: 'This account is already paid' });
  if (request.status === 'cancelled') return json(409, { error: 'This payment request was cancelled' });
  if (request.status === 'pending' && request.provider === 'paystack' && request.checkout_url) {
    return json(200, { checkout_url: request.checkout_url });
  }

  // One provider reference per attempt; the practice's reference stays in front for reconciling.
  const attempt = `${request.reference}-${crypto.randomUUID().slice(0, 8)}`;
  const init = await fetch(`${PAYSTACK}/transaction/initialize`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${Deno.env.get('PAYSTACK_SECRET_KEY')}`,
      'Content-Type': 'application/json',
    },
    // Only what the provider needs: no description, nothing clinical.
    body: JSON.stringify({
      email: user.user.email,
      amount: request.amount_cents,
      currency: request.currency,
      reference: attempt,
      callback_url: Deno.env.get('PAYMENT_RETURN_URL'),
      metadata: { payment_request_id: request.id },
    }),
  });
  const result = await init.json().catch(() => null);
  if (!init.ok || !result?.status || !result.data?.authorization_url) {
    return json(502, { error: 'The payment service is not available. Please try again later.' });
  }

  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const { error } = await admin
    .from('payment_requests')
    .update({
      status: 'pending',
      provider: 'paystack',
      provider_reference: attempt,
      checkout_url: result.data.authorization_url,
    })
    .eq('id', request.id)
    .in('status', ['open', 'failed', 'pending']);
  if (error) return json(500, { error: 'Could not start the payment' });

  return json(200, { checkout_url: result.data.authorization_url });
});
