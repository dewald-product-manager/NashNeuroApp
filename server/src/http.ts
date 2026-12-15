/** An answer that is not a success. `code` is for the app, `message` for a person. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  /** More for the app, besides the code and the message. */
  readonly extra: Record<string, string>;
  constructor(status: number, code: string, message: string, extra: Record<string, string> = {}) {
    super(message);
    this.extra = extra;
    this.status = status;
    this.code = code;
  }
}

// Any origin may ask: who someone is comes from the bearer token, never from a cookie.
export const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Max-Age': '86400',
};

const SAFE = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Strict-Transport-Security': 'max-age=31536000' };

export const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, ...SAFE, 'Content-Type': 'application/json' } });

export const bytes = (body: BodyInit, headers: Record<string, string>) =>
  new Response(body, { status: 200, headers: { ...CORS, ...SAFE, 'Content-Security-Policy': "default-src 'none'; sandbox", ...headers } });

/** Reads a body, and stops as soon as it is larger than allowed, whatever its headers claim. */
export async function readBytes(req: Request, max: number): Promise<Uint8Array<ArrayBuffer>> {
  const tooLarge = () => new ApiError(413, 'too_large', 'That is too large to send.');
  if (Number(req.headers.get('content-length') ?? 0) > max) throw tooLarge();
  const parts: Uint8Array[] = [];
  let size = 0;
  const reader = req.body?.getReader();
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel();
      throw tooLarge();
    }
    parts.push(value);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const part of parts) {
    all.set(part, at);
    at += part.byteLength;
  }
  return all;
}

export const readText = async (req: Request, max: number) => new TextDecoder().decode(await readBytes(req, max));

export async function readJson(req: Request, max = 200_000): Promise<Record<string, unknown>> {
  const bad = new ApiError(400, 'bad_request', 'This request could not be read.');
  try {
    const body: unknown = JSON.parse(await readText(req, max));
    if (body && typeof body === 'object' && !Array.isArray(body)) return body as Record<string, unknown>;
  } catch (error) {
    if (error instanceof ApiError) throw error;
  }
  throw bad;
}

/** A text field of a request; anything else counts as empty, also text that Postgres cannot keep. */
export const text = (value: unknown, max: number) =>
  typeof value === 'string' && value.length <= max && !value.includes('\0') ? value : '';

/**
 * Who a limit counts against. One home or phone has a single IPv4 address, but more IPv6 addresses than anyone
 * can count, all with the same beginning: so those count as one. How much of it one customer gets differs. 56 bits
 * is a home. 48 is a business, but can also hold strangers, so use it only together with an email address, where
 * sharing a limit harms nobody else.
 */
export function network(ip: string, bits: 48 | 56 = 56): string {
  if (!ip.includes(':') || ip.includes('.')) return ip;
  const [head = '', tail] = ip.toLowerCase().split('::');
  const groups = (part: string) => part.split(':').filter(Boolean).map((g) => g.replace(/^0+(?=.)/, ''));
  const first = groups(head);
  const last = groups(tail ?? '');
  const all = tail === undefined ? first : [...first, ...Array<string>(Math.max(0, 8 - first.length - last.length)).fill('0'), ...last];
  if (bits === 48) return `${all.slice(0, 3).join(':')}::/48`;
  return `${[...all.slice(0, 3), (parseInt(all[3] ?? '0', 16) & 0xff00).toString(16)].join(':')}::/56`;
}
