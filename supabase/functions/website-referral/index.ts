// Receives a referral sent on the practice's website and puts the referring doctor on the feedback list.
//
// The website signs every message (functions/_lib/practice-app.js in the NashNeuroSurgery repository):
//   X-NNS-Timestamp   seconds since 1970, refused when more than five minutes out
//   X-NNS-Signature   HMAC-SHA256, in hex, of "<timestamp>.<body>" with the shared secret
// A reference that is already on the list is acknowledged and changes nothing.
//
// Deploy without Supabase's JWT check (the website has no account); the signature replaces it:
//   supabase functions deploy website-referral --no-verify-jwt
// Secrets: WEBSITE_REFERRAL_SECRET, the same 32+ characters as APP_REFERRALS_SECRET on the website.

import { createClient } from 'npm:@supabase/supabase-js@2';

const encoder = new TextEncoder();

async function hmacSha256Hex(key: string, text: string): Promise<string> {
  const cryptoKey = await crypto.subtle.importKey(
    'raw', encoder.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', cryptoKey, encoder.encode(text)));
  return Array.from(mac, (b) => b.toString(16).padStart(2, '0')).join('');
}

function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response(null, { status: 405 });
  const secret = Deno.env.get('WEBSITE_REFERRAL_SECRET') ?? '';
  if (secret.length < 32) return new Response(null, { status: 503 });

  const timestamp = req.headers.get('x-nns-timestamp') ?? '';
  if (!/^\d{9,11}$/.test(timestamp) || Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) {
    return new Response(null, { status: 401 });
  }
  const body = await req.text();
  if (body.length > 10_000) return new Response(null, { status: 413 });
  const signature = (req.headers.get('x-nns-signature') ?? '').toLowerCase();
  if (!sameText(signature, await hmacSha256Hex(secret, `${timestamp}.${body}`))) {
    return new Response(null, { status: 401 });
  }

  let m: Record<string, unknown>;
  try {
    m = JSON.parse(body);
  } catch {
    return new Response(null, { status: 400 });
  }
  const doctor = (m?.doctor ?? {}) as Record<string, unknown>;
  const reference = text(m?.reference, 30);
  const email = text(doctor.email, 254);
  const name = text(doctor.name, 120);
  const patient = text(m?.patientName, 120);
  const received = new Date(text(m?.receivedAt, 40));
  if (m?.type !== 'referral' || !/^NNS-[A-Z0-9]{4,20}$/.test(reference) || !email.includes('@') || !name || !patient
      || Number.isNaN(received.getTime())) {
    return new Response(null, { status: 422 });
  }

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });
  const { error } = await db.rpc('record_website_referral', {
    p_reference: reference, p_received_at: received.toISOString(), p_patient_name: patient, p_urgency: text(m.urgency, 20),
    p_doctor_name: name, p_doctor_email: email, p_doctor_phone: text(doctor.phone, 40),
    p_practice_number: text(doctor.practiceNumber, 40), p_hpcsa_number: text(doctor.hpcsaNumber, 40),
  });
  if (error) {
    console.error('[website-referral] not recorded:', error.code);       // the code only: never names
    return new Response(null, { status: 500 });
  }
  return new Response(null, { status: 204 });
});
