import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { azureBlobs } from '../../server/src/blobs.ts';
import { TestServer } from './harness.ts';

let t: TestServer;
let anna: Awaited<ReturnType<TestServer['patient']>>;
let ben: Awaited<ReturnType<TestServer['patient']>>;
let staff: Awaited<ReturnType<TestServer['member']>>;
before(async () => {
  t = await TestServer.create();
  anna = await t.patient('anna@example.test');
  ben = await t.patient('ben@example.test');
  staff = await t.member('staff@example.test', 'staff');
});
after(() => t.close());

// ------------------------------------------------------------------- files

const PDF = Buffer.from('%PDF-1.7\nhello');
const send = (token: string, path: string, body: Buffer = PDF, type = 'application/pdf') =>
  t.raw(`files/${path}`, { method: 'POST', body: new Uint8Array(body), headers: { Authorization: `Bearer ${token}`, 'Content-Type': type } });
const fetchFile = (token: string, path: string) => t.raw(`files/${path}`, { headers: { Authorization: `Bearer ${token}` } });

test('a patient sends a file to their own folder only, and nobody else can open it', async () => {
  const path = `uploads/${anna.id}/scan-1.pdf`;
  assert.equal((await send(anna.token, path)).status, 200);
  assert.equal((await send(anna.token, path)).status, 409, 'a name is used once');
  assert.equal((await send(anna.token, `uploads/${ben.id}/scan.pdf`)).status, 403);
  assert.equal((await send(anna.token, `practice/${anna.patientId}/scan.pdf`)).status, 403);
  assert.equal((await fetchFile(ben.token, path)).status, 404);
  assert.equal((await t.raw(`files/${path}`)).status, 401);
  // Filed, the practice can open it.
  const filed = await t.data(anna.token, { action: 'insert', table: 'documents', select: null, values: {
    patient_id: anna.patientId, direction: 'from_patient', category: 'imaging', title: 'Scan', storage_path: path, mime_type: 'application/pdf', size_bytes: PDF.length } });
  assert.equal(filed.status, 200, JSON.stringify(filed.body));
  const opened = await fetchFile(staff.token, path);
  assert.equal(opened.status, 200);
  assert.deepEqual(Buffer.from(await opened.arrayBuffer()), PDF);
  assert.match(opened.headers.get('content-disposition')!, /^attachment/);
  assert.equal(opened.headers.get('cache-control'), 'no-store');
});

test('only PDFs and photos that are what they say, not too large, under a plain name', async () => {
  const at = (n: string) => `uploads/${anna.id}/${n}`;
  assert.equal((await send(anna.token, at('a.pdf'), Buffer.from('<script>alert(1)</script>'))).status, 415);
  assert.equal((await send(anna.token, at('a.html'), PDF, 'text/html')).status, 415);
  assert.equal((await send(anna.token, at('a.svg'), PDF, 'image/svg+xml')).status, 415);
  assert.equal((await send(anna.token, at('big.pdf'), Buffer.concat([PDF, Buffer.alloc(20 * 1024 * 1024)]))).status, 413);
  for (const name of [`uploads/${anna.id}/..%2f..%2fx.pdf`, `uploads/${anna.id}/a b.pdf`, 'a"b.pdf', `uploads/${anna.id}/x`]) {
    assert.equal((await send(anna.token, name)).status, 404, name);
  }
});

test('a file that could not be stored leaves nothing behind', async (c) => {
  c.mock.method(console, 'error', () => undefined);
  const path = `uploads/${anna.id}/lost.pdf`;
  const put = c.mock.method(t.blobs, 'put', async () => { throw new Error('down'); });
  assert.equal((await send(anna.token, path)).status, 500);
  put.mock.restore();
  assert.equal((await send(anna.token, path)).status, 200, 'sending it again works');
});

test('Azure gets a request signed the way its documentation says', async () => {
  const key = Buffer.alloc(64, 3).toString('base64');
  let seen: { url: string; init: RequestInit } | undefined;
  const store = azureBlobs('acc', 'patient-files', key, (async (url: string, init: RequestInit) => {
    seen = { url, init };
    return new Response(null, { status: 201 });
  }) as typeof fetch, () => new Date('2026-01-02T03:04:05Z'));
  await store.put('uploads/a/b.pdf', new Uint8Array(PDF), 'application/pdf');
  // Written out by hand from the documentation, not made by the code under test.
  const expected = 'PUT\n\n\n14\n\napplication/pdf\n\n\n\n\n\n\n'
    + 'x-ms-blob-type:BlockBlob\nx-ms-date:Fri, 02 Jan 2026 03:04:05 GMT\nx-ms-version:2025-11-05\n/acc/patient-files/uploads/a/b.pdf';
  const signature = createHmac('sha256', Buffer.from(key, 'base64')).update(expected).digest('base64');
  assert.equal(seen!.url, 'https://acc.blob.core.windows.net/patient-files/uploads/a/b.pdf');
  assert.equal((seen!.init.headers as Record<string, string>).Authorization, `SharedKey acc:${signature}`);
});

// ---------------------------------------------------------------- payments

const newRequest = async (patient = anna.patientId) => {
  const { body } = await t.data(staff.token, { action: 'insert', table: 'payment_requests', select: 'id, reference',
    values: { patient_id: patient, description: 'Consultation', amount_cents: 95000 } });
  return body.data[0] as { id: string; reference: string };
};
const statusOf = async (id: string) => (await t.sql('select status, provider_reference from public.payment_requests where id = $1', [id]))[0];
const started: Record<string, any>[] = [];
/** Paystack as a stand-in: starts payments, and says `verify` when asked about one. */
const paystack = (verify: Record<string, unknown> | null = null) => {
  t.outside = (url, init) => {
    if (url.endsWith('/transaction/initialize')) {
      started.push(JSON.parse(String(init!.body)));
      return Response.json({ status: true, data: { authorization_url: `https://checkout.paystack.test/${started.length}` } });
    }
    return verify ? Response.json({ status: true, data: verify }) : new Response('{}', { status: 500 });
  };
};
const tell = (event: object, key = 'paystack-key') => {
  const body = JSON.stringify(event);
  return t.raw('payments/paystack', { method: 'POST', body, headers: { 'x-paystack-signature': createHmac('sha512', key).update(body).digest('hex') } });
};

test('a patient pays their own account; the provider learns nothing clinical', async (c) => {
  c.mock.method(console, 'error', () => undefined);
  paystack();
  const mine = await newRequest();
  assert.equal((await t.ask('payments/checkout', { payment_request_id: mine.id }, ben.token)).status, 404);
  assert.equal((await t.ask('payments/checkout', { payment_request_id: 'x' }, anna.token)).status, 400);
  const first = await t.ask('payments/checkout', { payment_request_id: mine.id }, anna.token);
  assert.equal(first.status, 200, JSON.stringify(first.body));
  assert.deepEqual([started.at(-1)!.email, started.at(-1)!.amount, started.at(-1)!.currency], [anna.email, 95000, 'ZAR']);
  assert.ok(!JSON.stringify(started.at(-1)).includes('Consultation'));
  const again = await t.ask('payments/checkout', { payment_request_id: mine.id }, anna.token);
  assert.equal(again.body.checkout_url, first.body.checkout_url, 'one card page, so one payment');

  const { provider_reference: reference } = await statusOf(mine.id);
  const good = { status: 'success', amount: 95000, currency: 'ZAR', metadata: { payment_request_id: mine.id } };
  const event = { event: 'charge.success', data: { reference } };
  assert.equal((await tell(event, 'wrong-key')).status, 401);
  paystack(null);
  assert.equal((await tell(event)).status, 503, 'asks to be told again when the payment cannot be confirmed');
  paystack({ ...good, amount: 100 });
  await tell(event);
  assert.equal((await statusOf(mine.id)).status, 'pending', 'R1 does not pay R950');
  paystack(good);
  assert.equal((await tell(event)).status, 200);
  assert.equal((await statusOf(mine.id)).status, 'paid');
  await tell(event);
  const outcomes = await t.sql('select outcome from public.payment_events where payment_request_id = $1', [mine.id]);
  assert.deepEqual(outcomes.map((e) => e.outcome).sort(), ['applied', 'mismatch'], 'the same news twice is not a second payment');
  assert.equal((await t.ask('payments/checkout', { payment_request_id: mine.id }, anna.token)).status, 409);
});

test('a notification cannot be bent to another account', async () => {
  const one = await newRequest();
  const other = await newRequest(ben.patientId);
  paystack({ status: 'success', amount: 95000, currency: 'ZAR', metadata: { payment_request_id: other.id } });
  assert.equal((await tell({ event: 'charge.success', data: { reference: `${one.reference}-aaaa` } })).status, 200);
  assert.deepEqual([(await statusOf(one.id)).status, (await statusOf(other.id)).status], ['open', 'open']);
});

test('the website adds a referring doctor with a signed message only', async () => {
  const body = JSON.stringify({ type: 'referral', reference: 'NNS-ABCD1234', receivedAt: new Date().toISOString(), patientName: 'P Q',
    urgency: 'routine', doctor: { name: 'Dr R', email: 'r@example.test' } });
  const post = (timestamp: number, secret = 'x'.repeat(40), sent = body) => t.raw('website-referral', { method: 'POST', body: sent, headers: {
    'x-nns-timestamp': String(timestamp), 'x-nns-signature': createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex') } });
  const now = Math.floor(Date.now() / 1000);
  assert.equal((await post(now, 'y'.repeat(40))).status, 401);
  assert.equal((await post(now - 600)).status, 401);
  assert.equal((await post(now, undefined, body.replace('P Q', 'X Y'))).status, 401);
  assert.equal((await post(now)).status, 204);
  assert.equal((await post(now)).status, 204);
  assert.equal((await t.sql('select * from public.doctor_referrals')).length, 1);
});
