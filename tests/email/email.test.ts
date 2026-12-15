// The app's emails go through Resend, which keeps them in the United States for 30 days.
// These tests keep them to codes and security notices, and keep app and server settings in step.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { basename, join } from 'node:path';

import { CODE_LENGTH, CODE_MINUTES, MIN_PASSWORD_LENGTH, RESEND_WAIT_SECONDS } from '../../src/lib/accountRules.ts';

type Template = { enabled?: boolean; subject: string; content_path: string };
type Config = {
  auth: {
    minimum_password_length: number;
    email: {
      enable_confirmations: boolean;
      max_frequency: string;
      otp_length: number;
      otp_expiry: number;
      smtp: { enabled: boolean; host: string; pass: string };
      template: Record<string, Template>;
      notification: Record<string, Template>;
    };
  };
};

const root = join(import.meta.dirname, '..', '..');
const config = JSON.parse(
  readFileSync(join(root, 'supabase', 'config.jsonc'), 'utf8').replace(/^\s*\/\/.*$/gm, ''),
) as Config;
const { email } = config.auth;
const read = (t: Template) => readFileSync(join(root, t.content_path), 'utf8');

test('the app and the server agree on codes and passwords', () => {
  assert.equal(email.otp_length, CODE_LENGTH);
  assert.equal(email.otp_expiry, CODE_MINUTES * 60);
  assert.equal(email.max_frequency, `${RESEND_WAIT_SECONDS / 60}m`);
  assert.equal(config.auth.minimum_password_length, MIN_PASSWORD_LENGTH);
  assert.equal(email.enable_confirmations, true, 'an unconfirmed address must not get an account');
});

test('emails go through Resend, and its key stays out of the repository', () => {
  assert.equal(email.smtp.enabled, true);
  assert.equal(email.smtp.host, 'smtp.resend.com');
  assert.equal(email.smtp.pass, 'env(RESEND_API_KEY)');
});

test('code emails carry a typed code and no link', () => {
  for (const t of Object.values(email.template)) {
    const html = read(t);
    assert.match(html, /\{\{ \.Token \}\}/, t.content_path);
    assert.match(html, new RegExp(`${CODE_MINUTES} minutes`), t.content_path);
    assert.doesNotMatch(t.subject, /Token/, 'the code must not show in a phone\'s notification');
  }
});

test('every template is used, and none has links, remote content or health details', () => {
  const used = [...Object.values(email.template), ...Object.values(email.notification)];
  assert.deepEqual(used.map((t) => basename(t.content_path)).sort(), readdirSync(join(root, 'supabase', 'templates')).sort());
  for (const t of used) {
    const html = read(t);
    assert.doesNotMatch(html, /href|src=|https?:|ConfirmationURL|TokenHash|\.Data/i, t.content_path);
    assert.doesNotMatch(`${t.subject} ${html}`, /sick note|prescription|appointment|surg|diagnos|patient file/i, t.content_path);
  }
});
