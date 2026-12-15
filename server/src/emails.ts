import type { Context } from './env.ts';

// Resend keeps every email for 30 days in the United States. So an email says that something happened, never
// anything about health; it carries a code to type, never a link; and the subject never shows the code, because
// a locked phone would (docs/EMAIL.md).

const P = 'margin:0 0 16px;font-size:16px;line-height:24px;';
const NOT_YOU =
  `<p style="${P}">If this was you, there is nothing to do.</p>` +
  `<p style="${P}"><strong>If it was not you,</strong> open the app, choose “Forgot your password?” to set a new password, and then phone the practice.</p>`;
const codeParts = (minutes: number, ignore: string) => (code: string) =>
  `<p style="margin:0 0 16px;padding:16px;background:#F8FAFC;border-radius:8px;text-align:center;font-family:Consolas,Menlo,monospace;font-size:30px;font-weight:bold;letter-spacing:4px;color:#34379C;">${code}</p>` +
  `<p style="${P}">The code works once, for ${minutes} minutes.</p>` +
  `<p style="${P}"><strong>Never give this code to anyone.</strong> The practice will never ask you for it.</p>` +
  `<p style="${P}">${ignore}</p>`;

export const CODE_LENGTH = 8;
export const CODE_MINUTES = 15;

type Email = { subject: string; title: string; intro: string; rest: (code: string) => string };

export const EMAILS = {
  confirm: {
    subject: 'Your NashNeuroSpine code', title: 'Confirm your email',
    intro: 'Type this code into the app to finish creating your account:',
    rest: codeParts(CODE_MINUTES, 'If you did not ask for an account, ignore this email. Nothing is created without the code.'),
  },
  recovery: {
    subject: 'Your code to choose a new password', title: 'Choose a new password',
    intro: 'Type this code into the app to choose a new password:',
    rest: codeParts(CODE_MINUTES, 'If you did not ask for this, ignore this email. Your password stays the same.'),
  },
  alreadyThere: {
    subject: 'You already have an account', title: 'You already have an account',
    intro: 'Someone just tried to create a NashNeuroSpine app account with this email address, but there is one already.',
    rest: () =>
      `<p style="${P}">If this was you, open the app and sign in. If you no longer know your password, choose “Forgot your password?”.</p>` +
      `<p style="${P}">If it was not you, there is nothing to do. Your account has not changed.</p>`,
  },
  passwordChanged: {
    subject: 'Your password was changed', title: 'Your password was changed',
    intro: 'The password for your NashNeuroSpine app account was just changed.', rest: () => NOT_YOU,
  },
  authenticatorAdded: {
    subject: 'An authenticator app was added to your account', title: 'An authenticator app was added',
    intro: 'An authenticator app was just added to your NashNeuroSpine app account. It is now asked for when you sign in.', rest: () => NOT_YOU,
  },
} satisfies Record<string, Email>;

export type EmailKind = keyof typeof EMAILS;

export function emailHtml(kind: EmailKind, code = ''): string {
  const e: Email = EMAILS[kind];
  return `<!doctype html>
<html lang="en-ZA">
  <head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${e.title}</title></head>
  <body style="margin:0;padding:24px 16px;background:#F8FAFC;font-family:Arial,Helvetica,sans-serif;color:#1E1747;">
    <div style="max-width:480px;margin:0 auto;padding:24px;background:#FFFFFF;border:1px solid #D7DFE8;border-radius:12px;">
      <p style="margin:0 0 16px;font-size:18px;font-weight:bold;color:#34379C;">NashNeuroSpine</p>
      <h1 style="margin:0 0 16px;font-size:22px;line-height:28px;">${e.title}</h1>
      <p style="${P}">${e.intro}</p>
      ${e.rest(code)}
    </div>
    <p style="max-width:480px;margin:16px auto 0;font-size:13px;line-height:20px;color:#4F5867;">
      This address only sends email, so replies are not read. For medical emergencies call 10177 or 112.
    </p>
  </body>
</html>`;
}

const plain = (html: string) =>
  html.replace(/<head>[\s\S]*<\/head>/, '').replace(/<\/(p|h1)>/g, '\n\n').replace(/<[^>]+>/g, '').replace(/[ \t]+/g, ' ').replace(/\n\s*\n\s*/g, '\n\n').trim();

export const emailReady = (ctx: Context) => Boolean(ctx.settings.RESEND_API_KEY && ctx.settings.EMAIL_FROM);

export async function sendEmail(ctx: Context, to: string, kind: EmailKind, code?: string): Promise<void> {
  const html = emailHtml(kind, code);
  const answer = await ctx.fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${ctx.settings.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: ctx.settings.EMAIL_FROM, to: [to], subject: EMAILS[kind].subject, html, text: plain(html) }),
  }).catch(() => null);
  // Never the address or the code: logs are read by more people than the database.
  if (!answer?.ok) console.error('[email] not sent', kind, answer?.status ?? 'no connection');
}
