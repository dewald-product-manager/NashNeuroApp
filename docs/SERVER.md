# The server: Cloudflare, Azure and Resend

| Part | Where | What it does |
|---|---|---|
| The server ([server/](../server/)) | Cloudflare Workers | Sign-in, data, files, payments, the public check page |
| The database | Azure, **Johannesburg** (South Africa North) | Every record, and the rules for who sees what |
| Files | Azure Blob Storage, Johannesburg | Scans, documents, signed PDFs |
| Email | Resend | Codes and security notices ([EMAIL.md](EMAIL.md)) |

The app talks only to the server, the server only to the database and the files. No one else can reach a patient's file: there are no public folders and no links that work without signing in.

**What leaves South Africa.** Records and files are *kept* in Johannesburg. Requests *pass through* Cloudflare, which decrypts them to run the server, usually at a South African location but not guaranteed. Emails stay in the United States for 30 days and hold no health details. Name Cloudflare, Microsoft and Resend as operators in the privacy notice, with an agreement with each (POPIA s21), and let the practice's adviser confirm the cross-border part (s72).

## What it costs

| Item | A month |
|---|---|
| Cloudflare Workers, paid plan. Required: the free plan stops a request too soon for safe password checks | US$5 |
| Azure database, smallest size (B1ms, US$0.0215 an hour) | about US$16 |
| Its 32 GB of storage (US$0.151 a GB) | about US$5 |
| Files (about US$0.02 a GB) | under US$1 to start |
| Resend | US$0, or US$20 without the daily limit |
| **Together** | **about US$27** |

Azure and Cloudflare list prices of December 2026, before VAT and network traffic. The smallest database takes 35 connections, and the server uses 20 of them at most; with a bigger one, raise that number in [db.ts](../server/scripts/db.ts). It has no standby copy: if it fails, Azure restarts it and the app is away for some minutes.

## Try it on this computer first (no accounts)

```bash
npm install
npm run server
```

It is the real server with the real database rules, with made-up people only. Emails are printed in that window instead of being sent. In a second window:

```bash
cp .env.example .env.local     # already points to http://localhost:8787
npm run web
```

Create an account in the app and type the code from the server's window. To make yourself staff, type into the server's window `role you@example.com admin` (or `doctor`, `staff`), then sign in again. To start over, stop the server and delete `server/.local`.

## Set it up for real

You need: the Cloudflare account that has `nashneurospine.co.za`, a new [Azure](https://azure.microsoft.com) account with a payment method, and the practice's Resend account. Choose names and passwords yourself and keep them in a password manager. **Never put a password or key in a chat, an email or this repository.**

### 1. Cloudflare: the paid plan

Dashboard → **Workers & Pages → Plans** → Workers Paid. Then, in this folder: `npx wrangler login`.

### 2. Azure: the database and the file storage

Open [shell.azure.com](https://shell.azure.com) (choose **Bash**). Pick two names that nobody else in the world uses, then paste this in parts:

```bash
DB=nns-db-CHOOSE            # small letters, digits, dashes
FILES=nnsfilesCHOOSE        # small letters and digits only, 24 at most
PASSWORD="Nns-$(openssl rand -hex 24)"; echo "$PASSWORD"     # into the password manager

az group create --name nashneurospine --location southafricanorth

az postgres flexible-server create --resource-group nashneurospine --name $DB \
  --location southafricanorth --tier Burstable --sku-name Standard_B1ms --storage-size 32 \
  --version 17 --backup-retention 35 --admin-user nnsadmin --admin-password "$PASSWORD" \
  --public-access 0.0.0.0-255.255.255.255

az storage account create --resource-group nashneurospine --name $FILES \
  --location southafricanorth --sku Standard_ZRS --kind StorageV2 \
  --min-tls-version TLS1_2 --allow-blob-public-access false
az storage container create --account-name $FILES --name patient-files --auth-mode key
az storage account blob-service-properties update --resource-group nashneurospine --account-name $FILES \
  --enable-delete-retention true --delete-retention-days 30 \
  --enable-container-delete-retention true --container-delete-retention-days 30
```

`--public-access` lets Cloudflare reach the database, because its servers have no fixed address for this. What keeps others out is a long random password and a connection that is always encrypted. Narrow it to [Cloudflare's published addresses](https://www.cloudflare.com/ips/) and your own when everything works.

In the Azure portal, switch on **multi-factor sign-in** for the account: whoever has it has every record.

### 3. Fill the database

1. Make a file `.env.server` in this folder with one line (git ignores it):
   ```
   DATABASE_ADMIN_URL=postgres://nnsadmin:PASSWORD@NAME.postgres.database.azure.com:5432/nashneurospine
   ```
2. `npm run db -- migrate` makes the database and its tables. Run it again after every update of this repository: it adds only what is new.

### 4. Let the server reach it

1. Cloudflare must recognise the real database. Download the [DigiCert Global Root G2 certificate (PEM)](https://cacerts.digicert.com/DigiCertGlobalRootG2.crt.pem), then:
   ```bash
   npx wrangler cert upload certificate-authority --ca-cert DigiCertGlobalRootG2.crt.pem --name azure-postgres
   npx cf hyperdrive mtls bind --mtls-certificate-id CERTIFICATE_ID --enabled
   ```
2. `npm run db -- connect CERTIFICATE_ID` gives the server its own login and prints an **id**.
3. In [server/wrangler.jsonc](../server/wrangler.jsonc), fill in that id under `hyperdrive` and the storage account's name under `FILES_ACCOUNT`. Both are safe to commit. Change the address under `routes` if `app.nashneurospine.co.za` is not the one you want.

### 5. Put the server online

```bash
npm run server:deploy
```

Then give it its secrets. Each command asks for the value:

| Command | Value |
|---|---|
| `npx wrangler secret put AUTH_KEY -c server/wrangler.jsonc` | A new one: `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"` |
| `npx wrangler secret put FILES_KEY -c server/wrangler.jsonc` | In the Azure shell: `az storage account keys list --account-name $FILES --query "[0].value" -o tsv` |
| `npx wrangler secret put RESEND_API_KEY -c server/wrangler.jsonc` | [EMAIL.md](EMAIL.md), step 2 |

> **Keep `AUTH_KEY` in the password manager.** Without it nobody's password or authenticator app works any more, even with a full copy of the database.

In Cloudflare's dashboard, choose the domain → **SSL/TLS → Edge Certificates** → **Always Use HTTPS** on. It applies to the website too. Then `http://app.nashneurospine.co.za/check/` must jump to `https`.

Check the server: `https://app.nashneurospine.co.za/api/health` answers `{"ok":true}`, and `https://app.nashneurospine.co.za/check/` shows the check page.

### 6. The first people

1. Point the app at it: in `.env.local`, `EXPO_PUBLIC_API_URL=https://app.nashneurospine.co.za`, then `npm run web`.
2. Create an account with your own address, then: `npm run db -- role you@your-domain admin`.
3. Sign in again, set up the authenticator app, and fill in **Practice settings**. Others create an account in the app first; an admin gives them their role there.

Then build the app for the tablet: [TABLET.md](TABLET.md).

### 7. Payments (optional)

`npx wrangler secret put PAYSTACK_SECRET_KEY -c server/wrangler.jsonc`, with Paystack's *test* key first. In Paystack's dashboard, the webhook address is `https://app.nashneurospine.co.za/api/payments/paystack`.

## Looking after it

| When | Do |
|---|---|
| This repository changed | `npm test`, then `npm run db -- migrate`, then `npm run server:deploy` |
| Someone lost the phone with their authenticator app | Make sure it is really them, then `npm run db -- remove-authenticator THEIR-EMAIL` |
| A tablet is lost | Everyone who used it chooses a new password ("Forgot your password?"): that signs every other device out |
| The database password may be known to someone | Change the admin password in Azure and in `.env.server` (letters, digits and dashes only), then `npm run db -- connect CERTIFICATE_ID` |
| Something is wrong | Cloudflare → the Worker → **Logs**. They never hold names, addresses, codes or file names |
| A record must be brought back | Azure → the database → **Restore**: a copy as it was at any minute in the last 35 days. The copy is a **new server with a new name**: allow public access on it as in step 2, put its name in `.env.server`, then `npm run db -- connect CERTIFICATE_ID`. Deleted files can be brought back for 30 days |

## Before real patients

These are the server's items. The whole list is the gate in [IPAD-PLAN.md](IPAD-PLAN.md).

- [ ] Throw the test data away: delete the database in Azure, then steps 3 and 4 again.
- [ ] Try a restore once, to a copy, and write down how long it took.
- [ ] Agreements with Cloudflare, Microsoft and Resend, and all three in the privacy notice.
- [ ] Azure: an alert for failed sign-ins and for high use, and a lock against deleting the resource group.
- [ ] An independent penetration test.
- [ ] The open items in [EMAIL.md](EMAIL.md).

## How it protects the data

- The server's login can read nothing by itself. For each request it takes on the role of the person who asks, and **the rules in the database** decide. A mistake in the server's code cannot show one patient another's file unless those rules are wrong too. `npm test` checks both.
- Passwords are stored as scrypt hashes mixed with `AUTH_KEY`; authenticator secrets are encrypted with it. A stolen copy of the database is not enough to sign in.
- A signed-in device holds a random token; the server keeps only its hash. Patients are signed out after 30 days without use, or 90 in total; staff after 3 and 14.
- An iPad in **forms mode** has no session at all. Its token runs as a role of its own (`forms_device`) that has no right to any table: it can read the questions of the chosen forms and send one in, and can never read an answer back. Unlocking needs everything a full staff sign-in needs.
- The emailed code works only on the device that asked for it, five tries, once, for 15 minutes.
- Tries are limited per person and per network, counted in the database. Unlocking an iPad from forms mode is counted per iPad, so a phone on the practice's Wi-Fi cannot keep it locked.
- The app can name only the tables, columns and functions in a list made from the database itself ([schema.gen.ts](../server/src/schema.gen.ts), `npm run db:schema`), and every value is a parameter.

The commands for Azure and Cloudflare come from their documentation of December 2026. They have not been run against real accounts yet.
