import { Buffer } from 'node:buffer';
import { createCipheriv, createDecipheriv, createHash, createHmac, hkdfSync, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

// One key is kept as a secret, and each use gets its own key made from it, so a value made for one use is
// worthless for another.
const derive = (authKey: string, use: string) => {
  const key = Buffer.from(authKey, 'base64');
  if (key.length < 32) throw new Error('AUTH_KEY must be at least 32 random bytes in base64');
  return Buffer.from(hkdfSync('sha256', key, '', `nns:${use}`, 32));
};

export const newToken = () => randomBytes(32).toString('base64url');

/** Tokens are 256 random bits, so a plain hash is enough to keep a copy of the database from being a way in. */
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

/** For short or guessable values (codes, addresses): useless to anyone who has the database but not the key. */
export const keyedHash = (authKey: string, use: string, value: string) =>
  createHmac('sha256', derive(authKey, use)).update(value).digest('hex');

export const sameText = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

/** Every code is equally likely: numbers past the last full block of 100 million are drawn again. */
export function newCode(digits: number): string {
  const range = 10 ** digits;
  const limit = Math.floor(2 ** 32 / range) * range;
  for (;;) {
    const n = randomBytes(4).readUInt32BE();
    if (n < limit) return String(n % range).padStart(digits, '0');
  }
}

// ---------------------------------------------------------------- passwords

// OWASP's scrypt setting for little memory: many requests share one 128 MB Worker.
const SCRYPT = { N: 2 ** 14, r: 8, p: 5, maxmem: 64 * 1024 * 1024 };

const stretch = (authKey: string, password: string, salt: Buffer) =>
  new Promise<Buffer>((resolve, reject) => {
    // The key is mixed in first, so a stolen database alone cannot be used to guess passwords.
    const peppered = createHmac('sha256', derive(authKey, 'password')).update(password.normalize('NFKC')).digest();
    scrypt(peppered, salt, 32, SCRYPT, (error, key) => (error ? reject(error) : resolve(key)));
  });

export async function hashPassword(authKey: string, password: string): Promise<string> {
  const salt = randomBytes(16);
  return `scrypt1$${salt.toString('base64')}$${(await stretch(authKey, password, salt)).toString('base64')}`;
}

/** Takes as long when there is no such account (stored is null), so the time says nothing. */
export async function passwordMatches(authKey: string, password: string, stored: string | null): Promise<boolean> {
  const [kind, salt, hash] = (stored ?? '').split('$');
  const known = kind === 'scrypt1' && Boolean(salt && hash);
  const made = await stretch(authKey, password, known ? Buffer.from(salt!, 'base64') : Buffer.alloc(16));
  const expected = known ? Buffer.from(hash!, 'base64') : randomBytes(32);
  return expected.length === made.length && timingSafeEqual(expected, made) && known;
}

// ------------------------------------------------------- authenticator apps

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function base32(data: Uint8Array): string {
  let out = '';
  let value = 0;
  let bits = 0;
  for (const byte of data) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += BASE32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
    value &= (1 << bits) - 1;
  }
  return bits ? out + BASE32[(value << (5 - bits)) & 31] : out;
}

export const newTotpSecret = () => randomBytes(20);

export function totp(secret: Uint8Array, step: number): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const mac = createHmac('sha1', secret).update(counter).digest();
  const at = mac[19]! & 15;
  return String((mac.readUInt32BE(at) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

/** The 30-second step this code belongs to, one step early or late allowed; null when it is wrong. */
export function totpStep(secret: Uint8Array, code: string, now = Date.now()): number | null {
  const step = Math.floor(now / 30_000);
  return [step, step - 1, step + 1].find((s) => sameText(totp(secret, s), code)) ?? null;
}

/** Bound to its owner: a secret copied to another person's row cannot be opened. */
export function seal(authKey: string, owner: string, data: Uint8Array): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', derive(authKey, 'totp'), iv);
  cipher.setAAD(Buffer.from(owner));
  const body = Buffer.concat([cipher.update(data), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64');
}

export function unseal(authKey: string, owner: string, sealed: string): Buffer {
  const all = Buffer.from(sealed, 'base64');
  const decipher = createDecipheriv('aes-256-gcm', derive(authKey, 'totp'), all.subarray(0, 12));
  decipher.setAAD(Buffer.from(owner));
  decipher.setAuthTag(all.subarray(12, 28));
  return Buffer.concat([decipher.update(all.subarray(28)), decipher.final()]);
}
