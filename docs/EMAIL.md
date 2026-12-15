# Email: connecting Resend

The app sends two kinds of email, all through [Resend](https://resend.com), from `app@send.nashneurospine.co.za`:

| Email | When |
|---|---|
| An 8-digit code | Creating an account; "Forgot your password?" |
| A notice | A password was changed; an authenticator app was added; someone tried to create an account that exists already |

The practice's server writes them ([server/src/emails.ts](../server/src/emails.ts)) and Resend delivers them. The app itself never talks to Resend and never holds its key.

## Connect it (once, about 5 minutes)

You need the server from [SERVER.md](SERVER.md) and access to the practice's Resend account.

1. **Check the domain.** In Resend, **Domains** → `send.nashneurospine.co.za` must say *Verified* (the website already uses it). Leave open and click tracking off, as they are by default.
2. **Make a key for the app alone.** **API Keys → Create**: name `NashNeuroSpine app`, permission *Sending access*, domain `send.nashneurospine.co.za`. Copy it; Resend shows it once. Don't reuse the website's key: with two keys, either can be withdrawn without stopping the other.
3. **Give it to the server:** `npx wrangler secret put RESEND_API_KEY -c server/wrangler.jsonc`, and paste it when asked.
4. **Test with your own address.** In the app: **Create an account**. The code should arrive within a minute. Then sign out and try **Forgot your password?**.

Never put the key in `.env.local`, in an `EXPO_PUBLIC_` variable or in a message.

**Use addresses that exist.** Email to `@example.com` bounces, and bounces harm the delivery of the website's forms, which share the domain. For test accounts use your own mailbox with a label, such as `you+doctor@your-domain`. On this computer (`npm run server`) nothing is sent, so there any address will do.

## If no email arrives

| What you see | Likely cause |
|---|---|
| "The email could not be sent" | The key or the sender is not set on the server |
| "Too many codes were asked for" | One a minute and 6 an hour to an address, 12 an hour from one place |
| The code screen, but no email | The spam folder; a typing mistake; for "Forgot your password?", an address without an account (the app doesn't say so, on purpose); or the server's log says `[email] not sent` or `hourly limit` |
| Resend lists the email as *Bounced* | The address does not exist |

## Before real patients join

- [ ] **Remove the shared daily limit.** Resend's free plan stops at **100 emails a day** (3,000 a month) for the account, and the website's forms count towards it. The server sends at most 30 codes an hour for new accounts, 30 for patients' new passwords and 30 for the practice's own people, so a short burst cannot use it up, but a busy day can. Resend Pro (US$20 a month) has no daily limit; a separate Resend account for the app also works. Then raise `EMAILS_PER_HOUR` in [server/wrangler.jsonc](../server/wrangler.jsonc).
- [ ] **Operator agreement with Resend** (POPIA s21), and Resend named in the privacy notice. It stores emails and logs **in the United States for 30 days**.
- [ ] **A robot check (Cloudflare Turnstile) on sign-up**, so nobody can script account requests.

## Rules for every email

- **No health details**: no names of conditions, documents, appointments or doctors. An email only says that something needs attention in the app.
- **Codes, not links.** Mail scanners open links and use them up, and staff and patients should never learn to sign in from a link.
- **No code in the subject line**, where a locked phone would show it.

`npm run test:email` checks these rules, and that the app and the server agree on code and password lengths.
