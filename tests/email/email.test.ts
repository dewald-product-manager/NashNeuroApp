// The app's emails go through Resend, which keeps them in the United States for 30 days.
// These tests keep them to codes and security notices, and keep the app and the server in step.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import * as app from '../../src/lib/accountRules.ts';
import { MIN_PASSWORD_LENGTH, RESEND_WAIT_SECONDS } from '../../server/src/auth.ts';
import { CODE_LENGTH, CODE_MINUTES, EMAILS, emailHtml, sendEmail, type EmailKind } from '../../server/src/emails.ts';

const kinds = Object.keys(EMAILS) as EmailKind[];
const CODE = '12345678';

test('the app and the server agree on codes and passwords', () => {
  assert.deepEqual(
    [app.CODE_LENGTH, app.CODE_MINUTES, app.RESEND_WAIT_SECONDS, app.MIN_PASSWORD_LENGTH],
    [CODE_LENGTH, CODE_MINUTES, RESEND_WAIT_SECONDS, MIN_PASSWORD_LENGTH]);
});

test('code emails carry a typed code, and the subject never shows it', () => {
  for (const kind of ['confirm', 'recovery'] as const) {
    assert.match(emailHtml(kind, CODE), new RegExp(CODE));
    assert.match(emailHtml(kind, CODE), new RegExp(`${CODE_MINUTES} minutes`));
    assert.doesNotMatch(EMAILS[kind].subject, /\d/);
  }
});

test('no email has links, remote content or health details', () => {
  for (const kind of kinds) {
    const html = emailHtml(kind, CODE);
    assert.doesNotMatch(html, /href|src=|https?:|undefined/i, kind);
    assert.doesNotMatch(`${EMAILS[kind].subject} ${html}`, /sick note|prescription|appointment|surg|diagnos|patient file/i, kind);
  }
});

test('emails go to Resend with a plain-text version, and nothing about the person is logged when one fails', async (t) => {
  const logged: unknown[] = [];
  t.mock.method(console, 'error', (...args: unknown[]) => logged.push(...args));
  let sent: { url: string; init: RequestInit } | undefined;
  const ctx = {
    settings: { RESEND_API_KEY: 'key', EMAIL_FROM: 'App <app@example.test>' },
    fetch: async (url: string, init: RequestInit) => {
      sent = { url, init };
      return new Response('{}', { status: 500 });
    },
  };
  await sendEmail(ctx as never, 'someone@example.test', 'confirm', CODE);
  const body = JSON.parse(String(sent!.init.body));
  assert.equal(sent!.url, 'https://api.resend.com/emails');
  assert.deepEqual(body.to, ['someone@example.test']);
  assert.match(body.text, /Confirm your email\n\nType this code/);
  assert.match(body.text, new RegExp(CODE));
  assert.doesNotMatch(body.text, /[<>]/);
  assert.equal(logged.length, 3);
  assert.doesNotMatch(logged.join(' '), /someone|12345678/);
});
