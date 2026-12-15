# Signing sick notes and prescriptions

A picture of a signature, or a name typed in an email, proves nothing: anyone can copy it. What makes a signature credible is proof of **who** signed, **when**, and that **nothing changed since**. This page says what the law asks for, what the app does, and how to switch on the strongest form.

> Not legal advice. Have the practice's indemnity insurer or attorney confirm it before relying on electronic signing.

## What the law asks for

| Document | Signature that is safe to use |
|---|---|
| Prescription, Schedule 0–4 | By hand, or an **advanced electronic signature** (AES): [Regulation 33](https://www.gov.za/sites/default/files/gcis_document/201708/41064gon859.pdf), and section 13 of the Electronic Communications and Transactions Act (ECTA) |
| Prescription, Schedule 5–8 | **By hand only**: [HPCSA Ethical Rule 17(2)](https://www.hpcsa.co.za/api/website/img/1737019321843_ETHICAL_RULES_OF_CONDUCT_FOR_REGISTERED_HEALTH_PRACTITIONERS.pdf) |
| Sick note | By hand, or an AES. Whether an ordinary electronic signature is enough is arguable, because the law requires a signature without naming the type |

An AES is a signature made with a certificate from a provider [accredited by SAAA](https://saaa.gov.za/accreditated-authentication-product-service-providers/), after checking the doctor's identity. The app cannot make one itself: no app can.

## What the app does for every document

- Only the doctor named on it can issue it, with a **new code from their authenticator app**, checked by the database. An unattended tablet cannot sign.
- It is issued exactly as it was on the doctor's screen, or not at all if a colleague changed it meanwhile.
- The content is **frozen** with a fingerprint (SHA-256). It can be cancelled with a reason, never edited.
- Each signature, added signed PDF and cancellation is written to a **signing record nobody can change**: who, HPCSA number, when, how, from which address and device.
- Each PDF carries a **reference, a fingerprint and a QR code**. An employer or pharmacist scans it and sees the doctor, dates and status. Never the diagnosis or medicines.

The QR code shows a document is genuine. It does not replace the signature.

## The three ways to sign

1. **By hand (the default).** Issue, *Print for signing*, sign in ink, give the patient the original. A signed sick note can be scanned and sent in the app.
2. **With an accredited provider (recommended next step).** Issue, open the PDF, sign it in the provider's app or website, add the signed PDF in the app. The patient gets that PDF. The app refuses a PDF with no digital signature in it, and refuses Schedule 5–8. It cannot check whose certificate it is: the pharmacist's PDF reader does.
3. **In the app, sick notes only.** An ordinary electronic signature. An admin can switch it on after taking advice.

## Switch on the accredited signature

1. Ask for quotes. No provider publishes prices. Ask each: *Is your AES accredited by SAAA today? What does it cost per doctor and per document? How is the doctor's identity checked? Can it sign a PDF from a phone? Do you have an API we can connect later?*
   - [LAWtrust (Altron Security)](https://security.altron.com/solutions/cryptography/advanced-electronic-signatures/)
   - TrustFactory, which also works [inside Zoho Sign](https://www.zoho.com/sign/zoho-sign-integration-with-trustfactory.html)
   - Impression Signatures
2. The doctor proves their identity to the provider and gets a certificate in their own name. Nobody else may use it.
3. In the app, as an admin: **Practice settings → Signing** → choose the provider.
4. Sign a made-up prescription, open the PDF in Adobe Acrobat Reader and look for a valid signature in the doctor's name. Ask one local pharmacy whether they accept it.

Later, once there is an account with an API, the app can send the PDF to the provider by itself.

## Put the check page online

The page in [verify/](../verify/) is four small files with no server of their own.

1. In `verify/config.js`, fill in the Supabase URL and the publishable key (both public).
2. In Cloudflare: **Workers & Pages → Create → Pages → Upload assets**, and upload the `verify` folder. Give it an address such as `check.nashneurospine.co.za`.
3. Open it and check the reference of a made-up sick note.
4. Tell the app its address, then build again:
   ```bash
   npx eas-cli env:set preview --name EXPO_PUBLIC_VERIFY_URL --value https://check.nashneurospine.co.za --visibility plaintext
   ```

Until then documents say "phone the practice and quote the reference" in place of the QR code.

## Emailing documents

Don't email sick notes or prescriptions as attachments: email is copied and forwarded outside the practice's control. The patient opens them in the app and shares the PDF themselves. A practice email signature (name, logo, phone number) is fine for ordinary letters; it is not a signature on a document.
