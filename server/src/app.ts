import { auth } from './auth.ts';
import { data, rpc } from './data.ts';
import type { Context } from './env.ts';
import { files } from './files.ts';
import { formsMode } from './forms.ts';
import { ApiError, CORS, json } from './http.ts';
import { checkout, paystackWebhook } from './payments.ts';
import { websiteReferral } from './referrals.ts';

async function route(ctx: Context, req: Request, path: string): Promise<Response> {
  if (path.startsWith('auth/')) return auth(ctx, req, path.slice(5));
  if (path.startsWith('files/')) return files(ctx, req, path.slice(6));
  if (path === 'health' && req.method === 'GET') {
    await ctx.db.transaction((tx) => tx.query('select 1'));
    return json(200, { ok: true });
  }
  if (req.method !== 'POST') throw new ApiError(405, 'bad_request', 'Use POST.');
  if (path === 'data') return data(ctx, req);
  if (path.startsWith('forms-mode/')) return formsMode(ctx, req, path.slice(11));
  if (path.startsWith('rpc/')) return rpc(ctx, req, path.slice(4));
  if (path === 'payments/checkout') return checkout(ctx, req);
  if (path === 'payments/paystack') return paystackWebhook(ctx, req);
  if (path === 'website-referral') return websiteReferral(ctx, req);
  throw new ApiError(404, 'not_found', 'Not found.');
}

/** Answers one request. Everything the app uses is under /api/; the check page is served as plain files. */
export async function handle(ctx: Context, req: Request): Promise<Response> {
  const path = new URL(req.url).pathname.replace(/^\/api\//, '');
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  try {
    return await route(ctx, req, path);
  } catch (error) {
    if (error instanceof ApiError) return json(error.status, { error: { code: error.code, message: error.message, ...error.extra } });
    // Only the kind of failure: a database message can quote what was typed, and file paths hold account numbers.
    const { code, name } = error as { code?: string; name?: string };
    console.error('[server] failed', req.method, path.split('/')[0], code ?? name ?? 'unknown');
    return json(500, { error: { code: 'server_error', message: 'Something went wrong. Please try again.' } });
  }
}
