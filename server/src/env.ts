import type { BlobStore } from './blobs.ts';
import type { Db } from './db.ts';

/** Secrets and settings, set with `wrangler secret put` or in wrangler.jsonc (docs/SERVER.md). */
export interface Settings {
  /** 32 random bytes or more, in base64. Protects passwords, codes and authenticator secrets. Back it up. */
  AUTH_KEY: string;
  RESEND_API_KEY?: string;
  EMAIL_FROM?: string;
  /** Emails an hour for everyone together, so the app can never use up the allowance it shares with the website. */
  EMAILS_PER_HOUR?: string;
  PAYSTACK_SECRET_KEY?: string;
  PAYMENT_RETURN_URL?: string;
  WEBSITE_REFERRAL_SECRET?: string;
}

/** Everything one request works with. Tests and the local server bring their own database, files and email. */
export interface Context {
  settings: Settings;
  db: Db;
  blobs: BlobStore;
  fetch: typeof fetch;
  /** Work that goes on after the answer was sent. */
  later: (work: Promise<unknown>) => void;
  ip: string;
  userAgent: string;
}
