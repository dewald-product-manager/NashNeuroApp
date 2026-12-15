import { handle } from './app.ts';
import { tidy } from './auth.ts';
import { azureBlobs } from './blobs.ts';
import { postgres } from './db.ts';
import type { Context, Settings } from './env.ts';
import { json, network } from './http.ts';

// What Cloudflare runs. Settings and secrets: docs/SERVER.md.

interface Env extends Settings {
  HYPERDRIVE: { connectionString: string };
  PER_ADDRESS: { limit: (options: { key: string }) => Promise<{ success: boolean }> };
  FILES_ACCOUNT: string;
  FILES_CONTAINER: string;
  FILES_KEY: string;
}
type Execution = { waitUntil: (work: Promise<unknown>) => void };

function open(env: Env, execution: Execution, ip: string, userAgent: string) {
  const db = postgres(env.HYPERDRIVE.connectionString);
  const ctx: Context = {
    settings: env,
    db,
    blobs: azureBlobs(env.FILES_ACCOUNT, env.FILES_CONTAINER, env.FILES_KEY, (input, init) => fetch(input, init)),
    fetch: (input, init) => fetch(input, init),
    later: (work) => execution.waitUntil(work),
    ip,
    userAgent,
  };
  return { ctx, close: () => execution.waitUntil(db.close()) };
}

export default {
  async fetch(req: Request, env: Env, execution: Execution): Promise<Response> {
    const ip = req.headers.get('cf-connecting-ip') ?? 'unknown';
    if (req.method !== 'OPTIONS' && !(await env.PER_ADDRESS.limit({ key: network(ip) })).success) {
      return json(429, { error: { code: 'over_request_rate_limit', message: 'Too many tries. Wait a while, then try again.' } });
    }
    const { ctx, close } = open(env, execution, ip, req.headers.get('user-agent') ?? '');
    try {
      return await handle(ctx, req);
    } finally {
      close();
    }
  },

  async scheduled(_: unknown, env: Env, execution: Execution): Promise<void> {
    const { ctx, close } = open(env, execution, 'server', 'schedule');
    try {
      await tidy(ctx);
    } finally {
      close();
    }
  },
};
