# Email: connecting Resend

The app sends two kinds of email, all through [Resend](https://resend.com), from `app@send.nashneurospine.co.za`:

| Email | When |
|---|---|
| An 8-digit code | Creating an account; "Forgot your password?" |
| A security notice | A password was changed; an authenticator app was added or removed |

Supabase writes and sends them; Resend only delivers. The app never talks to Resend and never holds its key.
Until this is connected, Supabase sends 2 emails an hour, and only to the project's own team.

## Connect it (once, about 10 minutes)

You need the test backend from [TESTING.md](TESTING.md) §0 and access to the practice's Resend account.

1. **Check the domain.** In Resend, **Domains** → `send.nashneurospine.co.za` must say *Verified* (the website already uses it). Leave open and click tracking off, as they are by default.
2. **Make a key for the app alone.** **API Keys → Create**: name `NashNeuroSpine app`, permission *Sending access*, domain `send.nashneurospine.co.za`. Copy it; Resend shows it once. Don't reuse the website's key: with two keys, either can be withdrawn without stopping the other.
3. **Give the key to the Supabase command line.**
   ```bash
   cp supabase/.env.example supabase/.env
   # put the key into supabase/.env (git ignores this file)
   npx supabase config validate --resolve-env     # says "valid" once the key is found
   ```
4. **Apply the settings.** They are in [supabase/config.jsonc](../supabase/config.jsonc), and the wording is in [supabase/templates/](../supabase/templates/).
   ```bash
   npx supabase login
   npx supabase link --project-ref YOUR-PROJECT-REF   # the ID in the project's web address
   npx supabase config diff                           # what would change; changes nothing
   npx supabase config push                           # shows the same list, then asks
   ```
   Only the settings written in the file are pushed. The rest of the project stays as it is.
5. **Test with your own email address.** In the app: **Create an account**. The code should arrive within a minute. Then sign out and try **Forgot your password?**.

Never put the key in `.env.local`, in an `EXPO_PUBLIC_` variable or in a message.

**Use addresses that exist.** Once Resend is connected, the `@example.com` test accounts get email too (setting up an authenticator app sends a notice), and it bounces. Bounces harm the delivery of the website's forms, which share the domain. Use your own mailbox with a label instead, such as `you+doctor@your-domain`.

## If no email arrives

| What you see | Likely cause |
|---|---|
| "The email could not be sent" | Wrong or missing key, or the domain is not *Verified*. See Supabase → **Logs → Auth** |
| "Too many codes were asked for" | One a minute per address, and 10 an hour for the whole project (`email_sent`) |
| The code screen, but no email | The spam folder; a typing mistake in the address; or the address already has an account (the app doesn't say so, on purpose) |
| Resend lists the email as *Bounced* | The address does not exist |

## Before real patients join

- [ ] **Remove the shared daily limit.** Resend's free plan stops at **100 emails a day** (3,000 a month) for the account, and the website's forms count towards it. A busy day in the app, or someone requesting codes on purpose, could stop the website's forms from being delivered. Resend Pro (US$20 a month) has no daily limit; a separate Resend account for the app also works. Then raise `email_sent` in `config.jsonc`.
- [ ] **Operator agreement with Resend** (POPIA s21), and Resend named in the privacy notice. It stores emails and logs **in the United States for 30 days**.
- [ ] **A robot check (CAPTCHA) on sign-up**, so nobody can script account requests.
- [ ] **Production server.** Self-hosted Supabase doesn't read `config.jsonc`. Set the same values in its `.env`: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_ADMIN_EMAIL`, `SMTP_SENDER_NAME`; templates as web addresses in `GOTRUE_MAILER_TEMPLATES_CONFIRMATION` and `GOTRUE_MAILER_TEMPLATES_RECOVERY`, and the notices as [Supabase describes](https://supabase.com/docs/guides/self-hosting/custom-email-templates). Match the code length, code lifetime and shortest password too. Use a third Resend key.

## Rules for every email

- **No health details**: no names of conditions, documents, appointments or doctors. An email only says that something needs attention in the app.
- **Codes, not links.** Mail scanners open links and use them up, and staff and patients should never learn to sign in from a link.
- **No code in the subject line**, where a locked phone would show it.

`npm run test:email` checks these rules, and that the app and `config.jsonc` agree on code and password lengths.
