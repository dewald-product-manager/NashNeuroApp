# South African rules for electronic clinical documents and patient communication (sick notes, prescriptions, e-signed consent/intake, telehealth/messaging, reminders/marketing): private neurosurgery/spine practice patient-portal app, as at December 2026

> Scope note: POPIA in general, record retention and data hosting are out of scope; another researcher covers them. "Primary" means the gazetted text or the HPCSA's own document, read in full. A source read only as a search-result excerpt is marked as such.
>
> Currency check (Dec 2026):
> - The HPCSA Ethical Rules (GN R717 of 2006) are in force as amended up to 2023. Rules 15, 16 and 17 have not changed.
> - Booklet 10 (Telehealth) is still the **December 2021** revision; the HPCSA did not include it in its June 2025 update round.
> - Booklet 4 (Consent) is still **December 2021**.
> - Booklet 16 (Social Media) was **revised March 2025**.
> - The HPCSA issued new guidance on medical certificates on **9 March 2026**.
> - New CPA opt-out regulations took effect on **15 April 2026**.

## 1. Sick notes / medical certificates (HPCSA Ethical Rule 16, BCEA s23, electronic delivery, telehealth, fraud prevention)

### Takeaway
HPCSA Ethical Rule 16 lists 10 required fields and requires the certificate to be "signed by a practitioner next to his or her initials and surname printed in block letters". No HPCSA rule or guidance, including the March 2026 certificate guidance, expressly covers electronic, app-delivered or telehealth certificates. Their validity therefore rests on ECTA. Both Rule 16(2) and BCEA s23(2) require a *signature*, so the legally safest design is an advanced electronic signature (AES) from an SAAA-accredited provider, or a wet-ink original. A certificate must follow a genuine consultation; the HPCSA says it must not rest on a patient's request alone.

### Cited Findings
**Rule 16: required content (current consolidated text on the HPCSA site; unchanged since 2006)**
- Rule 16(1): "A practitioner shall grant a certificate of illness only if such certificate contains the following information":
  - (a) the name, address and qualification of the practitioner
  - (b) the name of the patient
  - (c) the patient's employment number (if applicable)
  - (d) the date **and time** of the examination
  - (e) whether the certificate is issued "as a result of personal observations by such practitioner during an examination, or as a result of information which has been received from the patient and which is based on acceptable medical grounds"
  - (f) a description of the illness, disorder or malady "in layman's terminology with the informed consent of the patient". If the patient does not consent, the practitioner "shall merely specify that, in his or her opinion based on an examination of such patient, such patient is unfit to work"
  - (g) whether the patient is totally indisposed for duty or able to do less strenuous duties
  - (h) "the exact period of recommended sick leave"
  - (i) the date of issue
  - (j) "the initial and surname in block letters and the registration number of the practitioner who issued the certificate"
  - Sources: [HPCSA consolidated Ethical Rules (Sabinet compilation hosted on hpcsa.co.za, uploaded Jan 2025)](https://www.hpcsa.co.za/api/website/img/1737019321843_ETHICAL_RULES_OF_CONDUCT_FOR_REGISTERED_HEALTH_PRACTITIONERS.pdf); [HPCSA Booklet 2, Sept 2016](https://www.hpcsa-blogs.co.za/wp-content/uploads/2020/12/Ethics_Booklet-2.pdf)
- Rule 16(2) requires the certificate to be "signed by a practitioner next to his or her initials and surname printed in block letters". Rule 16(3): "If preprinted stationery is used, a practitioner shall delete words which are not applicable." Rule 16(4): the practitioner shall issue a brief factual report to a patient who asks for information about himself or herself. — [HPCSA consolidated Ethical Rules](https://www.hpcsa.co.za/api/website/img/1737019321843_ETHICAL_RULES_OF_CONDUCT_FOR_REGISTERED_HEALTH_PRACTITIONERS.pdf)
- Rule 15 (Signing of official documents): anyone signing "prescriptions, certificates (excluding death certificates), patient records, hospital or other reports" must sign "next to his or her initials and surname printed in block letters". — [HPCSA Booklet 2](https://www.hpcsa-blogs.co.za/wp-content/uploads/2020/12/Ethics_Booklet-2.pdf)
- Amendment history of the rules: GN R717 of 4 Aug 2006, amended by GN R68 (2009), GN R654 (2010), BN 26 (2013), BN 373 (1 Dec 2022) and BN 510 (17 Nov 2023). The BN 742 recital calls the 2023 notice BN 512, a numbering discrepancy between sources. — [HPCSA consolidated Ethical Rules](https://www.hpcsa.co.za/api/website/img/1737019321843_ETHICAL_RULES_OF_CONDUCT_FOR_REGISTERED_HEALTH_PRACTITIONERS.pdf); [BN 742 of 2025, GG 52199](https://www.ddyn.com/downloads/docsofinterest/HPA_GG52199_BN.742_of_2025.pdf)
- BN 742 of 2025 (28 Feb 2025) is a *proposed* amendment open for 3 months' comment. It touches only the rule 1 definition of "appropriate healthcare" and rule 18(1) (employment contracts), not rules 15–17. — [BN 742 of 2025](https://www.ddyn.com/downloads/docsofinterest/HPA_GG52199_BN.742_of_2025.pdf)

**HPCSA guidance of 9 March 2026 on medical certificates**
- The guidance restates the Rule 16 contents and says:
  - "Certificates should not be issued without proper consultation or examination"
  - "Medical certificates shall reflect a genuine medical assessment, not simply a request from a patient"
  - "Issuing false or misleading certificates constitutes unprofessional conduct"
  - "A legitimate sick note must come from a registered health practitioner"
  - "The public is encouraged to verify the registration status of practitioners"
- It says nothing about electronic, digital, online or telehealth certificates or e-signatures. — [HPCSA, "HPCSA Guidance on Medical Certificates", 9 Mar 2026](https://www.hpcsa-blogs.co.za/hpcsa-guidance-on-medical-certificates/)
- In March 2026 the HPCSA publicly warned that doctors issuing deceitful or untruthful certificates would be "dealt with harshly". This followed complaints by the Madlanga Commission chair about "useless" sick notes. (Search excerpt only; the page could not be fetched.) — [SABC News](https://www.sabcnews.com/sabcnews/hpcsa-warns-doctors-over-deceitful-medical-certificates/)

**BCEA s23 (Basic Conditions of Employment Act 75 of 1997)**
- s23(1): an employer may require a medical certificate where the employee has been absent for more than two consecutive days, or on more than two occasions in an eight-week period. — [Acts Online, BCEA s23](https://source.acts.co.za/basic-conditions-of-employment-act-1997/bcoe97_23__proof_of_incapacity.php) (search excerpt)
- s23(2): the certificate "must be issued and signed by a medical practitioner or any other person who is certified to diagnose and treat patients and who is registered with a professional council established by an Act of Parliament". — [Acts Online, BCEA s23](https://source.acts.co.za/basic-conditions-of-employment-act-1997/bcoe97_23__proof_of_incapacity.php) (search excerpt)
- Law-firm commentary (Nov 2025): the BCEA does not say whether the consultation must be in person or virtual. Employers may verify that the practitioner exists and is registered, the consultation date and the incapacity period, and may test a doubtful note against the Rule 16 elements. — [Fairbridges Attorneys](https://fairbridges.co.za/sick-notes-in-south-african-workplaces-clear-rules-fair-processes/) (search excerpt)
- A commercial telehealth blog says a video-consultation certificate must meet the same HPCSA requirements and that employer acceptance is "not automatic". Secondary, commercial source. — [Fluid Medical](https://www.fluidmedical.co.za/blog/online-doctor-sick-notes-and-repeat-scripts)

**ECTA: when an e-signature satisfies a legal signature requirement**
- ECTA s13(1): where "the signature of a person is required by law and such law does not specify the type of signature, that requirement in relation to a data message is only met in relation to a data message if an advanced electronic signature is used".
- s13(2): an electronic signature is not without legal force merely because it is electronic.
- s13(4): an AES is regarded as valid and properly applied unless the contrary is proved.
- An AES is an e-signature resulting from a process accredited by the Accreditation Authority under s37. Under s38(1) it must be uniquely linked to the signatory, capable of identifying them, created under their sole control, and linked to the data so that any alteration is detectable.
- Sources: [Singh, "A 'sign' of the times", *Obiter* 45(1) 2024](https://scielo.org.za/scielo.php?script=sci_arttext&pid=S1682-58532024000100003)

**Telehealth-issued certificates (HPCSA Booklet 10, Dec 2021)**
- Booklet 10 has no certificate-specific clause. Its general rules:
  - 5.5(a): "A documented medical evaluation must be done and the relevant clinical history … obtained before providing treatment"
  - 5.5(b): treatment "based solely on an online questionnaire, does not constitute an acceptable standard of care"
  - 5.4: before choosing remote over face-to-face (other than in emergencies), consider the need to physically examine, prior knowledge of the patient, and history that may trigger a face-to-face visit
  - Source: [HPCSA Booklet 10, rev. Dec 2021](https://www.hpcsa-blogs.co.za/wp-content/uploads/2022/08/Booklet-10_Telehealth__Dec_2021_.pdf)

**Fraud prevention and verification**
- No source showed any HPCSA, Department of Labour or statutory requirement for QR codes or verification codes on sick notes. The only verification route the HPCSA endorses is checking the practitioner's registration status. — [HPCSA, 9 Mar 2026](https://www.hpcsa-blogs.co.za/hpcsa-guidance-on-medical-certificates/)

### Inferences
- **The Rule 16 fields are the minimum schema.** The app's sick-note template must hard-require each field:
  - Practitioner: name, address, qualification, HPCSA registration number, initials and surname in block letters
  - Patient: name; employment number (optional)
  - Examination date **and time**, captured separately from the issue date
  - Basis: either "personal observation during examination" or "information received from the patient on acceptable medical grounds"
  - Diagnosis in lay terms, gated by a recorded patient-consent flag. If consent is withheld, the app should automatically substitute "in my opinion, based on an examination, the patient is unfit to work"
  - Fitness: totally unfit, or fit for less strenuous duties
  - Exact sick-leave period: start and end dates
  - Date of issue, signature, and a block-letter name next to the signature
  - Unused options must be removed rather than left on the form (Rule 16(3)).
- **Signature.** Rule 16(2), Rule 15 and BCEA s23(2) all require a signature without naming a type. These are rules made by the HPCSA under s49 of the Health Professions Act and gazetted, plus an Act of Parliament, so they arguably count as a "law" under ECTA s13(1). On that reading only an AES satisfies the signature requirement for an electronic certificate.
  - Lowest-risk design: sign with an SAAA-accredited AES (see section 2 for providers) and deliver the signed PDF in-app.
  - Fallback: a PDF carrying a drawn or image signature is commonly accepted by employers. It is legally contestable, though, and an employer may reject it.
  - No court decision or HPCSA ruling on AES for sick notes was found. This is legal interpretation, not settled law.
- **Telehealth sick notes.** These are permissible in principle: no rule prohibits them, and BCEA is silent on the consultation mode. However:
  - (a) a real, documented consultation must occur; a form or questionnaire alone is not enough.
  - (b) the Rule 16(1)(e) basis must be stated honestly. For a video consult it will usually be "information received from the patient" plus whatever the practitioner observed on video.
  - (c) the "date and time of examination" must be the actual teleconsultation time.
  - The app should never generate a certificate from a patient-initiated request without a clinician encounter record.
- **Spine-practice relevance.** Post-operative and post-procedure certificates are usually based on personal examination and surgery. Certificates for longer periods should still state the exact period, not "until further notice". The app should support a "fit for light duties" option, since Rule 16(1)(g) contemplates it.
- **Fraud controls (best practice, not legally required):**
  - Give each certificate a unique serial number.
  - Add a QR code or verification URL to a practice-hosted page that confirms authenticity, issue date, practitioner and period. It should **not** show the diagnosis, so confidentiality is preserved.
  - Lock the document after signing (AES gives tamper evidence).
  - Display the HPCSA registration number prominently so employers can check the HPCSA register.
  - Log all issued certificates against the encounter.

### Gaps
- No HPCSA, Medical and Dental Board or Department of Employment and Labour guidance was found that addresses electronically signed or app-delivered sick notes, or AES versus ordinary e-signature for them.
- No case law was found on whether an e-signed sick note satisfies BCEA s23(2) or Rule 16(2).
- The official gazetted BCEA s23 text was not fetched directly (SAFLII returned 403); the quotes come from Acts Online excerpts.
- No evidence was found of an industry-standard sick-note verification registry in South Africa.

## 2. Prescriptions (Medicines Act s22A and General Regulation 33; Schedule 5/6; AES and SAAA; SAPC; current practice; 2025–2026 changes)

### Takeaway
General Regulation 33 (GN R859 of 25 Aug 2017) expressly allows electronic prescriptions. They must be "prepared with an electronic agent" and signed "with an advanced electronic signature as per section 13" of ECTA. A PDF carrying a drawn or typed signature is not a lawful electronic prescription. A July 2025 Medical and Dental Board notice reportedly reinforced the AES requirement.

For Schedules 5–8, the HPCSA Ethical Rules still say something different. Rule 17(2), unchanged as at 2025/26, requires **handwritten** prescriptions "under his or her personal and original signature". There is therefore a live conflict for the opioids and other scheduled drugs a spine practice prescribes. The conservative design is AES e-scripts for Schedules 0–4, and handwritten wet-ink originals for S5/S6 until the HPCSA aligns Rule 17 or clarifies it.

### Cited Findings
**Regulation 33 (General Regulations, GN 859, GG 41064, 25 Aug 2017): primary text**
- 33(1): every prescription shall be "(a) written in legible print; (b) hand or typewritten; or (c) prepared with an electronic agent as defined by and in compliance with the Electronic Communications and Transactions Act, 2002".
- 33(2): a prescription shall be signed "(a) in person; or (b) in the case of a prescription prepared in accordance with subregulation (1)(c), with an advanced electronic signature as per section 13 of the Electronic Communications and Transactions Act … by an authorised prescriber".
- 33(3): a prescription "shall at least state":
  - (a) the prescriber's name, qualification, registration number with the relevant statutory health council, and address
  - (b) the **name, identification number and address** of the patient (or of the parent or guardian for a neonate)
  - (c) the date of issue
  - (d) the approved or proprietary name of the medicine
  - (e) the dosage form
  - (f) the strength and the quantity to be supplied. For a Schedule 6 substance, "the quantity to be supplied shall be expressed in figures as well as in words"; if the prescriber omitted either, the pharmacist may insert it after confirming with the prescriber
  - (g) the dosage instructions and frequency
  - (h) the **age and gender** of the patient
  - (i) the number of times the prescription may be repeated
- 33(4): "The pharmacist who dispenses a prescription shall verify the authenticity of all prescriptions so dispensed."
- 33(5): "In the event of a prescription transmitted electronically by means other than an electronic agent … by fax or communicated verbally a permanent copy of the prescription shall be made for record purposes."
- 33(6): "A verbal prescription shall be followed by the signed prescription as per subregulation (2) within 7 working days."
- 33(7): "The prescriber shall keep records of the diagnosis relevant to the prescription and where the patient consents, indicate the diagnosis or the relevant diagnostic code on the prescription."
- Source: [GN R859 of 2017, GG 41064](https://www.gov.za/sites/default/files/gcis_document/201708/41064gon859.pdf)
- Reg 35(1): the dispensing premises may keep the prescription book or permanent record for Schedules 1–6 "in hard copy or electronically". — [GN R859 of 2017](https://www.gov.za/sites/default/files/gcis_document/201708/41064gon859.pdf)

**HPCSA Ethical Rule 17: current text**
- 17(1): for Schedules 1–4, the practitioner may issue "typewritten, handwritten, computer-generated, pre-typed, pre-printed or standardized prescriptions … subject thereto that such prescriptions may be issued only under his or her personal and original signature".
- 17(2): "A practitioner … shall issue **handwritten** prescriptions for medicine scheduled in Schedules 5, 6, 7 and 8 … under his or her personal and original signature."
- This text is unchanged in the consolidated rules on the HPCSA website, which list amendments up to the 2023 Board Notice. — [HPCSA consolidated Ethical Rules](https://www.hpcsa.co.za/api/website/img/1737019321843_ETHICAL_RULES_OF_CONDUCT_FOR_REGISTERED_HEALTH_PRACTITIONERS.pdf)
- Rule 4(3): "A practitioner shall not use prescription forms or envelopes on which the name or address of a pharmacist is printed." — [HPCSA consolidated Ethical Rules](https://www.hpcsa.co.za/api/website/img/1737019321843_ETHICAL_RULES_OF_CONDUCT_FOR_REGISTERED_HEALTH_PRACTITIONERS.pdf)

**Schedule 5/6 statutory rules (Medicines Act s22A(6), as summarised by the PSSA)**
- Schedule 6 prescriptions "may not be repeated", so a new prescription is needed each month (s22A(6)(i)).
- A Schedule 6 substance may only be sold if the course of treatment does not exceed 30 consecutive days (s22A(6)(o)).
- In an emergency, a pharmacist may supply S5/S6 for up to 48 hours on the verbal instruction of a prescriber known to the pharmacist. A written prescription must follow within 72 hours (s22A(6)(k)).
- Verbal prescriptions must be confirmed by a prescription within 7 days (s22A(6)(b)) and are limited to 7 days' treatment (s22A(6)(c)).
- Source: [PSSA letter to SAPC Registrar, 19 May 2020](https://docs.mymembership.co.za/docmanager/3c53e82b-24f2-49e1-b997-5a35803be10a/00150090.pdf)
- During COVID, prescribers lacked AES systems and faxed or emailed S5/S6 scripts. The PSSA described this as a problem under "Regulation 33(2)(a) … signing a prescription in person in the absence of an electronic signature as defined in Regulation 33(2)(b)" and asked the SAPC for temporary guidelines. Its proposed guidelines included: verify with the prescriber, known patients only, stable patients for more than 6 months, transcribe and sign the copy, and obtain the original after the State of Disaster. The arrangement was temporary and lockdown-specific. — [PSSA, 19 May 2020](https://docs.mymembership.co.za/docmanager/3c53e82b-24f2-49e1-b997-5a35803be10a/00150090.pdf)

**SAPC / pharmacy-side rules**
- The SAPC Good Pharmacy Practice (GPP) rules require that:
  - (i) the pharmacist verifies the authenticity of all electronic prescriptions
  - (ii) a permanent copy is recorded and filed
  - (iii) "all electronic prescriptions must be followed by the original prescription within seven working days"
  - for S5 and S6, "the pharmacist must be involved in the dispensing process"
  - This is the 2004 consolidated GPP, read as a search excerpt only. It predates Reg 33 (2017) and may have been superseded or reinterpreted. — [SAPC GPP Manual (2004 consolidated)](https://pharmcouncil.co.za/media/default/documents/Good_Pharmacy_Practice_(2004)_Consolidated.pdf)
- A 2024 *Health SA Gesondheid* article likewise states that an e-prescription must be followed by the original within seven working days (search excerpt). — [Health SA, 2024](https://scielo.org.za/scielo.php?script=sci_arttext&pid=S2071-97362024000100120)
- Contrary vendor view (EMGuidance, pharmacist-authored, 28 Feb 2025):
  - A script generated by an ECTA "electronic agent" and signed with an AES is a valid prescription, distinct from paper with wet ink.
  - The claim that S5/S6 scripts "must be sent from the doctor's office" is "not the law".
  - Accepting WhatsApp or email scripts, even for Schedule 4 and below, is "deeply concerning and non-compliant" because they can be altered or dispensed several times.
  - The PSSA is pushing for enforcement.
  - An AES is not visible on the page; EMGuidance's platform shows a TrustFactory seal.
  - Source: [EMGuidance blog](https://info.emguidance.com/emguidance-blog/dispelling-the-myths-electronic-prescribing-in-south-africa-clarity-compliance-and-patient-safety)
- An academic source (2025) says e-prescribing "remains inconsistently implemented in South Africa due to the absence of a national regulatory framework". — [Health Policy and Planning 2025, 40(10)](https://academic.oup.com/heapol/advance-article-pdf/doi/10.1093/heapol/czaf062/64216680/czaf062.pdf) (search excerpt)

**2025 Medical and Dental Board notice**
- An Altron Security article (11 Jul 2025) reports that the MDB "issued a notice to all registered practitioners" in early July 2025. Per the article, prescriptions, paper or electronic, must meet Reg 33, and electronic prescriptions "are only legally valid if signed using an Advanced Electronic Signature (AES)" under Reg 33(2)(b) and ECTA s13. It warns that pharmacies may refuse to dispense without one. This is a vendor source; the MDB notice itself was not found. — [Altron Security, 11 Jul 2025](https://security.altron.com/latest-thinking/signing-scripts-why-advanced-electronic-signatures-are-now-essential-for-medical-practitioners)

**SAAA-accredited AES providers (the "Authority" under ECTA s37)**
- The SAAA's own list has three providers:
  - (1) **Altron Security** (website lawtrust.co.za), "SAAA accredited Advanced Electronic Signatures"
  - (2) **TrustFactory Pty Ltd**
  - (3) **Impression Signatures (Pty) Ltd**, "Cloud-based Advanced Electronic Signatures (AES)"
  - The page shows no accreditation dates; its footer reads ©2025. — [SAAA](https://saaa.gov.za/accreditated-authentication-product-service-providers/)
- LAWtrust describes itself as the first accredited authentication service provider in South Africa. — [LAWtrust](https://www.lawtrust.co.za/)
- Older lists (2019 DPSA) name LAWtrust and the SA Post Office, so third-party lists are outdated or inconsistent. — [DPSA e-Signature Guidelines Appendices, Feb 2019](https://www.dpsa.gov.za/dpsa2g/documents/egov/2019/Electronic%20Signature%20Guidelines%20Appendices%20final.pdf)

**HPCSA telehealth rules on e-prescribing (Booklet 10, Dec 2021)**
- 5.5(a)–(b): a documented evaluation and history are required "before providing treatment, including issuing prescriptions, electronically or otherwise"; prescribing "based solely on an online questionnaire" is not an acceptable standard of care.
- 5.5(c): express informed consent is needed when prescribing via telehealth.
- 5.8(f): "Electronic transmissions, (e.g., email, prescriptions and laboratory results) must be secure within existing technology (e.g., password protected, encrypted electronic prescriptions or other reliable authentication techniques)."
- Source: [HPCSA Booklet 10](https://www.hpcsa-blogs.co.za/wp-content/uploads/2022/08/Booklet-10_Telehealth__Dec_2021_.pdf)

**Market platforms**
- CompuGroup Medical SA's "Advanced eScripts" / ICANSCRIPT claims to issue "advanced electronic prescriptions for any schedule of medicine". It says it sends scripts in real time to a pharmacy network for delivery or collection and relays dispensing records back. It names no AES provider; its "only legally valid e-script" claims are unverified marketing (page © 2026). — [CGM](https://www.cgm.com/zaf_en/products/advanced-e-scripts-1.html)
- EMGuidance Script uses AES with a TrustFactory seal. — [EMGuidance](https://info.emguidance.com/emguidance-blog/dispelling-the-myths-electronic-prescribing-in-south-africa-clarity-compliance-and-patient-safety)

### Inferences
- **The law versus the HPCSA rule.** Reg 33 is ministerial subordinate legislation under the Medicines Act and permits AES e-scripts for all schedules. HPCSA Rule 17(2) is an ethical rule, and breaching it is grounds for discipline (Rule 2(1)). It still demands handwritten S5–S8 scripts, and even S1–S4 require a "personal and original signature".
  - An AES-signed S5/S6 e-script is therefore probably *lawful* under the Medicines Act. It still carries *HPCSA disciplinary risk* until Rule 17 is amended or the HPCSA or MDB clarifies.
  - The July 2025 MDB notice, as reported, endorses AES for e-scripts, which suggests the HPCSA accepts AES as a "personal and original signature" for S1–S4. Whether it extends that to S5/S6 is unconfirmed.
  - Recommendation: get written confirmation from the HPCSA/MDB, or advice from the practice's indemnity insurer (MPS/EthiQal), before e-issuing S5/S6 scripts.
- **What the app must do for e-scripts (Schedules 0–4, and S5/S6 if the practice accepts the risk):**
  - (a) Generate the script through an "electronic agent", i.e. software, and have the prescriber apply an **AES from an SAAA-accredited provider** (Altron/LAWtrust, TrustFactory or Impression Signatures). A drawn, typed or image signature does not comply with Reg 33(2)(b).
  - (b) Hard-require every Reg 33(3) field:
    - prescriber: name, qualification, HPCSA registration number, address
    - patient: name, **SA ID or passport number**, address, **age and gender**
    - date of issue
    - medicine: approved or proprietary name, dosage form, strength, quantity, dosing instructions and frequency
    - number of repeats
  - (c) Schedule 6: quantity in figures **and** words, no repeats allowed, maximum 30 days' supply.
  - (d) Include the diagnosis or ICD-10 code only with recorded patient consent (Reg 33(7)).
  - (e) Deliver as a locked, AES-signed PDF or data message so the pharmacist can validate the signature (Reg 33(4) authenticity check), ideally pushed directly to the patient's chosen pharmacy or through an accredited e-script network.
  - (f) Do not print or pre-select a named pharmacy on the script (Rule 4(3)). The patient must choose the pharmacy freely.
  - (g) Log the encounter that justified the script (Booklet 10 5.5).
- **What the app must not do:** send prescriptions as unsigned or image-signed PDFs over WhatsApp or email and treat them as originals. A scanned wet-ink script transmitted electronically is only a copy (Reg 33(5) "permanent copy"). Under the older GPP rule, pharmacies may require the original within 7 working days.
- **Spine-practice impact.** Post-operative analgesia often includes Schedule 5/6 agents (opioids and others). Until the HPCSA position is clarified, the safest workflow is:
  - the app notifies the patient that the script is ready
  - a handwritten, wet-signed original is collected from the rooms or couriered to the pharmacy
  - the app records dispatch
- Check the current SAHPRA scheduling of specific agents (pregabalin, tramadol, codeine combinations, tapentadol and others). This research did not verify it.

### Gaps
- The MDB notice of July 2025 itself was not found; its text and exact scope (especially S5/S6) are unknown.
- No current (2017 or later) SAPC rule or circular was found on accepting AES e-scripts, or on whether the "original within 7 working days" GPP requirement still applies to AES-signed e-scripts. The current GPP edition was not fetched.
- No HPCSA statement was found reconciling Rule 17(2) with Reg 33(2)(b).
- The Medicines Act s22A text was not read directly; the S5/S6 rules are taken from the PSSA's citation of s22A(6). The Schedule 5 repeat limits were not verified.
- No reliable source was found on the Healthbridge or MediKredit e-script products or on how widely pharmacies accept AES e-scripts in 2026.
- No 2026-specific change to e-prescribing law was found.

## 3. E-signatures for consent and intake forms (ECTA s13; HPCSA Booklet 4; National Health Act s6–8; capture best practice)

### Takeaway
No statute requires surgical or general treatment consent to be *signed*, apart from specific statutes on sterilisation, termination of pregnancy and organ removal, so ECTA s13(1)'s AES requirement is not triggered. An ordinary electronic signature (drawn, typed or click-to-accept) is legally effective under ECTA s13(2)/(3) if it reliably identifies the signer and shows their approval.

What matters legally is the informed-consent *process* under NHA s6–7 and HPCSA Booklet 4. Booklet 4 expects **written** consent for complex or significant-risk procedures, which covers spine surgery. It also states that a signed form alone is not proof of informed consent. The consent discussion must be led by the treating surgeon.

### Cited Findings
**ECTA**
- s13(2): an electronic signature "is not without legal force" merely because it is electronic.
- s13(3): where *parties* require a signature but have not agreed a type, the requirement is met if a method identifies the person and indicates their approval, and the method is as reliable as appropriate in the circumstances.
- s13(1): an AES is needed only where *the law* requires a signature without specifying a type.
- s15(4): a data message is admissible and is rebuttable proof of the facts in it (*Absa v Le Roux* 2014 (1) SA 475 (WCC)).
- Source: [Singh, *Obiter* 2024](https://scielo.org.za/scielo.php?script=sci_arttext&pid=S1682-58532024000100003)
- Case law on ordinary e-signatures:
  - *Spring Forest Trading 599 CC v Wilberry* 2015 (2) SA 118 (SCA): typed names at the foot of emails were a valid electronic signature under s13(3).
  - *Borcherds v Duxbury* 2021 (1) SA 410 (ECP): an e-signed agreement was valid because the signature was applied with intent to be bound.
  - *Global & Local Investments Advisors v Fouché* 2021 (1) SA 371 (SCA): where a mandate required a signature and did not mention e-signatures, an emailed name did not suffice. The article advises agreeing e-signing methods expressly.
  - *Massbuild v Tikon* (2020): an e-signed suretyship was invalid without an AES, because statute requires a signature.
  - Source: [Singh, *Obiter* 2024](https://scielo.org.za/scielo.php?script=sci_arttext&pid=S1682-58532024000100003)

**National Health Act 61 of 2003**
- s7(1): a health service may not be provided without the user's informed consent, subject to exceptions (mandated person, law or court order, public-health risk, emergency).
- s7(2): "A health care provider must take all reasonable steps to obtain the user's informed consent."
- s7(3): informed consent is "consent for the provision of a specified health service given by a person with legal capacity to do so" who has been informed as contemplated in s6.
- Source: [Acts Online, NHA s7](https://www.acts.co.za/national-health/7__consent_of_user) (search excerpt)
- s8: someone consenting on a user's behalf must consult the user if possible. A user who lacks legal capacity must still be informed per s6. — [Acts Online, NHA s8](https://www.acts.co.za/national-health/8__participation_in_decisions) (search excerpt)
- s6, as summarised in Booklet 4: the patient must be told their health status, the range of diagnostic procedures and treatment options, the "benefits, risks, costs and consequences generally associated with each option", and their right to refuse together with the implications of refusing. — [HPCSA Booklet 4, rev. Dec 2021](https://www.sada.co.za/sites/default/files/content-files/HPCSA/HPCSA%20Ethical%20Guidelines/Booklet_4_Informed_Consent_vDec_2021.pdf)

**HPCSA Booklet 4, "Seeking patients' informed consent" (rev. Dec 2021; still the current version per the HPCSA's June 2025 list)**
- 12.1: "Patients can indicate their informed consent either recorded or in writing."
- 12.3: "Except in an emergency … healthcare practitioners should obtain **written consent**" where:
  - "the treatment or procedure is complex or involves significant risks and/or side effects"
  - clinical care is not the primary purpose
  - there are significant employment, social or personal consequences
  - the treatment is part of research
- 12.4: the practitioner "must use the patient's formal health records or the consent form to detail the key elements of the discussion … including the nature of information provided, specific requests by the patient, and details of the scope of the consent given".
- 15.1: "A signed consent form is not sufficient evidence that a patient has given, or still gives, informed consent." Consent must be reviewed close to the time of treatment, especially after a time lapse, a change in condition or new information.
- 14: consent "must at all times be expressed and not implied".
- 3.1.3: the information patients should get includes:
  - diagnosis, prognosis and uncertainties
  - options, including no treatment
  - the purpose and details of the procedure, including pain relief
  - benefits and probability of success
  - serious or frequent risks
  - whether the treatment is experimental
  - monitoring
  - the name of the responsible practitioner and senior team members
  - student involvement and the right to refuse it
  - the right to change one's mind and to a second opinion
  - costs
- 3.3.2: "material risk" test from SA courts. A risk is material if a reasonable person in the patient's position would attach significance to it, or if the practitioner should reasonably know this patient would.
- 3.4.2.8: obtaining consent "belongs exclusively with the primary practitioner and should not be delegated". This conflicts internally with 4.1, which allows delegation to a suitably trained person who knows the procedure and its risks, while the practitioner stays responsible (4.2).
- 3.4.2.10: consent is invalid if given under duress or while impaired, e.g. by "premedication in the theatre".
- 17: patients must be told about ICD-10 disclosure to medical schemes, and their consent obtained. "It is strongly suggested that written consent be procured."
- Source: [HPCSA Booklet 4](https://www.sada.co.za/sites/default/files/content-files/HPCSA/HPCSA%20Ethical%20Guidelines/Booklet_4_Informed_Consent_vDec_2021.pdf); currency: [HPCSA updated-guidelines page, 13 Jun 2025](https://www.hpcsa-blogs.co.za/new-and-updated-ethical-guidelines/)
- Children (Booklet 4 8.5.3, citing Children's Act 38 of 2005 s129):
  - 12+ with sufficient maturity can consent to medical treatment.
  - Consent to a **surgical operation** at 12+ requires maturity *and* that the child "is duly assisted by his or her parent or guardian" (s129(3)).
  - Under 12, or lacking maturity: a parent or guardian consents (s129(4)–(5)).
  - Source: [HPCSA Booklet 4](https://www.sada.co.za/sites/default/files/content-files/HPCSA/HPCSA%20Ethical%20Guidelines/Booklet_4_Informed_Consent_vDec_2021.pdf)

**Telehealth consent (Booklet 10 5.7)**
- Consent for telehealth "can be obtained in writing or recorded orally". The documentation should include:
  - (i) the identities of the patient and practitioner
  - (ii) agreement that the practitioner decides whether a condition is suitable for telehealth, with a face-to-face consultation if there is no consensus
  - (iii) the practitioner's practice number
  - (iv) the types of transmissions consented to ("prescriptions, refills, appointment scheduling, patient education etc.")
  - (v) the security measures, e.g. encryption, passwords, authentication
  - (vi) material confidentiality risks
  - (vii) secure storage of recordings
  - (viii) encryption of stored information
  - (ix) express consent to transmit information to other practitioners or third parties
- 5.7(c): the patient must be told who will access their information, the purpose, the **cost**, and the implications.
- 5.7(e): a copy goes into the record and a duplicate to the patient when required.
- 5.7(f): in video consults, the patient must be told who else is present and must consent.
- 5.6(c): no advice or treatment by telehealth without informed consent, "orally recorded, or written", for both the treatment and the use of the technology.
- Source: [HPCSA Booklet 10](https://www.hpcsa-blogs.co.za/wp-content/uploads/2022/08/Booklet-10_Telehealth__Dec_2021_.pdf)

### Inferences
- **Validity of in-app drawn or typed signatures:**
  - Intake forms, general treatment and surgical consent: no statute requires a signature, so ECTA s13(1) does not apply. An ordinary e-signature is valid if the method identifies the signer and shows approval reliably (s13(3), *Spring Forest*). To avoid a *Fouché*-type dispute, the practice's terms and the consent screen should state expressly that the patient agrees to sign electronically.
  - Sterilisation, termination of pregnancy and organ-donation forms (not typical for spine surgery): check the specific statute. Where a signature is statutorily required, an AES may be needed.
- **The app supports consent; it does not replace the consent discussion.** For spine surgery, which is complex and carries significant risk, Booklet 4 12.3 expects written consent and 12.4 a record of what was discussed. The app should:
  - (a) present the procedure-specific information leaflet (risks, alternatives, costs, surgeon name) in plain language
  - (b) record that the surgeon held the discussion, including date and time, the risks discussed and the patient's questions; the surgeon's attestation should ideally be separately signed
  - (c) capture the patient's signature, giving time to reflect, and not on the day of surgery after premedication
  - (d) prompt re-confirmation close to surgery (Booklet 4 15.1)
  - (e) allow withdrawal of consent
  - (f) handle minors: a 12–17-year-old needs parent or guardian co-assistance for surgery; under 12, the parent or guardian signs
  - (g) capture a separate ICD-10 / medical-scheme disclosure consent (Booklet 4 s17)
  - (h) capture a separate telehealth consent covering the Booklet 10 5.7(b) items, including "types of transmissions" such as prescriptions, refills, scheduling and education via the app
- **Capture best practice.** These are inferences from ECTA s13(3) reliability, s15 evidential weight and the s38 AES attributes; no SA medical-specific standard was found. Record:
  - signer identity verification: a logged-in, verified account, a one-time PIN to the registered mobile number, and an ID number match
  - the exact document version shown, plus a cryptographic hash (e.g. SHA-256) of the final signed PDF
  - a server-side UTC timestamp, with a trusted timestamping authority if possible
  - device, IP and app version
  - the signature image or typed name, plus an explicit "I agree / I consent" action
  - audit trail events: viewed, scrolled, signed, sent
  - a locked PDF with an embedded audit certificate
  - a copy to the patient (Booklet 10 5.7(e))
  - For surgeon or practitioner signatures on clinical documents (sick notes, scripts), use AES. For patient signatures on consent and intake forms, an ordinary e-signature with this audit trail is adequate.

### Gaps
- No SA case law or HPCSA guidance was found on e-signed medical consent forms specifically.
- The verbatim NHA s6 text was not retrieved; the content is taken from Booklet 4's summary.
- No SA standard (SABS/SANS, Department of Health) was found for e-consent audit trails.
- Booklet 4 is internally inconsistent on delegating consent (3.4.2.8 vs 4.1).

## 4. Telehealth and electronic communication (Booklet 10 latest version; prior relationship; WhatsApp/instant messaging; clinical advice by message; record-keeping)

### Takeaway
HPCSA Booklet 10 (revised December 2021) is still the operative telehealth guideline as at December 2026; it was not part of the 2025 update round. Its main positions:
- A prior practitioner-patient relationship is "desirable" but "not a compulsory requirement".
- No practitioner may practise exclusively by telehealth.
- Using social media platforms for telehealth "is not desirable"; Booklet 10's definition of social media expressly names WhatsApp.
- All electronic patient communications must be filed in the medical record.

The March 2025 revision of Booklet 16 (Social Media) restates the no-interaction-via-social-media position. Together these strongly favour a secure in-app messaging channel over WhatsApp.

### Cited Findings
**Version and currency**
- Booklet 10 is titled "General Ethical Guidelines for Good Practice in Telehealth, Booklet No 10, Revised: December 2021". — [HPCSA Booklet 10](https://www.hpcsa-blogs.co.za/wp-content/uploads/2022/08/Booklet-10_Telehealth__Dec_2021_.pdf)
- The HPCSA's 13 June 2025 "New and Updated Ethical Guidelines" page lists updated Booklets 8, 11 and 16 (all March 2025). Booklet 10 is still linked as "Dec 2021 v2". — [HPCSA, 13 Jun 2025](https://www.hpcsa-blogs.co.za/new-and-updated-ethical-guidelines/)

**Prior relationship and scope**
- 3.7: "It is desirable that the practitioner shall have established professional relationship with their patient before Telehealth services can be considered, although, this is not a compulsory requirement, depending on existing conditions."
- 3.8: "No practitioner may exclusively render professional services through Telehealth."
- 4.1(a): routine telehealth "should preferably be practised" where a relationship exists. Where none exists, practitioners "may still consult using Telehealth provided such consultations are done in the best clinical interest of patients".
- 4.1(b): telehealth is an "adjunct to normal medical practice".
- 5.2(a): the relationship is established "when the practitioner agrees to treat the patient and the patient provides informed consent to be treated".
- Before the December 2021 revision, the HPCSA advised that telehealth should occur only where a relationship was already established. — [SAFPJ primary-care telehealth guide](https://safpj.co.za/index.php/safpj/article/view/5533/7413) (search excerpt)
- Source for the Booklet 10 clauses: [HPCSA Booklet 10](https://www.hpcsa-blogs.co.za/wp-content/uploads/2022/08/Booklet-10_Telehealth__Dec_2021_.pdf)

**Definitions and platforms**
- "Telehealth" covers "electronic telecommunications, information technology or other electronic means" between two separated locations.
- "Asynchronous" transmission includes "transmission of patient information via email".
- 3.2 lists acceptable ICT, including "cellular phones, telephone, Skype, Teams, Goole [sic] meet or any similar virtual technology".
- "Social media" is defined to include "social networks (e.g., Facebook, Twitter, **WhatsApp**, Tik Tok and LinkedIn)" and blogs "including email, SMS".
- Source: [HPCSA Booklet 10](https://www.hpcsa-blogs.co.za/wp-content/uploads/2022/08/Booklet-10_Telehealth__Dec_2021_.pdf)
- 3.4: "The usage of social media platforms for the purpose of Telehealth is not desirable. Health practitioners are advised not to interact with patients via social media platforms." — [HPCSA Booklet 10](https://www.hpcsa-blogs.co.za/wp-content/uploads/2022/08/Booklet-10_Telehealth__Dec_2021_.pdf)

**Booklet 16, Social Media (rev. March 2025)**
- 3.1: social media covers "any online tools and electronic communication platforms that are used for **private messaging**, social networking, sharing content".
- 7.2: "It is advised that no interaction with patients via social media platforms".
- 7.5 and 7.7: patients who seek care over social media should be "directed to an appropriate healthcare establishment" or "formal health establishment" except in emergencies.
- 7.8: if a patient persists, a record or log of all contacts may be kept.
- 7.9–7.10: advice to people with no professional relationship is discouraged; any online advice must be "evidence based, scientifically sound and generic", with the recipient directed to consult in person.
- 6.5: **written informed consent** is needed before publishing patient information or photographs on any public platform, whether or not the patient is identifiable.
- 8.4(a): avoid taking photographs during surgery.
- Source: [HPCSA Booklet 16, March 2025](https://www.hpcsa-blogs.co.za/wp-content/uploads/2025/06/Booklet-16-Guidelines-on-Social-Media_March-2025-FINAL.pdf)

**Standards for clinical advice and treatment remotely (Booklet 10)**
- Practitioners are "held to the same standards of professional practice" as in face-to-face care (5.1(d)).
- 5.5(a)–(b): a documented evaluation is needed before treatment; a questionnaire alone is not enough.
- 5.6(c): informed consent (oral recorded or written) for treatment and for the technology.
- 5.6(d): verify the patient's identity and the patient's **location**.
- 5.1(c): cross-border practitioners serving SA patients must also be HPCSA-registered.
- 4.3(d): "The emergency instructions should be in writing and appropriate to the services being rendered via Telehealth platforms."
- 5.4: factors for choosing remote over face-to-face consultation (need to examine, prior knowledge, history).
- 5.3(d)–(e): practitioners may charge consultation fees for telehealth; the HPCSA "strongly cautions against … over-servicing and perverse incentives".
- Source: [HPCSA Booklet 10](https://www.hpcsa-blogs.co.za/wp-content/uploads/2022/08/Booklet-10_Telehealth__Dec_2021_.pdf)

**Record-keeping of communications (Booklet 10)**
- 5.8(g): "All patient-practitioner electronic communications must be stored and filed in the patient's medical record file in line with traditional record-keeping policies and procedures."
- 5.9.1(b): records "should consist of copies of all patient-related electronic communications", including patient-practitioner communications, prescriptions, laboratory and test results, evaluations and consultations, instructions, and records of informed consent to treatment and to the use of telehealth.
- 5.3(a)–(b): both the practitioner in charge and any consulting practitioner keep detailed records.
- 5.8(e): practices need telehealth policies covering confidentiality, non-clinical staff handling information, **hours of operation**, the types of transactions permitted electronically, the patient identifiers required in communications, archiving and quality oversight.
- 5.9.3(f): security means privacy (who can access), authenticity (who sent it) and integrity (whether it was altered).
- 5.9.4(e): comply with the ECTA data-message requirements.
- Source: [HPCSA Booklet 10](https://www.hpcsa-blogs.co.za/wp-content/uploads/2022/08/Booklet-10_Telehealth__Dec_2021_.pdf)

### Inferences
- **Messaging channel.** A secure, authenticated, encrypted in-app messaging module matches HPCSA expectations much better than WhatsApp. The HPCSA classes WhatsApp, and arguably SMS and email, as "social media" and calls its use for telehealth "not desirable". In-app messages must be exportable or filed into the clinical record, e.g. the practice's practice-management or EHR system (5.8(g)).
- **App design for clinical messaging:**
  - (a) Show an auto-message and banner stating hours of operation, expected response times and that the channel is not for emergencies, with emergency instructions in writing (4.3(d)).
  - (b) Triage: route clinical questions to a clinician; non-clinical staff handle only admin (5.8(e)(ii)).
  - (c) Record which clinician answered, with timestamps, as audit metadata.
  - (d) Give advice by message only to existing patients after an evaluation. Flag for face-to-face review where examination is needed; for spine patients this includes neurological red flags such as new weakness, bladder or bowel symptoms and wound concerns.
  - (e) Obtain a telehealth consent at onboarding covering messaging, video, e-scripts, refills, scheduling and education (5.7(b)(iv)).
  - (f) Verify patient identity and capture the patient's location at the start of a video consult (5.6(d)).
  - (g) Patients will upload photos (wounds, imaging); these must be stored in the record and must not reach staff's personal phones.
  - (h) Disclose fees for telehealth or message consultations up front (5.7(c)).
- **Prior relationship.** It is not mandatory. For a surgical practice the app will mostly serve existing patients, and the safe default is to restrict clinical messaging and teleconsults to registered patients with a prior in-person encounter. New-patient remote consults should be allowed only for triage or booking.
- **Booklet 10 is five years old and pre-dates current messaging practice.** Expect the HPCSA to revise it. The report should flag it as the current but dated position.

### Gaps
- No standalone HPCSA statement specifically on WhatsApp clinical messaging was found beyond the definitions in Booklets 10 and 16.
- No HPCSA guidance was found on response-time obligations or on whether billing for asynchronous messages is permitted, beyond the 5.3(d) consultation-fee clause.
- No 2026 revision or draft of Booklet 10 was found.

## 5. Reminders/SMS/marketing (POPIA s69, Consumer Protection Act)

### Takeaway
POPIA s69 restricts electronic **direct marketing**, meaning messages promoting or offering goods or services, to people who consented (Form 4 or substantially similar) or to existing "customers" for the practice's own similar services, with an opt-out each time. Pure service messages such as appointment reminders, pre-op instructions and results-ready notices are not "direct marketing" on the statutory definition. They become marketing if they promote services.

The CPA adds two things. Regulation R293 sets prohibited contact times. The **CPA Amendment Regulations, effective 15 April 2026**, put the National Consumer Commission's opt-out registry into operation: direct marketers must register annually and cleanse their lists monthly.

### Cited Findings
**POPIA s69**
- s69(1): "The processing of personal information of a data subject for the purpose of direct marketing by means of any form of electronic communication, including automatic calling machines, facsimile machines, SMSs or e-mail is prohibited unless the data subject (a) has given his, her or its consent…; or (b) is, subject to subsection (3), a customer of the responsible party."
- s69(2): a non-customer may be approached "only once in order to request the consent", "in the prescribed manner and form".
- s69(3): customer marketing is allowed only if (a) the contact details were obtained "in the context of the sale of a product or service", (b) it is for the responsible party's "own similar products or services", and (c) the customer had a reasonable, free opportunity to object at collection and on every later message.
- Source: [Information Regulator Guidance Note on Direct Marketing](https://inforegulator.org.za/wp-content/uploads/2020/07/GUIDANCE-NOTE-ON-DIRECT-MARKETING-IN-TERMS-OF-THE-PROTECTION-OF-PERSONAL-INFORMATION-ACT-4-OF-2013-POPIA.pdf); [POPIA s69](https://popia.co.za/section-69-direct-marketing-by-means-of-unsolicited-electronic-communications/)
- Definition: "direct marketing" means approaching a data subject "for the direct or indirect purpose of (a) promoting or offering to supply, in the ordinary course of business, any goods or services to the data subject; or (b) requesting the data subject to make a donation". — [IR Guidance Note](https://inforegulator.org.za/wp-content/uploads/2020/07/GUIDANCE-NOTE-ON-DIRECT-MARKETING-IN-TERMS-OF-THE-PROTECTION-OF-PERSONAL-INFORMATION-ACT-4-OF-2013-POPIA.pdf)
- s69(4): every direct-marketing message must contain the sender's identity and an address or contact details for opting out. — [POPIA s69](https://popia.co.za/section-69-direct-marketing-by-means-of-unsolicited-electronic-communications/)
- Guidance Note detail:
  - The first message to a non-customer must be the consent request, using **Form 4** "or in any form which is substantially similar". The form specifies the goods or services to be marketed and lets the person choose the channel.
  - An electronic Form 4 with "I give my consent / I do not give my consent" is acceptable.
  - Telephone consent requests must be read out and recorded.
  - The responsible party bears the onus of proving consent (s11(2)(a)).
  - Consent can be withdrawn at any time.
  - Source: [IR Guidance Note](https://inforegulator.org.za/wp-content/uploads/2020/07/GUIDANCE-NOTE-ON-DIRECT-MARKETING-IN-TERMS-OF-THE-PROTECTION-OF-PERSONAL-INFORMATION-ACT-4-OF-2013-POPIA.pdf)
- The Guidance Note was issued on 3 December 2024 and is non-binding. — [Cliffe Dekker Hofmeyr, 29 Jan 2025](https://www.cliffedekkerhofmeyr.com/en/news/publications/2025/Sectors/Technology-Communications/Technology-and-Communications-Alert-29-january-Navigating-the-Information-Regulators-guidance-note-on-direct-marketing)
- A bulk-SMS vendor says appointment reminders, payment confirmations and OTPs "are part of the service the person signed up for, and section 69 of POPIA is not aimed at them". Vendor view only. — [SimCloud](https://simcloud.co.za/blog/bulk-sms-south-africa-guide/)

**Consumer Protection Act 68 of 2008**
- Prohibited times (Notice R293 under s12(2)): no direct marketing to a consumer at home on Sundays or public holidays, on Saturdays before 09:00 or after 13:00, or on other days between 20:00 and 08:00, unless the consumer agreed otherwise. — [Acts Online, CPA R293](https://source.acts.co.za/consumer-protection-act-2008/r293_prohibited_time_for_contacting_consumers.php)
- CPA Amendment Regulations 2026 (effective 15 April 2026, issued under s120(1)(a) read with s11(6)):
  - The NCC administers the national opt-out registry.
  - Direct marketers must register using the Direct Marketer Registration Form, renew annually and pay a fee. "Marketers may not contact any consumer for purposes of direct marketing unless the marketer is registered."
  - Databases must be cleansed **monthly** against registered pre-emptive blocks.
  - Source: [Werksmans, 17 Apr 2026](https://werksmans.com/do-not-call-me-ill-call-you-south-africas-2026-cpa-amendment-regulations-operationalising-the-national-opt%E2%80%91out-regime-for-direct-marketing-and-shifting-day/)
- A draft NCC guidance note (October 2026) indicates that compliance with the voluntary DMASA registry does not satisfy the statutory obligations. (Search excerpt; draft, not final.) — [HSF Kramer](https://www.hsfkramer.com/es/notes/africa/2026-posts/draft-opt-out-registry-guidelines-for-direct-marketing-in-south-africa)

**HPCSA overlay**
- Booklet 10 6.2(d) tells practitioners to be "cognisant of rights of persons regarding unsolicited electronic communications". — [HPCSA Booklet 10](https://www.hpcsa-blogs.co.za/wp-content/uploads/2022/08/Booklet-10_Telehealth__Dec_2021_.pdf)

### Inferences
- **Classify every outbound notification type in the app:**
  - **Service / transactional (no s69 consent needed):** appointment confirmations and reminders, pre-op and post-op instructions, "your document, script or certificate is ready", results-available notices, billing or account statements, and follow-up recalls *that the treating surgeon clinically ordered for that patient*.
  - **Direct marketing (s69 consent or customer rule, plus opt-out, plus CPA rules):** newsletters, promotion of new services or procedures, events or talks, "book your annual check-up" campaigns not tied to a specific clinical instruction, and third-party offers.
  - Even under the customer exception, a patient must have had an opt-out at registration and in every marketing message.
- **App requirements:**
  - Separate notification preferences into "clinical / service" (part of care; reasonably always on) and "practice news / marketing" (default **off**, explicit opt-in with a record of consent and timestamp; Form 4-equivalent content).
  - Put the sender's identity and an opt-out in every marketing message.
  - Block marketing sends during the CPA prohibited windows.
  - If the practice does any direct marketing, it should register as a direct marketer with the NCC and cleanse its lists monthly against the registry (2026 regulations). The simplest compliant option is to send no marketing at all.
  - Do not put clinical detail in SMS or push-notification previews. A preview should read "You have a new message from Dr X's rooms", not the content. This is a confidentiality inference, not a cited rule.
- Whether the CPA applies to a medical practice's services was not verified. Most SA commentators treat the CPA as applying to private service providers unless exempted, but treat this as an assumption.

### Gaps
- No Information Regulator or HPCSA statement was found that expressly classifies healthcare appointment reminders as non-marketing; this rests on the statutory definition.
- The gazetted text of the 2026 CPA amendment regulations was not retrieved, so registration fees, penalties and the exact scope (e.g. push notifications, WhatsApp) are unknown.
- Reports of 2025 amendments to the POPIA Regulations (Form 4) were not verified.
- ECTA s45 (unsolicited commercial communications) was not researched.

## 6. HPCSA rules on advertising/canvassing and stationery that affect app content

### Takeaway
Advertising is allowed (Rule 3(1)) if it is not "unprofessional, untruthful, deceptive or misleading" and does not cause "unwarranted anxiety". **Canvassing** (drawing attention to superior skill, quality or guarantees) and **touting** (enticing with benefits or offers) are prohibited (Rule 3(2)).

The March 2025 Social Media booklet gives concrete examples that apply to an app: posting patient reviews that say the doctor is "the best" is canvassing; promoting hospitals, medicines or products for gain is prohibited; testimonials and outcome claims should be avoided. Rule 4 limits the information on "electronic stationery", which includes app-generated letterheads, certificates and scripts. Rule 5 limits practice names.

### Cited Findings
**Rule 3: advertising, canvassing, touting**
- 3(1): "A practitioner shall be allowed to advertise his or her services … Provided that the advertisement is not unprofessional, untruthful, deceptive or misleading or causes consumers unwarranted anxiety that they may be suffering from any health condition."
- 3(2): "A practitioner shall not canvass or tout or allow canvassing or touting to be done for patients on his or her behalf."
- Source: [HPCSA consolidated Ethical Rules](https://www.hpcsa.co.za/api/website/img/1737019321843_ETHICAL_RULES_OF_CONDUCT_FOR_REGISTERED_HEALTH_PRACTITIONERS.pdf)
- Definitions (Rule 1):
  - "canvassing" means conduct drawing attention, "verbally or by means of printed or **electronic media**, to one's personal qualities, superior knowledge, quality of service, professional guarantees or best practice"
  - "touting" means conduct drawing attention, likewise by electronic media, "to one's offers, guarantees or material benefits that do not fall in the categories of professional services or items, but are linked to the rendering of a professional service or designed to entice the public to the professional practice"
  - Source: [HPCSA Booklet 2](https://www.hpcsa-blogs.co.za/wp-content/uploads/2020/12/Ethics_Booklet-2.pdf)

**Booklet 16 (March 2025): examples**
- Canvassing example: a practitioner "declaring on social media or posting **patient reviews** that state he or she is 'the best health practitioner in the country'".
- Touting example: "advertising airconditioned rooms for patients' enjoyment"; practitioners may not "barter health services with social media exposure".
- 10.5: "It is not acceptable for a health practitioner to advertise, endorse or encourage the use of any hospital, medicine or health-related product and services on social media for purposes of financial gain."
- Practitioners must declare financial interests in hospitals and disclose sponsorships.
- 9.1–9.4: practitioners must not mislead about skills, experience, qualifications or services. Information must be "scientific, factual" and must not exploit the public's lack of medical knowledge. When describing interventions, risks, benefits and complications must be stated, and "the need for a proper health consultation must be made clear".
- 6.5: written consent is needed to publish case histories or photographs.
- Source: [HPCSA Booklet 16, March 2025](https://www.hpcsa-blogs.co.za/wp-content/uploads/2025/06/Booklet-16-Guidelines-on-Social-Media_March-2025-FINAL.pdf)

**Rule 4: stationery (including "electronic stationery")**
- 4(1): letterheads, account forms "and electronic stationery" may carry information "pertaining only to" the practitioner's:
  - (a) name
  - (b) profession
  - (c) registered category
  - (d) speciality or subspeciality
  - (e) registered or academic qualifications in abbreviated form
  - (f) registration number
  - (g) addresses, including email
  - (h) telephone and fax numbers
  - (i) practice or consultation hours
  - (j) practice code number
  - (k) dispensing licence number (if any)
- 4(2): a group practice or juristic person may show the equivalent items plus its s54A exemption.
- 4(3): no pharmacist's name or address on prescription forms.
- Source: [HPCSA consolidated Ethical Rules](https://www.hpcsa.co.za/api/website/img/1737019321843_ETHICAL_RULES_OF_CONDUCT_FOR_REGISTERED_HEALTH_PRACTITIONERS.pdf)

**Rule 5: practice name**
- 5(1): a practitioner shall use his or her own name, or the name of registered partners or co-members of the juristic person, as the name of the private practice.
- 5(3): the name may not use "hospital", "clinic" or "institute", or any expression implying association with a hospital, clinic or institute.
- Source: [HPCSA Booklet 2](https://www.hpcsa-blogs.co.za/wp-content/uploads/2020/12/Ethics_Booklet-2.pdf)

**Other relevant rules**
- Rule 23(1): no participation in the sale, advertising or promotion of any medicine or medical device. — [HPCSA Booklet 2](https://www.hpcsa-blogs.co.za/wp-content/uploads/2020/12/Ethics_Booklet-2.pdf)
- Rule 13: professional confidentiality. Disclosure requires the patient's express consent (written for some categories), a court order, or a statutory duty. — [HPCSA Booklet 2](https://www.hpcsa-blogs.co.za/wp-content/uploads/2020/12/Ethics_Booklet-2.pdf)

### Inferences
- **App content rules:**
  - (a) No patient testimonials, star ratings or "review us" prompts displayed in-app or pushed to public review sites with claims of superiority.
  - (b) No "leading", "best", "top spine surgeon" or success-rate claims, and no outcome guarantees.
  - (c) Educational content (procedure explainers, post-op rehab) must be evidence-based and generic, state risks, benefits and complications, and tell readers to consult. It must not cause unwarranted anxiety, e.g. symptom checkers that alarm.
  - (d) No promotion of specific hospitals, implants, devices, medicines or pharmacies for gain. Hospital affiliations should be stated factually, with financial interests declared.
  - (e) No incentives or perks to download the app or book, such as discounts, gifts or "free consult" offers, which risk being touting.
  - (f) No before-and-after images or case photos without written consent.
- **Document templates** (sick notes, scripts, letters, invoices, referral letters) count as "electronic stationery". They should carry only the Rule 4 items, which also cover the Rule 16 and Reg 33 practitioner fields. Practice logos and marketing taglines are not on the Rule 4 list, so keep templates minimal. This is a conservative reading.
- **Branding.** If the app or practice brand uses a name other than the surgeon's own (e.g. a trading name like "NashNeuroSpine"), check it against Rule 5(1) and (3). The name must derive from the practitioner's or partners' names and must not include "clinic" or "institute". This is legal-review territory.

### Gaps
- No HPCSA guidance was found specifically on patient-facing mobile apps.
- The 2022–2023 Board Notices (BN 373 of 2022, BN 510/512 of 2023) were not read in full to confirm they did not alter Rules 3–5. The consolidated text on the HPCSA site shows Rule 3 unchanged.
- Booklet 11 (Over-servicing and perverse incentives, March 2025) was not reviewed for app-related incentive rules.
