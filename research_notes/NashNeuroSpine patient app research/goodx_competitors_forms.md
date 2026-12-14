# GoodX integration, SA patient-app competitive landscape, and digital forms approach (NashNeuroSpine patient app)

Research date: 14 December 2026. Scope note: the coordinator narrowed the scope mid-task. The practice website already has schema-driven forms in plain ES-module JS, shared by browser and server. These cover intake with SA ID, medical aid, the referring doctor's HPCSA number, consent, a typed-name signature image, uploads including DICOM, and a server-generated PDF. Submissions are emailed or sent to a signed webhook. Part B is therefore limited to reusing that schema in Expo, signature and PDF options, PROM licensing, and brief accessibility notes. Most of the effort went into Part A (GoodX and the SA landscape).

Source-quality caveat: almost all GoodX information comes from GoodX's own marketing and learning pages, so treat it as vendor claims. GoodX runs several regional sites (goodx.co.za, goodx.healthcare, goodx.international, goodxhealthcare.ca, goodx.us). Canadian and US pages describe different integrations (OHIP, Stripe, and so on) and must not be read as describing the South African product.

---

## 1. What GoodX already offers (product lineup and patient-facing features, as of late 2026)

### Takeaway
GoodX (Pretoria, founded 1985) is a full practice management suite: diary, billing, ICD-10, real-time medical aid claims and ERAs, clinical notes, theatre lists and kiosk. Its patient-facing layer is **myGC / myGrandCentral**, a free app and web portal plus an in-practice kiosk. myGC already covers online booking, booking confirmation links, patient-detail and medical-aid capture by SMS link, consent to T&Cs, **electronic consent forms signed in the app**, payment links, telemedicine, sharing of e-scripts and sick notes, and dependant management. A NashNeuroSpine app that rebuilds generic booking, demographics, T&C consent or payments would duplicate GoodX. Its distinct value lies in spine-specific content and workflows.

### Cited Findings
**Company**
- GoodX was founded in 1985 by Dr Dirkie Wolvaardt. It has its HQ at 31 Snyman Road, Brummeria, Pretoria, and "a workforce of over 195 professionals", and it is "used by medical practitioners and administrators across Southern Africa" — [GoodX About Us](https://goodx.co.za/about-us/)
- The SA site claims GoodX is "trusted by 3000+ South African medical practices since 1985" (practices) — [goodx.co.za](https://goodx.co.za/) (via search snippet). A 2018 article said GoodX "services over 5,000 practitioner customers nationwide" (practitioners). The two figures count different units and are not necessarily contradictory — [ITWeb, 2 Nov 2018](https://www.itweb.co.za/article/recomed-goodx-partner-on-practice-management-solution/xA9PO7NYgLbvo4J8)
- The About page navigation lists "Compliance Manager", "GoodX Connect", "Xcelerate Package" and "GoodX Patient Identifier", with no descriptions. myGC appears as a partner logo — [GoodX About Us](https://goodx.co.za/about-us/)
- The "GoodX Web App" is described as "a complete and unified web application for every role in the medical practice". GoodX has run Web App training since at least March 2019 — [GoodX Web App YouTube playlist](https://www.youtube.com/playlist?list=PLwqPgqb9KPTUtEFWpZIyOiMITSAg_-stm); [GoodX Web Fundamental Training 2019](https://www.youtube.com/playlist?list=PLwqPgqb9KPTUHxKzi8muJHaF_AuW7kVtb)
- The "Xcelerate Package" is a start-up bundle for new practices: setup of fax, payment gateway and patient communication tools, plus stationery and a website — [GoodX Xcelerate Package](https://www.goodx.healthcare/products/xcelerate-package/)
- No product page describing "GoodX Connect" was found. It appears only as a logo in an integration section of the SA site — [goodx.co.za](https://goodx.co.za/) (search snippet)

**Practice-side features (SA site, goodx.healthcare)**
- **Claims:** real-time claims submission to Discovery, Medscheme, MHG and Bestmed, real-time patient validation for non-real-time schemes, and free benefit checks with select schemes. Also a claim follow-up and rejection-resolution screen, PDF proof of submission, and free resubmissions — [GoodX Features (SA)](https://www.goodx.healthcare/features/)
- **ERAs:** "Direct integration with medical aids", automatic reconciliation of remittances, and rejection reasons — [GoodX Features (SA)](https://www.goodx.healthcare/features/)
- **Billing:** multiple price lists, ICD-10 coding, macro billing, treatment plans and estimates, and automatic modifiers — [GoodX Features (SA)](https://www.goodx.healthcare/features/)
- **Clinical:** paperless notes, customisable note, report and letter templates with a designer, vitals, e-pathology ordering and results, and drug interaction checks. Sick notes and referral letters are generated from notes. Also a mobile photo add-on, theatre list sharing ("POPI compliant") and hospital bed management — [GoodX Features (SA)](https://www.goodx.healthcare/features/); [GoodX International Features](https://goodx.international/features/)
- **GrandXChange:** sends reports and referrals through a secure link, and replies are filed back into the clinical system. Offers "POPI compliant emailing" — [GoodX Features (SA)](https://www.goodx.healthcare/features/)
- **SMS:** a built-in system for automated diary reminders — [GoodX Features (SA)](https://www.goodx.healthcare/features/)

**Patient-facing features (myGC / myGrandCentral and kiosk)**
- **Online booking:** "MyGrandCentral Patient Portal (available via app and website)" lets patients book 24/7. "All bookings are automatically integrated into the GoodX diary." Practices set slot availability, lead times and maximum future booking days. A brandable booking link can be embedded on the practice website — [GoodX Features (SA)](https://www.goodx.healthcare/features/)
- **Patient detail link:** "a link can be sent to patients, allowing them to review, correct, and/or complete their details" and agree to the practice's T&Cs — [GoodX International Features](https://goodx.international/features/); [GoodX Features (SA)](https://www.goodx.healthcare/features/)
- **Kiosk:** custom-branded with the practice logo and colours. Supports "check-ins, bookings, and payments", patient verification, document scanning, "collect medical history", "Consent management: Securely capture patient consent for terms and conditions", arrival alerts, and facial recognition check-in — [GoodX Features (SA)](https://www.goodx.healthcare/features/); [GoodX International Features](https://goodx.international/features/)
- **Electronic consent form (key finding):** "Practitioners can send an electronic consent form through myGC, which can be signed in the app", "eliminating the need for printing and scanning documents" — [GoodX Learning, myGC Glossary](https://learning.goodx.co.za/mod/glossary/view.php?id=5315)
- **myGC glossary, other entries:**
  - *Account*: patients "view, edit, and maintain their core demographic and identification details" (name, photo, ID, DOB, gender).
  - *Dependants* sit on a Main Member's account; the Main Member is financially responsible.
  - *Booking Types* set by the practice are exposed for patient selection.
  - *Booking confirmation* runs through an SMS or email link (Link, Verify Identity, Enter Details, Confirmed).
  - *Clinical Documents* hold medical history, diagnoses, treatments and admissions.
  - *Consult* covers in-person, Telemed and phone; the glossary notes the "mobile and website roadmaps are still in development".
  - Source: [GoodX Learning, myGC Glossary](https://learning.goodx.co.za/mod/glossary/view.php?id=5315)
- **myGC course outline:** online bookings, paperless sharing of e-scripts and sick notes, telemedicine video consults, interdisciplinary bookings and online payments. The app is free to patients, who register at mygc.co.za. Only practitioners whose diaries run on GoodX appear in the app. The myGC FAQ says invoices are viewable, but EFT payment happens outside the app. This is from a search snippet; the page returned 404 on direct fetch — [GoodX Learning, myGC course](https://learning.goodx.co.za/course/view.php?id=104); [myGC health screen page](https://learning.goodx.co.za/mod/page/view.php?id=6538)
- **Payments:** an SMS with a card payment link and click feedback for credit control, "no upfront costs", pay-per-use — [GoodX Features (SA)](https://www.goodx.healthcare/features/)
- **Telehealth:** "Enable video call appointments for remote consultations" — [GoodX Features (SA)](https://www.goodx.healthcare/features/)
- A GoodX blog reportedly lists "Custom Forms & Templates" and "Digital Consent Forms". This is from a search summary of goodx.international blog pages, not fetched directly. On the features page, the confirmed "custom" items are note and report templates; e-signatures are not mentioned — [GoodX International blog, practice management tools 2025](https://goodx.international/blog/medical-practice-management-tools-transform-your-clinics-efficiency-in-2025-with-goodx/); [GoodX International Features](https://goodx.international/features/)
- **myGC history:** in 2018 GoodX added "the MyGrandCentral application" so that patients could "complete personal and medical aid forms online" outside office hours — [ITWeb, 2 Nov 2018](https://www.itweb.co.za/article/recomed-goodx-partner-on-practice-management-solution/xA9PO7NYgLbvo4J8)
- **Third-party view:** a comparison by competitor Pabau rates GoodX's patient portal "Basic" — [Pabau, Best Clinic Software SA](https://pabau.com/blog/best-clinic-software-south-africa/) (biased source)

**Hosting / POPIA claims (brief; detailed hosting is out of scope)**
- The SA features page has a "POPI Compliant" section ("Privacy by Design"), a PAIA manual and a named Information Officer. It does not state a cloud provider or data-centre location; it says only that data is "securely stored" — [GoodX Features (SA)](https://www.goodx.healthcare/features/)

### Inferences
- **Already covered by GoodX and myGC; do not rebuild in the app:**
  - generic online booking (it writes straight into the GoodX diary)
  - booking confirmation and reminders
  - demographic and medical-aid detail capture by link
  - T&C and financial consent
  - generic electronic consent forms signed in-app
  - payment links
  - e-scripts and sick notes
  - telemedicine
  - dependants and main member structure
  - claims and benefit checks
- **Differentiators a NashNeuroSpine app could offer** (none appear in GoodX material):
  - spine and neurosurgery-specific pre-consultation intake (pain map, red-flag screening, prior imaging, previous spinal surgery)
  - longitudinal PROM collection (ODI/NDI/NRS at baseline, 6 weeks, 3, 6 and 12 months) with trend charts
  - procedure-specific education and pre-op/post-op pathways
  - imaging and DICOM upload
  - surgery preparation checklists and hospital pre-admission hand-offs
  - post-op wound photos and symptom check-ins
  - referring-doctor communication
- If NashNeuroSpine already uses myGC (or the kiosk), patients could end up with two apps. Before scoping, the practice should check which myGC features it has switched on: consent forms, detail link, payments, telemedicine.
- GoodX clearly invests in digital consent. A procedure-specific surgical consent form could be a candidate for myGC rather than the app, unless the practice needs richer content such as videos, comprehension checks or versioned documents. GoodX material shows neither.

### Gaps
- No public, current (2026) GoodX product catalogue explains "GoodX Connect", "Compliance Manager" or "GoodX Patient Identifier". A "GoodX Mobi" product was not found and may not exist.
- I could not confirm whether myGC consent forms are configurable by the practice (custom fields, conditional logic) or are fixed documents with a signature field. I also could not confirm whether myGC supports questionnaires or PROMs. The myGC glossary pages 2 to 8 were not checked.
- I could not confirm myGC App Store or Play Store listing details: the mygc.co.za page rendered only a title.
- The GoodX cloud hosting location is not publicly stated. Ask GoodX directly.

---

## 2. How the app could integrate with GoodX (API, HL7/FHIR, webhooks, partners)

### Takeaway
**No public GoodX API, developer portal, FHIR/HL7 interface or inbound-webhook endpoint for the South African product could be found.** Integrations do exist, but they are partner-negotiated. Examples: RecoMed's API-based booking integration (2018) and a practice-level BaseCloud CRM link. GoodX's Canadian T&Cs describe an API for third-party import and export, offered at extra charge and at the client's risk. The practice website plans a "signed webhook … for a GoodX integration later", and nothing public shows that GoodX accepts webhooks. Treat GoodX integration as **unconfirmed** until GoodX confirms it in writing.

### Cited Findings
- **RecoMed and GoodX (2 November 2018):** an "application programming interface-based integration". Patient bookings made on RecoMed flow into the GoodX calendar, which removes double entry, and auto-acceptance is possible. Data flows one way, RecoMed to GoodX; no reverse flow is described. The national launch followed a six-month pilot. RecoMed served 1,600+ providers. GoodX CTO Kobus Wolwaardt said it would "enable a complete electronic patient journey from bookings to form filling" — [ITWeb, 2 Nov 2018](https://www.itweb.co.za/article/recomed-goodx-partner-on-practice-management-solution/xA9PO7NYgLbvo4J8); [RecoMed blog](https://blog.recomed.co.za/healthtech-leaders-recomed-and-goodx-launch-online-booking-and-paperless-practice-management-integration/)
- **BaseCloud CRM:** a Pretoria East dental practice integrated BaseCloud CRM with its existing GoodX system to automate patient communication. This is a practice-level setup, and the technical mechanism was not verifiable because the page returned HTTP 502 — [BaseCloud](https://basecloudglobal.com/goodx-and-basecloud-crm-integration-automating-patient-communication-for-medical-practices/)
- **GoodX Canada T&Cs:** these describe an API that lets third-party software import data into and export data from GoodX. GoodX supplies the integration details. Integrations are "at the client's own risk", GoodX disclaims liability for data lost during imports, and integration services carry extra charges. This comes from a search summary and applies to the **Canadian** entity — [GoodX Healthcare Canada T&Cs](https://goodxhealthcare.ca/terms-conditions/); [Canada T&Cs PDF](https://goodxhealthcare.ca/wp-content/uploads/2025/08/GOODX-SOFTWARE-CANADA-GENERAL-TERMS-AND-CONDITIONS-POLICIES-AND-STANDARD-OPERATING-PROCEDURES.pdf)
- **GoodX Canada integrations page:** lists OHIP, Moneris, Stripe, Dynacare and SRFax, and says GoodX is open to more vendors. These are irrelevant to SA but show the integration model — [GoodX Canada Integrations](https://goodxhealthcare.ca/product/integrations/)
- **"GoodX International" (goodx.world):** described in search results as offering back-end services for third parties to integrate with or white-label: a "RESTful API", claims processing, SMS and email, and a patient portal. **The domain failed DNS resolution on direct fetch (ENOTFOUND)**, so the offering may be defunct or moved. Unverified — [goodx.world](https://goodx.world/)
- **SA features pages:** they name integrations (myGrandCentral, e-pathology, medical-aid switching, dental labs, surgical assistants through the creditors module). **No public API, developer documentation or webhooks are described** — [GoodX Features (SA)](https://www.goodx.healthcare/features/); [GoodX International Features](https://goodx.international/features/)
- **About page:** "GoodX collaborates with a range of industry leaders to provide seamless, integrated solutions", with no technical detail — [GoodX About Us](https://goodx.co.za/about-us/)
- **Search for documentation:** a search for "GoodX API documentation" returned only unrelated products (GoodRx, GXO.dev and others). No GoodX developer portal was found — [search results, e.g. GoodRx docs](https://www.goodrx.com/developer/documentation) (shown only to evidence the null result)
- **Conflicting aggregator claim:** a search summary reported that one review aggregator states GoodX offers no API. I did not open the listing to confirm which one — [Capterra GoodX](https://www.capterra.com/p/10002256/GoodX/); [GetApp GoodX](https://www.getapp.com/healthcare-pharmaceuticals-software/a/goodx/)

### Inferences
- GoodX integration is most likely available **by negotiated partner agreement**, with per-integration charges, as with RecoMed and as implied by the Canadian T&Cs. It is not available as a self-serve public API. Make.com has no GoodX connector unless GoodX exposes an API to the practice.
- **Realistic integration tiers, in order of feasibility:**
  1. **Staff-mediated (works today):** the app or website produces a canonical PDF plus a structured summary, and reception imports or attaches it into the GoodX patient record (GoodX supports PDF report uploads into patient records per the SA features page). Demographics and medical aid are captured through GoodX's own patient-detail link or myGC, so GoodX remains the master of billing data.
  2. **Write-to-GoodX-via-myGC:** the app deep-links patients to the practice's myGC booking link or detail link instead of rebuilding them. This needs no API.
  3. **Partner API:** ask GoodX for a partner or integration agreement covering read access (diary, appointments, patient demographics) and write access (documents, notes). Ask specifically about FHIR, HL7, REST, inbound webhooks, auth model, sandbox, per-call or monthly fees, and whether integration uses the Web App's backend.
- The website's "signed webhook for a GoodX integration later" design should be read as **webhook → own middleware (Make.com or Supabase Edge Function) → GoodX API, if granted**. GoodX does not appear to accept webhooks directly.
- **Who to contact:** GoodX head office (Brummeria, Pretoria) via its support or sales channels on goodx.co.za. Ask the practice's GoodX account manager about "partner integration / API access". RecoMed is evidence that GoodX has done third-party integrations before.

### Gaps
- None of these could be confirmed publicly: GoodX API existence for SA, protocol (REST/SOAP/FHIR/HL7), auth, pricing, sandbox, rate limits, or webhook support. They need direct contact with GoodX.
- The data direction and fields of the BaseCloud integration were unverified.
- Whether the RecoMed integration is still active in 2026 was not verified.

---

## 3. SA competitive landscape: practice management systems and patient-facing apps (feature benchmark)

### Takeaway
SA practice-management vendors are billing and claims-centric. Patient-facing digital forms are rare: Navitas claims them; GoodX has myGC consent forms and detail links; Healthbridge appears to have no patient portal; Elixir and Medinol show none. The richest patient apps belong to the hospital groups (Netcare app and MyNetcare Online, plus the Mediclinic and Life online pre-admission portals), and they focus on hospital pre-admission. No SA product found offers spine-specific intake, longitudinal PROMs, or procedure education pathways for specialist practices.

### Cited Findings
**Practice management systems**
- **Healthbridge:** Healthbridge acquired the AI medical scribe Nora, a clinician-facing tool that turns consult audio into structured notes. Nora is documented in Healthbridge Clinical's help centre — [ITWeb](https://www.itweb.co.za/article/healthbridge-acquires-ai-medical-scribe-nora-tool-that-sa-doctors-say-they-cant-work-without/O2rQGMAEjNxMd1ea); [HB Clinical Help Center, Nora](https://help.healthbridgeclinical.co.za/en/article/nora-ai)
  - A March 2026 IOL headline speaks of an SA AI scribe sold to a "leading clinic network", and TechFinancials covers an acquisition dated 30 March 2026. It is likely, but not confirmed, that these describe the same deal — [IOL, 31 Mar 2026](https://iol.co.za/business/2026-03-31-from-schoolmates-to-healthtech-innovators-sa-duo-sell-ai-scribe-to-leading-clinic-network/); [TechFinancials, 30 Mar 2026](https://techfinancials.co.za/2026/03/30/sa-built-ai-medical-scribe-acquired-after-rapid-clinical-adoption/)
  - Planned GP-facing "agentic workflow" tools were due to start rolling out around May to June 2026, per a search summary of MyBroadband — [MyBroadband](https://mybroadband.co.za/news/business/637671-plan-to-change-doctor-visits-in-south-africa.html)
  - Competitor Pabau says Healthbridge has no patient portal: no patient record access, online forms or messaging. This is a biased source with no official confirmation — [Pabau, Healthbridge pricing](https://pabau.com/blog/healthbridge-pricing/)
- **Navitas:** its vendor listing claims "Patient Booking Portal, Digital Forms & Signatures, Digital Scripts" and intake and consent forms with digital signatures. These are vendor claims — [Navitas](https://www.navitas.co.za/); [Navitas comparison](https://www.navitas.co.za/practice_management_software_comparison.html)
- **Elixir Live:** SA medical billing software. Pabau's table lists it with no patient portal, while Navitas's comparison says it offers online booking. The sources conflict — [Pabau](https://pabau.com/blog/best-clinic-software-south-africa/); [Navitas comparison](https://www.navitas.co.za/practice_management_software_comparison.html)
- **Medinol:** an on-premise, character (command-prompt) based billing system that "does NOT run on MAC, IPAD, Android device or Linux". No portal or forms are mentioned, and the vendor pages are old — [Medinol](https://medinol.co.za/medinol-medical-billing-software/)
- **Other SA billing products appear on comparison sites:** NetPractice, CGM (MEDEDI) and others. Their patient-facing features were not verified — [NetPractice alternatives](https://netpractice.co.za/alternatives/); [SoftwareSuggest SA list](https://www.softwaresuggest.com/medical-practice-management-software/south-africa)

**Booking marketplaces and payer tools**
- **RecoMed:** a national online booking platform with 1,600+ providers in 2018, integrated with GoodX — [ITWeb 2018](https://www.itweb.co.za/article/recomed-goodx-partner-on-practice-management-solution/xA9PO7NYgLbvo4J8)
- **Discovery HealthID:** a **doctor-facing** app. Doctors view the patient's EHR and test results, prescribe and produce scripts, check benefits and cover, and make e-referrals. Patient consent is now granted "at a practice level not at individual level", and some consents use an OTP and signature — [Discovery HealthID](https://www.discovery.co.za/medical-aid/health-id); [Discovery HealthID consent guide](https://www.discovery.co.za/assets/discoverycoza/medical-aid/health-id/how-to-ask-for-consent-data-consent.pdf); [Mining Weekly 2013](https://www.miningweekly.com/article/discovery-health-uses-big-data-to-put-patients-health-records-in-doctors-fingertips-2013-05-24)

**Hospital-group patient apps and portals (relevant because spine surgery patients are admitted there)**
- **Netcare app:** free on Google Play, the App Store, Huawei AppGallery and the Microsoft Store. It covers Netcare 911, booking doctor appointments, health record tracking and hospital pre-admission. Patients upload medical scheme and identity documents and use a digital admission card at the online admissions desk. The app includes a Hospital Stay Guide, and patients can choose up to five loved ones to receive real-time updates on their movement in and out of theatre — [Netcare Mobile App](https://www.netcare.co.za/netcare-mobile-app); [ITWeb, Netcare app pre-admission](https://www.itweb.co.za/article/new-netcare-app-enables-digital-pre-admission/KzQenvjy2k4qZd2r); [IOL, 1 Aug 2023](https://iol.co.za/lifestyle/partnered/2023-08-01-netcare-launches-new-app/)
- **MyNetcare Online:** a web portal for completing pre-admission documents for yourself or a dependant — [MyNetcare Online](https://www.netcare.co.za/MyNetcare-Online)
- **Mediclinic (SA):** online pre-admission at forms.mediclinic.co.za. After a booking, patients receive an SMS to complete their medical history — [Mediclinic pre-admission (Newcastle)](https://mediclinic.co.za/en/newcastle/newcastle_web_app/patients-and-visitors/before-being-admitted/get-pre-admission-peace-of-mind.html); [Mediclinic PatientBooking](https://forms.mediclinic.co.za/PatientBooking); [Mediclinic pre-admission info](https://mediclinic.co.za/en/corporate/stay-and-visit/pre-admission-information.html)
  - The feature-rich "Mediclinic app" listings (UAE Pass, family profiles) are for **Mediclinic Middle East**, not SA — [Mediclinic UAE app](https://www.mediclinic.ae/en/corporate/Mediclinic-app.html)
- **Life Healthcare:** an online pre-admission portal through its website lets patients "skip the traditional pre-admission queue". No app is mentioned — [Life Healthcare FAQs](https://www.lifehealthcare.co.za/faqs/)

### Inferences
- **Benchmark matrix** (Y = evidenced, ? = unverified, N = evidence of absence):

| Feature | GoodX/myGC | Healthbridge | Navitas | Netcare app | Mediclinic/Life web | Gap for NNS app? |
|---|---|---|---|---|---|---|
| Online booking | Y | ? (via RecoMed, unverified) | Y (claim) | Y | N | Use myGC link |
| Demographics / medical aid capture | Y (link) | ? | ? | Y (pre-admission) | Y (pre-admission) | Reuse website form; avoid double capture |
| Generic consent e-sign | Y (myGC) | N? | Y (claim) | ? | ? | Procedure-specific consent with education |
| Specialty intake (spine history, pain map, red flags) | N found | N found | N found | N | N | **Yes** |
| Longitudinal PROMs (ODI/NDI/EQ-5D) | N found | N found | N found | N | N | **Yes** |
| Imaging / DICOM upload | N found | N found | N found | N | N | **Yes** (website already supports it) |
| Pre-/post-op education pathways | N found | N found | N found | Hospital Stay Guide | N | **Yes** |
| Payments | Y (links) | ? | ? | ? | ? | Use GoodX links |
| e-scripts / sick notes | Y | ? | Y (claim) | N | N | Leave to GoodX |
| Telehealth | Y | ? | ? | ? | ? | Leave to GoodX |
| Theatre-day family updates | N | N | N | Y (5 loved ones) | ? | Possibly link out to the hospital app |

- A spine practice app should **hand off to hospital pre-admission** (Netcare app, Mediclinic forms, Life portal) rather than duplicate it. It could provide deep links and checklists per hospital where the surgeon operates.
- The commodity layer (booking, payments, scripts, telehealth) is saturated by GoodX and the hospital groups. The specialist gap is clinical: specialty intake, PROMs over time, imaging, and education and recovery pathways.

### Gaps
- These could not be verified within the tool budget: Vula Mobile (believed to be a clinician referral app), Hello Doctor SA (a Play Store hit, "com.nuru.hellodoctor", may not be the SA product), "MedEx", "Klinika", "Doctorly", "Docpace", "Nimble", "HealthFlow", and CGM MEDEDI's patient features. Do not cite them without verification.
- The Life Healthcare app's existence and features were not confirmed.
- The Healthbridge–RecoMed integration with myMPS appeared in a search summary, but the source page was not opened.
- No SA neurosurgery or spine practice with its own patient app was identified. A local precedent search was not completed.

---

## 4. Reusing the existing plain-JS form schema in the Expo app (shared package pattern)

### Takeaway
Current Expo (SDK 58 in December 2026) supports monorepos with npm, Yarn, pnpm or Bun workspaces and configures Metro automatically (since SDK 52). The website's plain ES-module schema and validation files can move into a workspace package, for example `packages/forms`, imported by both the website and the Expo app. The shared package must stay platform-neutral.

### Cited Findings
- "Expo configures Metro automatically for monorepos" if you use `expo/metro-config`, from SDK 52. Earlier SDKs needed manual `watchFolders` and `nodeModulesPaths` — [Expo docs: Monorepos](https://docs.expo.dev/guides/monorepos/)
- Supported workspace managers are Bun, npm, pnpm, and Yarn (Classic and Berry). Bun, npm and Yarn use a root `package.json` "workspaces" field; pnpm uses `pnpm-workspace.yaml` — [Expo docs: Monorepos](https://docs.expo.dev/guides/monorepos/)
- **Pattern:** `apps/*` and `packages/*`. Add the package as a dependency (`"workspace:*"` for Bun, npm and pnpm, to force the local package), then `import { … } from 'pkg'` — [Expo docs: Monorepos](https://docs.expo.dev/guides/monorepos/)
- **Caveats:** isolated installs are supported "From SDK 54" (pnpm can fall back to `nodeLinker: hoisted`). "Duplicate React versions in a single app will cause runtime errors"; duplicate React Native versions "are not supported". Native-module autolinking resolution is automatic for monorepo apps from SDK 55 — [Expo docs: Monorepos](https://docs.expo.dev/guides/monorepos/)
- The latest Expo SDK documented is SDK 58 (expo-print `~58.0.9`) — [Expo docs: Print](https://docs.expo.dev/versions/latest/sdk/print/)

### Inferences
- **Suggested split:**
  - `packages/forms`: schemas, field definitions, validators, SA-specific helpers (ID number checksum, HPCSA format), and a `version` per schema. Pure JS only: no DOM, no Node built-ins (`fs`, `crypto`), no React.
  - `apps/web`: the existing renderer and server PDF.
  - `apps/mobile`: a React Native renderer mapping each schema field type to RN components.
- Store `schemaId` and `schemaVersion` with every submission so responses stay tied to the exact form version. Never mutate a published version; add a new one.
- Because the website is not React Native, keep React and React Native dependencies out of the shared package to avoid the duplicate-React error noted above.
- If the website is not currently in a JS workspace, alternatives include publishing the schema package to a private npm registry or using git submodules. Workspaces are the documented, lowest-friction path.
- **Unverified:** server-side validation in a Supabase Edge Function (Deno) should be able to import the same ESM files. Confirm with the Supabase and Deno docs.

### Gaps
- I did not verify Metro handling of `"type": "module"` or `.mjs` exports in workspace packages, nor Supabase Edge Function import of local workspace packages.

---

## 5. React Native signature capture and PDF generation (on-device vs server)

### Takeaway
For signatures, `react-native-signature-canvas` (WebView-based, outputs base64 PNG, Expo-compatible) is the established option. For PDFs, `expo-print`'s `printToFileAsync` converts HTML to PDF on-device (included in Expo Go, SDK 58). The website already generates PDFs server-side, so the **canonical, tamper-evident PDF should stay server-generated**: same template, same hash and timestamp logic for web and app. On-device PDF is useful only for offline previews.

### Cited Findings
- `react-native-signature-canvas` "Generates a base64 encoded png image of the signature". It depends on `react-native-webview`, and Expo support began at SDK 33 (current notes target SDK 35+). Inside a ScrollView, the canvas may register only single points because the scroll view captures the gesture. The docs suggest `expo-file-system` to save the base64 image — [npm: react-native-signature-canvas](https://npmjs.com/package/react-native-signature-canvas); [README v5.1.0](https://unpkg.com/react-native-signature-canvas@5.1.0/README.md)
- `expo-print` `printToFileAsync` turns HTML into a PDF in the app cache. It returns `uri`, `numberOfPages` and optional `base64`, and is supported on Android, iOS and Web. On Web it opens the print dialog instead of producing a file. It is "Included in Expo Go" — [Expo docs: Print](https://docs.expo.dev/versions/latest/sdk/print/)
- On iOS "printing from HTML source doesn't support local asset URLs (due to WKWebView limitations)", so images such as signatures must be inlined as `data:image/png;base64,…`. `useMarkupFormatter` "doesn't display images". Android margins come from the CSS `@page` rule — [Expo docs: Print](https://docs.expo.dev/versions/latest/sdk/print/)

### Inferences
- **Recommended flow:**
  1. The app submits structured JSON plus the signature PNG (base64) to the same backend the website uses, or an Edge Function wrapping it.
  2. The server validates against the shared schema, renders the PDF with the existing website template, and computes a SHA-256 of the PDF bytes.
  3. The server stores the PDF, the hash, the server timestamp and the `schemaVersion`.
  4. It returns the hash and receipt to the app.

  This keeps one PDF template and makes tamper-evidence server-authoritative; a client-generated PDF can't be trusted as the canonical record.
- Use `expo-print` on-device only to show the patient a preview or for offline drafts. Note that web parity fails because `printToFileAsync` opens a print dialog on Web.
- Keep the website's **typed-name signature** as an alternative to drawing. This also meets WCAG 2.2 SC 2.5.7 (Dragging Movements); see section 7.
- Disable parent ScrollView scrolling while the signature pad is active, or present the pad full-screen or modal, to avoid the documented single-point issue.

### Gaps
- I did not evaluate Skia-based signature pads (for example via `@shopify/react-native-skia`) or server PDF libraries for Deno Edge Functions. I also did not verify the website's PDF library or whether it runs in an Edge Function.

---

## 6. Spine PROM licensing (ODI, NDI, EQ-5D, etc.) and SA intake fields

### Takeaway
The main spine PROMs are copyrighted and need licensing before they go into an app. ODI is distributed by Mapi Research Trust (free for clinical and academic users of v2.1a; commercial users, including software, need a licence and every electronic version needs a licence agreement). NDI needs permission from its author, Howard Vernon. EQ-5D needs registration with EuroQol (free for non-commercial use, fee for commercial use, separate digital-format rules since April 2022). Fees are quoted case by case, and none were published.

### Cited Findings
- **ODI:** Mapi says clinical and academic users can get a licence for ODI version 2.1a at no charge, while commercial investigators pay a licence fee. Licences are obtained through ePROVIDE or contact@mapi-trust.org — [Mapi Research Trust: ODI](https://www.mapi-trust.org/news-events/news/the-oswestry-disability-i)
- **ODI, secondary sources:** these describe free access for students, clinicians and unfunded academics after a free ePROVIDE sign-up. Funded academics, healthcare organisations and commercial users, including software companies, must request a licence and may pay a fee, and "every electronic version needs a license agreement". Version 2.1b (2019) is distributed alongside 2.1a and scores the same way — [SRALab: ODI](https://www.sralab.org/rehabilitation-measures/oswestry-disability-index); [Wikipedia: ODI](https://en.wikipedia.org/wiki/Oswestry_Disability_Index)
- **NDI:** the official test manual names Howard Vernon as copyright holder and says "all use of the NDI is subject to permission from the author", with a contact at the Canadian Memorial Chiropractic College. Forms carry "© Vernon H. and Hagino C., 1991 (with permission from Fairbank J.)", though one form says 1987. The NDI was adapted from the ODI with permission from its author, Fairbank — [NDI original test manual](https://www.fysio.dk/globalassets/restricted/fafo/maaleredskaber/ndi_original_testmanual.pdf); [HSS NDI form](https://www.hss.edu/rehabnetwork/files/NDI_September_24_2021_PATIENT.pdf)
- **EQ-5D:** provided without a licence fee to non-commercial organisations after registration. A fee applies to commercial use and is calculated from the registration details (study type, funder, cohort size, language). An updated User License Policy took effect on 6 April 2022 with a new digital EQ-5D format and fee structure for commercial customers, plus a "Fast Track – Digital" route for non-commercial users. Registration is at registration.euroqol.org — [CamCOPS EQ-5D-5L docs](https://camcops.readthedocs.io/en/latest/tasks/eq5d5l.html); [SRALab: EQ-5D](https://www.sralab.org/rehabilitation-measures/euroqol-5-dimension-questionnaire); [Wikipedia: EQ-5D](https://en.wikipedia.com/wiki/EQ-5D)
- **SA intake structure in GoodX:** patients have a Main Member with Dependants, and the Main Member is financially responsible. Billing uses ICD-10 coding — [myGC Glossary](https://learning.goodx.co.za/mod/glossary/view.php?id=5315); [GoodX Features (SA)](https://www.goodx.healthcare/features/)

### Inferences
- A private practice using PROMs in routine care may count as "clinical use", but **an app built and deployed by or for the practice may be classed as an electronic or software implementation** needing a licence agreement. Request written licences before release: ODI and NDI via Mapi/ePROVIDE (and Vernon for NDI), EQ-5D via EuroQol registration. Store the instrument version and licence reference alongside each PROM definition in the schema.
- Implement PROMs as versioned schemas in the shared forms package, with verbatim licensed wording and the copyright notice displayed. Scoring functions (ODI %, NDI %, EQ-5D index via value set) belong in the shared package, so web and app score identically.
- Keep intake field order aligned to GoodX's main member and dependant model, and use ICD-10 as the coding system, so staff can transcribe into GoodX easily.

### Gaps
- Licence fee amounts were not published for ODI, NDI or EQ-5D. Contact Mapi (contact@mapi-trust.org), Vernon/CMCC and the EuroQol Office.
- Not researched within budget: whether ODI and NDI are now both handled by Mapi for electronic use; PROMIS licensing (HealthMeasures); SF-36 (Optum) vs RAND-36; mJOA/JOA; VAS/NRS public-domain status; and validated Afrikaans and isiZulu translations of ODI and EQ-5D (EuroQol and Mapi list translations by request).
- Authoritative SA intake field standards (medical-aid membership and dependant code formats, SA ID checksum rules) were not sourced. The website already implements these fields.

---

## 7. Mobile-forms accessibility notes (brief)

### Takeaway
Target WCAG 2.2 AA (W3C Recommendation, 5 October 2023). Several of its new criteria bear directly on patient intake forms: minimum target size, redundant entry (prefill), accessible authentication, dragging alternatives (signatures) and focus not obscured (sticky buttons and keyboards).

### Cited Findings
- WCAG 2.2 became a W3C Recommendation on 5 October 2023 and adds nine success criteria. 4.1.1 Parsing was removed as obsolete — [W3C: What's New in WCAG 2.2](https://www.w3.org/WAI/standards-guidelines/wcag/new-in-22/)
- **2.5.8 Target Size (Minimum), AA:** pointer targets at least "24 by 24 CSS pixels", or meet the spacing or other exceptions — [W3C: What's New in WCAG 2.2](https://www.w3.org/WAI/standards-guidelines/wcag/new-in-22/)
- **2.5.7 Dragging Movements, AA:** any drag-based function needs a single-pointer alternative unless dragging is essential — [W3C](https://www.w3.org/WAI/standards-guidelines/wcag/new-in-22/)
- **3.3.7 Redundant Entry, A:** information already provided in the same process must be auto-filled or selectable — [W3C](https://www.w3.org/WAI/standards-guidelines/wcag/new-in-22/)
- **3.3.8 Accessible Authentication (Minimum), AA:** no cognitive function tests (memorising, puzzles) without an alternative or support — [W3C](https://www.w3.org/WAI/standards-guidelines/wcag/new-in-22/)
- **2.4.11 Focus Not Obscured (Minimum), AA:** a focused element must not be fully hidden by author content — [W3C](https://www.w3.org/WAI/standards-guidelines/wcag/new-in-22/)
- **3.2.6 Consistent Help, A:** help mechanisms appear in the same relative order across screens — [W3C](https://www.w3.org/WAI/standards-guidelines/wcag/new-in-22/)

### Inferences
- **Signature (2.5.7):** a drawn signature is a dragging gesture. The website's typed-name-to-signature-image approach is a compliant single-pointer alternative and should be kept in the app.
- **Prefill (3.3.7):** prefill intake and PROM forms from the patient profile and previous submissions, such as demographics, medical aid and referring doctor. Never ask for the same data twice in one flow, which also cuts duplication with GoodX/myGC data.
- **Focus not obscured (2.4.11):** with sticky "Next/Submit" footers on mobile, make sure the focused field scrolls above the on-screen keyboard and footer.
- **Authentication (3.3.8):** prefer OTP or magic links and allow password managers and paste. Avoid CAPTCHAs.
- **Tablet kiosk:** use large targets well above the 24 px floor. Platform conventions are roughly 44 pt on iOS and 48 dp on Android, but these figures were not verified in this session. Add an auto-reset after inactivity and a single-patient session.

### Gaps
- Not researched within budget: what SA practices realistically offer in languages other than English (Afrikaans, isiZulu, isiXhosa), low-literacy design evidence for SA, data-light design benchmarks, and SA mobile data costs. No sources gathered.
- The iOS HIG and Android Material minimum target sizes, and React Native accessibility APIs (`accessibilityLabel`, `accessibilityRole`, font scaling), were not verified this session.
