# Referring doctors

When a doctor sends a referral on the website, the doctor joins a list in this app, and the referral waits under
**Doctors to update** until someone marks the feedback as given.

The website sends only what feedback needs: the doctor's name and contact details, the patient's name, the urgency and
the reference on the signed PDF. The clinical answers, the ID number, the PDF and the uploads go to the practice mailbox
only.

## Switch it on

**Not before this app runs in production.** Referrals name real patients, and until then the app is for made-up data
only (README, Status).

1. The server from [SERVER.md](SERVER.md) is online and up to date.
2. Make one secret of 32 or more random characters, for example with `openssl rand -hex 32`.
3. Give it to this app's server: `npx wrangler secret put WEBSITE_REFERRAL_SECRET -c server/wrangler.jsonc`.
4. On the website's Cloudflare Worker (`nashneurosurgery`, **Settings → Variables and Secrets**), add two entries with
   the type **Secret**:
   - `APP_REFERRALS_URL`: `https://app.nashneurospine.co.za/api/website-referral`
   - `APP_REFERRALS_SECRET`: the same secret
5. Update the website's privacy notice to say that referring doctors' details are kept for feedback.
6. Send one referral marked TEST. It appears under **Doctors to update**.

If the app cannot be reached, the practice still gets the referral by email, and the Worker's log says
`[practice-app] referral not passed on`. It is not sent again by itself: add that doctor by hand.
