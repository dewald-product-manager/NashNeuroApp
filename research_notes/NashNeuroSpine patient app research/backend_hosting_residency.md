# Backend Hosting, Data Residency and Compliance Options for a South African Practice Patient Portal (Expo React Native client)

Research date: 14 December 2026. Region and service availability changes often. Each finding gives the date of its source where one was available. Pages with no visible date are marked "undated (accessed Dec 2026)".

---

## 1. Supabase managed platform: regions, latency from SA, certifications, HIPAA/BAA, encryption, backups, DPA, sub-processors, pricing

### Takeaway
Managed Supabase has **no African region** as of December 2026. All 17 specific regions are on AWS. The closest to South Africa are London (eu-west-2), Frankfurt (eu-central-1) and Ireland (eu-west-1), at roughly 155-190 ms round trip from Johannesburg. A Cape Town region existed during Supabase's alpha but was removed in October 2021. Supabase holds SOC 2 Type 2 and ISO 27001 and offers a HIPAA BAA, but the BAA and the audit reports are **only for Team ($599/mo) and Enterprise**. HIPAA is a paid add-on whose price is not published; third parties report about $350/mo. The Pro plan ($25/mo) gives AES-256 encryption at rest and daily backups, but no BAA and no SOC 2 or ISO report access.

### Cited Findings
**Regions / residency**
- The Supabase regions page lists 17 specific regions, all AWS: us-west-1, us-west-2, us-east-1, us-east-2, ca-central-1, eu-west-1 (Ireland), eu-west-2 (London), eu-west-3 (Paris), eu-central-1 (Frankfurt), eu-central-2 (Zurich), eu-north-1 (Stockholm), ap-south-1 (Mumbai), ap-southeast-1 (Singapore), ap-northeast-1 (Tokyo), ap-northeast-2 (Seoul), ap-southeast-2 (Sydney), sa-east-1 (São Paulo). It also lists 3 "general" regions (Americas, Europe, APAC). **No African region and no af-south-1 is listed** (undated, accessed Dec 2026). — [Supabase docs: Available regions](https://supabase.com/docs/guides/platform/regions)
- A project's region cannot be changed after it is created; moving means migrating to a new project. For data residency Supabase advises picking a specific region rather than a general one. Its example: the "Europe" general region includes London and Zurich, which are not EU members. General regions do not support read replicas. — [Supabase docs: Available regions](https://supabase.com/docs/guides/platform/regions)
- **History:** On 13 Oct 2021 a user reported that South Africa had been removed as a region option. A Supabase maintainer answered that the removal was "mostly due to a lack of feature parity on the AWS South Africa region" and linked discussion #2949, where a user had picked South Africa during alpha. The thread has no later activity about re-adding it. — [GitHub discussion #3515](https://github.com/supabase/supabase/discussions/3515); [GitHub discussion #2949](https://github.com/orgs/supabase/discussions/2949)
- Supabase's security page says a project in a given AWS region keeps its Postgres database, Auth and Storage in that region, and that regions "span the US, EU, and Asia Pacific". — [Supabase Security](https://supabase.com/security)
- The DPA (s6.1) commits that the primary database and its backups stay in the selected region. Metadata, system logs, telemetry and support records may be processed elsewhere, and sub-processors may process data wherever they have facilities. — [Supabase DPA](https://supabase.com/legal/dpa)

**Latency (third-party network data, not AWS-specific)**
- Johannesburg to London: about 158 ms RTT outbound (London to Johannesburg: 179.6 ms). Johannesburg to Frankfurt: about 166 ms average (range 156-186 ms); Frankfurt to Johannesburg about 188 ms. Frankfurt to London: about 12.9 ms. — [hatsnet JNB to LON](https://hatsnet.io/docs/network/latency/pairs/jnb-lon-rtt.md); [hatsnet JNB to FRA](https://hatsnet.io/docs/network/latency/pairs/jnb-fra-rtt.md)
- Paratus has claimed 123 ms on a newer Johannesburg-to-Europe route, but the article does not give the endpoints. — [TechCentral (Paratus)](https://techcentral.co.za/paratus-express-route-joburg-to-europe/242935)

**Certifications**
- "Supabase is SOC 2 Type 2 compliant." Only Team and Enterprise customers can get the report from the dashboard. — [Supabase Security](https://supabase.com/security)
- "Supabase is ISO 27001 certified." Only Team and Enterprise customers can get the certificate. — [Supabase Security](https://supabase.com/security)
- HIPAA: customers can store PHI after signing a BAA, which Team and Enterprise customers request from the dashboard. — [Supabase Security](https://supabase.com/security)
- The pricing page lists SOC 2 and ISO 27001 as included on Team and Enterprise and not on Free or Pro. HIPAA is "available as paid add-on" on Team and Enterprise, with no price shown. — [Supabase Pricing](https://supabase.com/pricing)
- To sign a BAA, you submit a HIPAA add-on request, which requires at least the Team plan. Required or recommended HIPAA project settings: mark projects as HIPAA projects and fix advisor findings; MFA on all Supabase accounts (consider enforcing it at org level); **enable PITR**; SSL enforcement; network restrictions; keep Postgres connection logging on (off by default for new projects); consider application-layer encryption; no PHI in public Storage buckets; do not transfer HIPAA projects to a non-HIPAA org. — [Supabase Shared Responsibility Model](https://supabase.com/docs/guides/deployment/shared-responsibility-model)
- Self-hosted Supabase does not have the HIPAA controls out of the box, and Supabase says HIPAA compliance for self-hosted Supabase is out of scope. Supabase has BAAs with vendors that may access ePHI, such as AWS. HIPAA controls are audited in the same period as SOC 2. — [Supabase HIPAA docs](https://supabase.com/docs/guides/security/hipaa-compliance)
- HIPAA add-on price: **not published officially**. Several third-party blogs cite $350/mo on Team or Enterprise, traced to a reported maintainer comment on GitHub that I could not verify. A November 2026 article says the price is not published and is quoted through a HIPAA request form. — [schematichq](https://schematichq.com/blog/supabase-pricing); [axonbuild](https://axonbuild.com/blog/is-supabase-hipaa-compliant/); [gautamkhorana.com](https://gautamkhorana.com/blog/hipaa-compliant-supabase-vercel-2026/)

**Encryption, backups, PITR**
- Data is encrypted at rest with AES-256 and in transit with TLS. Access tokens and keys are also encrypted at the application level before storage. — [Supabase Security](https://supabase.com/security)
- All paid customer databases are backed up daily. PITR is an add-on. — [Supabase Security](https://supabase.com/security)
- Backup retention: 7 days on Pro, 14 days on Team, custom on Enterprise. **PITR costs $100/mo per 7 days of retention** (Pro, Team, Enterprise; more than 28 days on Enterprise). Log retention: 7 days Pro, 28 days Team, 90 days Enterprise. — [Supabase Pricing](https://supabase.com/pricing)
- Under the shared-responsibility split, Supabase owns Postgres backups, OS maintenance and infrastructure security. The customer owns schema, data, RLS, user management, and the security of third-party SMTP/SMS/OAuth integrations. Upgrades, tuning, rate limiting and Postgres security controls are shared. — [Supabase Shared Responsibility Model](https://supabase.com/docs/guides/deployment/shared-responsibility-model)

**DPA terms**
- Accepting the Supabase Agreement has the same effect as signing the EU SCCs (2021/914, Modules 2 and 3, Irish law). There are also UK and Swiss addenda and Turkish SCCs. "Other jurisdictions": where local law requires a transfer mechanism, the SCCs apply with modifications (s12.1(b); Schedule 2 para. 4). — [Supabase DPA](https://supabase.com/legal/dpa)
- Sub-processor changes: you must subscribe to get notices. Supabase gives at least 30 days' notice, objections are due within 5 days, and you may terminate the affected services if nothing is resolved within 30 days. — [Supabase DPA](https://supabase.com/legal/dpa)
- Security incident notice: without undue delay and, where feasible, within 48 hours. — [Supabase DPA](https://supabase.com/legal/dpa)
- Deletion: data, backups and sub-processor copies are deleted within 30 days of project or account deletion. System logs may be kept up to 365 days. Export is self-service before deletion. — [Supabase DPA](https://supabase.com/legal/dpa)
- Audit: Supabase provides certifications and, depending on plan, SOC 2 Type 2 and ISO 27001 materials. A report dated within 12 months can stand in for an audit. An on-site audit is allowed once a year on 30 days' notice, at the customer's cost. — [Supabase DPA](https://supabase.com/legal/dpa)
- The sub-processor list is published only as PDFs. The latest Supabase services list is dated 12 Oct 2026 (an earlier one 1 Jun 2026), and a separate Turso services list is dated 8 Dec 2026. The page itself does not name the sub-processors. — [Supabase Subprocessors](https://supabase.com/legal/subprocessors)

**Pricing (Dec 2026)**
- Pro: from $25/mo per org; extra projects from $10/mo. Team: from $599/mo. Enterprise: custom. — [Supabase Pricing](https://supabase.com/pricing)
- Pro and Team include 8 GB DB disk per project (then $0.125/GB), 100 GB file storage (then $0.0213/GB), 100,000 MAU (then $0.00325/MAU) and 250 GB egress (then $0.09/GB). — [Supabase Pricing](https://supabase.com/pricing)
- Compute: $10/mo of credits covers one Micro instance. Small is $15, Medium $60, Large $110, XL $210 per month. — [Supabase Pricing](https://supabase.com/pricing)
- Advanced (phone) MFA: $75/mo for the first project, then $10/mo per extra project. Basic (TOTP) MFA is included on all plans. Custom domain: $10/domain/mo. — [Supabase Pricing](https://supabase.com/pricing)
- Enterprise adds uptime SLAs, 24x7 support, AWS PrivateLink and custom security questionnaires. — [Supabase Pricing](https://supabase.com/pricing)

### Inferences
- **Indicative monthly costs for one practice** (hundreds to a few thousand patients, so well under 100k MAU and 8 GB DB):
  - (a) Pro, no PITR: about $25-40.
  - (b) Pro + PITR 7 days + Small compute + custom domain: about $25 + $5 net compute + $100 + $10 ≈ **$140/mo**.
  - (c) Team + HIPAA add-on (reported ~$350) + PITR: about $599 + ~$350 + $100 ≈ **$1,050/mo**.
  
  All three keep data in London or Frankfurt, not in SA.
- An SA practice does not need HIPAA legally; POPIA governs. The Team plan is still the only tier where the practice can get the SOC 2 Type 2 report and ISO 27001 certificate, which it would want as due-diligence evidence on Supabase as its "operator". On Pro the practice relies on the DPA and public security claims only.
- 155-190 ms RTT to London or Frankfurt is fine for a patient portal (forms, documents, messaging). It is not a usability blocker. Residency, not latency, is the real issue.
- The DPA's "other jurisdictions, SCCs apply with modifications" clause plus the s6.1 region commitment could serve as the contractual basis for a POPIA s72(1)(b) "binding agreement" argument. Confirming that is for the POPIA researcher or a lawyer.

### Gaps
- No official HIPAA add-on price; the $350/mo figure is unverified.
- Could not read the sub-processor PDFs, so the actual list (AWS, Cloudflare, Fly, email/SMS vendors, etc.) and their locations are unconfirmed.
- Found no public Supabase roadmap item or statement (2022-2026) about re-adding af-south-1.
- No AWS-region-specific latency measurements (for example af-south-1 or a Johannesburg client to eu-west-2); only third-party network RTTs.
- The regions page has no "last updated" date.

---

## 2. Self-hosting Supabase in an SA cloud region (AWS af-south-1, Azure South Africa North, GCP africa-south1)

### Takeaway
Self-hosting puts all data in SA, but you lose managed backups and PITR, multi-project Studio, branching, advanced metrics, the Management API and analytics buckets. Supabase calls it "community-supported". Supabase says HIPAA-grade controls are not present out of the box and are out of scope. The practice (or its developer) owns patching, HA, backups, DR and monitoring. Docker Compose is the only officially recommended method; Kubernetes/Helm is community-maintained. Infrastructure is modest (one VM plus object storage plus backups, roughly tens to low hundreds of USD a month). The real cost is skilled operations time and the security risk of a single developer running a PHI database.

### Cited Findings
- "The fastest and recommended way to self-host Supabase is to use Docker." Kubernetes (Helm chart or Operator) is a community project, not official. — [Supabase Self-Hosting](https://supabase.com/docs/guides/self-hosting)
- Missing compared with the hosted platform: a single project only (Studio has no multiple orgs or projects), plus no branching, no advanced metrics beyond logs, **no managed backups or PITR**, no analytics or vector buckets, no ETL and no Management API. Logs and metrics must be collected yourself. — [Supabase Self-Hosting](https://supabase.com/docs/guides/self-hosting)
- The self-hoster is responsible for server provisioning and maintenance, **security hardening and OS/service updates**, configuration, Postgres maintenance, HA and scalability, **backups and disaster recovery**, and monitoring and uptime. — [Supabase Self-Hosting](https://supabase.com/docs/guides/self-hosting)
- "Self-hosted Supabase is community-supported." Support comes through GitHub, Discord and Reddit; enterprises can contact the Growth Team. The local CLI stack "is not hardened for production". — [Supabase Self-Hosting](https://supabase.com/docs/guides/self-hosting)
- Self-hosted Supabase does not have the HIPAA controls out of the box, and Supabase says achieving HIPAA compliance with it is out of scope. — [Supabase HIPAA docs](https://supabase.com/docs/guides/security/hipaa-compliance)
- **SA regions exist on all three hyperscalers:**
  - AWS Africa (Cape Town), API name af-south-1. — [AWS News Blog](https://aws.amazon.com/blogs/aws/now-open-aws-africa-cape-town-region)
  - Google Cloud africa-south1 (Johannesburg) opened 31 Jan 2024 as Google's first African region. A third-party listing shows 3 zones (a, b, c). — [Google Cloud blog](https://cloud.google.com/blog/products/infrastructure/heita-south-africa-new-cloud-region); [TechCrunch 31 Jan 2024](https://techcrunch.com/2024/01/31/googles-first-africa-cloud-region-now-operational/); [Northflank](https://northflank.com/cloud/gcp/regions/africa-south1)
  - Azure South Africa North (Johannesburg) is listed as a region for Azure Database for PostgreSQL Flexible Server. — [Microsoft Learn: PostgreSQL overview](https://learn.microsoft.com/en-us/azure/postgresql/overview); [Azure update via merill.net](https://mc.merill.net/message/AZ-azure-database-for-postgresql-now-available-in-south-africa-regions)
- af-south-1 is an **opt-in** region, disabled by default; the account must enable it. — [AWS Regions docs (via search summary)](https://docs.aws.amazon.com/global-infrastructure/latest/regions/aws-regions.html)
- **Cost premium in Cape Town (RDS, third-party aggregator):**
  - db.t4g.small: about $30/mo in Cape Town vs $23 in us-east-1.
  - db.t4g.large: about $120/mo vs $94 (about 28% more).
  - db.m8g.12xlarge (PostgreSQL): $3,884 vs $2,943 (about 32% more).
  - db.t3.large 1-year reserved: $87 vs $70.
  
  — [Bytebase db.t4g.large](https://www.bytebase.com/dbcost/rds/instance/db.t4g.large.md); [Bytebase db.t4g.small](https://www.bytebase.com/dbcost/rds/instance/db.t4g.small.md); [Bytebase db.m8g.12xlarge](https://www.bytebase.com/dbcost/rds/instance/db.m8g.12xlarge/)
- cloudprice.net gives af-south-1 a generic "+19.9% vs cheapest region" price rank, not tied to any one service. — [cloudprice.net af-south-1](https://cloudprice.net/aws/region/af-south-1)

### Inferences
- **Feature parity, as it matters for this app:** the core building blocks (Postgres with RLS, Auth, Storage API, Realtime, Edge Functions runtime, Studio) ship in the self-host stack. The missing pieces are mostly operational (backups/PITR, metrics, multi-project, branching). The main gap is that you must build your own backup/PITR pipeline (for example WAL archiving with pgBackRest or WAL-G to S3/Blob/GCS in the same SA region) and your own monitoring and alerting.
- **Rough infrastructure estimate** (my estimate; EC2/VM prices were not verified): one 2-4 vCPU / 8 GB VM in an SA region, SA object storage for files and backups, a second-region or cross-AZ backup copy and a managed TLS load balancer. Likely **$80-250/mo** at this scale, before the developer's time for patching, upgrades, incident response and periodic restore tests. Running Supabase on managed RDS or Azure Flexible Server instead of the bundled Postgres container may not be fully supported, because Supabase depends on specific extensions and roles; verify before relying on it.
- A single developer running self-hosted Supabase holding special personal information (health data) carries meaningful security risk. It moves accountability for patching and breach prevention onto the practice and its contractor.
- If data must stay in SA and Supabase's developer experience is wanted, self-hosting is the only Supabase route. Plan for a hardened, documented runbook and possibly an SA managed-services partner.

### Gaps
- Did not verify specific self-hosted parity items one by one: auth hooks, phone MFA via a custom SMS hook, Storage S3 backend config, Edge Functions in self-host. The docs page fetched did not enumerate them.
- No verified EC2, Azure VM or GCE price for SA regions; the RDS premium figures come from a third-party aggregator.
- Did not confirm whether Supabase offers a paid, supported "BYO cloud" or enterprise self-host in an arbitrary AWS region such as af-south-1. The docs only say to contact the Growth Team.
- Did not confirm availability-zone support for Azure PostgreSQL Flexible Server in South Africa North.

---

## 3. Alternatives with SA regions: AWS, Azure, Google Cloud/Firebase, Appwrite, PocketBase, custom Node/NestJS + Postgres

### Takeaway
- **AWS af-south-1** has all the managed pieces in-country: Cognito user pools since Dec 2023, RDS PostgreSQL and S3. It needs more glue code than Supabase, and Cape Town carries roughly a 20-30% price premium.
- **Azure** has PostgreSQL Flexible Server in South Africa North. Its customer-identity service (Entra External ID) stores data only at "EMEA" geo level, not in SA, and some MFA data may be logged in North America.
- **Firebase:** Firestore and Cloud Functions (2nd gen) are available in africa-south1. Firebase Auth/Identity Platform has no location selector, and community sources say it is US-hosted.
- **Appwrite Cloud** has no African region (6 regions as of Sept 2026).
- **PocketBase** is a single-server, SQLite-based, one-person volunteer project, pre-1.0. It is inappropriate for PHI without heavy ops investment.
- **Most residency-clean managed option:** a custom API (Node/NestJS) on AWS af-south-1 (RDS + S3 + Cognito) or Azure SA North (Flexible Server + Blob), with Postgres RLS used directly.

### Cited Findings
**AWS (af-south-1, Cape Town)**
- "Amazon Cognito is now available in the Africa (Cape Town) Region", announced 20 Dec 2023, bringing Cognito to 24 regions. — [AWS What's New, Dec 2023](https://aws.amazon.com/about-aws/whats-new/2023/12/amazon-cognito-africa-cape-town-region)
- Cognito user pool (cognito-idp) and identity pool endpoints exist for af-south-1. — [AWS Cognito endpoints](https://docs.aws.amazon.com/general/latest/gr/cognito_sync.html)
- Anecdotal (re:Post, shortly after launch): an AppSync API in af-south-1 could not select a Cognito user pool in that region. This is a possible integration gap to verify. — [AWS re:Post](https://repost.aws/ja/questions/QUCt-gjiluS9ecKCZkSc4kPg/cognito-user-pools-af-south-1-region-issue)
- AWS states customers "choose the AWS Region(s) where their content will be stored" and that AWS does not move content outside the chosen regions except to provide requested services or comply with law. Customers are "ultimately responsible" for their own POPIA compliance. Encryption can be AWS-provided or third-party. — [AWS South Africa Data Privacy](https://aws.amazon.com/compliance/south-africa-data-privacy/)
- RDS in Cape Town costs roughly 28-32% more than us-east-1 (see Section 2). — [Bytebase](https://www.bytebase.com/dbcost/rds/instance/db.t4g.large.md)

**Azure (South Africa North / West)**
- Azure Database for PostgreSQL Flexible Server is available in South Africa North (v3/v4/v5 SKUs). — [Microsoft Learn: PostgreSQL overview](https://learn.microsoft.com/en-us/azure/postgresql/overview)
- **Entra External ID (customer identity):** when you create an external tenant you choose a "Country/Region". It maps to geo-locations: Australia (Go-Local), Asia/Pacific, **EMEA**, Japan (Go-Local), North America or Worldwide. The location cannot be changed afterwards. **The Go-Local add-on (in-country storage) is available only for Australia and Japan**; South Africa is not listed (page updated 8 Dec 2026). — [Microsoft Learn: Entra data residency](https://learn.microsoft.com/en-us/entra/fundamentals/data-residency)
- Entra multifactor authentication logs the UPN, voice-call numbers and SMS challenges, stored in "North America and/or in geo location". — [Microsoft Learn: Entra data residency](https://learn.microsoft.com/en-us/entra/fundamentals/data-residency)
- Entra backup snapshots are encrypted with AES-256 using Microsoft-managed keys and replicated across datacentres in the tenant's region. — [Microsoft Learn: Entra data residency](https://learn.microsoft.com/en-us/entra/fundamentals/data-residency)
- Microsoft 365 (not Entra External ID) has South Africa as a local data-residency geography (PDL ZAF). — [Microsoft 365 Multi-Geo](https://learn.microsoft.com/microsoft-365/enterprise/microsoft-365-multi-geo)

**Google Cloud / Firebase (africa-south1, Johannesburg)**
- Cloud Firestore lists africa-south1 (Johannesburg) as a regional location (undated, accessed Dec 2026). — [Firebase: Firestore locations](https://firebase.google.com/docs/firestore/locations)
- Cloud Functions for Firebase supports africa-south1 **2nd gen only**, at Tier 1 pricing. — [Firebase: Functions locations](https://firebase.google.com/docs/functions/locations)
- The general Firebase locations page lists products that need a location (Firestore, RTDB, Storage, Functions). **Firebase Authentication is not among them.** — [Firebase: Project locations](https://firebase.google.com/docs/projects/locations)
- A community feature request says Firebase Auth is "US only". A Google issue-tracker request notes Identity Platform has no option to choose a location. Neither is official documentation. — [Firebase UserVoice](https://firebase.uservoice.com/forums/948424-general/suggestions/46591651-firebase-authentication-for-eu); [Google Issue Tracker 322471351](https://issuetracker.google.com/issues/322471351)

**Appwrite**
- Appwrite Cloud regions as of 24 Sept 2026: Frankfurt, New York, San Francisco, Singapore, Sydney and Toronto, with Bangalore "coming soon". **No African region.** — [Appwrite regions docs](https://appwrite.io/docs/products/network/regions); [Appwrite changelog 2026-09-24](https://appwrite.io/changelog/entry/2026-09-24-2)

**PocketBase**
- Current version v0.43.1 (pre-1.0). It uses embedded SQLite (WAL mode) and scales "only on a single server, aka. vertical". It has no built-in backup/replication feature; Litestream is suggested for DR. It is a "personal open source project" by Gani Georgiev, volunteer-run, with no maintenance or support guarantees. The FAQ does not mention MFA/OTP. — [PocketBase FAQ](https://pocketbase.io/faq/)

### Inferences
**Comparison matrix** (synthesised from the findings above; "dev speed" is a judgement):

| Option | Data in SA? | Managed auth + MFA in SA | Row-level security | File storage in SA | Compliance artefacts | Indicative cost at this scale | Dev speed |
|---|---|---|---|---|---|---|---|
| Supabase managed (London/Frankfurt) | No | Yes (TOTP incl.; phone MFA $75/mo), but EU/UK | Native Postgres RLS | EU/UK | SOC 2 T2 / ISO 27001 / BAA on Team+ only | ~$25-140 (Pro) / ~$1k (Team+HIPAA) | Fastest |
| Supabase self-hosted (af-south-1 / SA North / africa-south1) | Yes | Yes (GoTrue), self-operated | Native RLS | Yes (S3/Blob/GCS backend) | Only the cloud provider's; none from Supabase | ~$80-250 infra plus ops time | Fast to build, heavy to operate |
| AWS native (Cognito + RDS + S3 + Lambda/ECS, af-south-1) | Yes | Yes (Cognito in af-south-1 since Dec 2023) | Postgres RLS on RDS (self-implemented) | Yes (S3) | AWS SOC/ISO reports via Artifact | RDS t4g.small ~$30 to t4g.large ~$120 plus compute | Medium |
| Azure (Flexible Server + Blob + Entra External ID) | DB/files yes; identity EMEA-level only | Identity not SA-resident | Postgres RLS | Yes (Blob, SA North) | Microsoft compliance reports | Similar to AWS | Medium |
| Firebase (Firestore/Functions in africa-south1) | Partly; Auth likely US | Firebase Auth not region-selectable | Security Rules (not SQL RLS) | Likely yes (unverified) | Google Cloud reports | Low at this scale | Fast |
| Appwrite Cloud | No (nearest Frankfurt) | EU | Collection/document permissions | EU | (not researched) | (not researched) | Fast |
| PocketBase (self-host in SA) | Yes | Self-operated | API rules | Local disk/S3 | None; volunteer project | Very low infra | Fast build, high risk |
| Custom NestJS/Node + Postgres (AWS/Azure SA) | Yes | Cognito, or self-built auth | Postgres RLS or app-level | Yes | Cloud provider's | Similar to AWS native | Slowest |

- For strict SA residency with managed services, **AWS af-south-1** is the most complete single-provider option: Cognito, RDS and S3 are all in-region, and AWS commits not to move content out of region. Azure has a residency gap in its CIAM layer (EMEA geo, MFA logs possibly in North America).
- Firebase's in-SA Firestore and Functions look attractive, but Auth residency appears US-based. Firestore also lacks SQL and relational RLS, which matters for clinical records and audit trails.
- One pragmatic middle path: a custom API on AWS af-south-1 with a thin auth layer (Cognito) and Postgres RLS. You get Supabase-like data patterns without Supabase's region limits, at the cost of more initial development.

### Gaps
- Did not verify Cloud Storage for Firebase availability in africa-south1, or any official Google statement on Firebase Auth/Identity Platform data location.
- Did not verify Azure AD B2C status (legacy) vs Entra External ID pricing, or whether SA could be added to Go-Local.
- Did not verify AWS Amplify Gen 2 hosting or backend availability in af-south-1, AWS HIPAA-eligible service coverage in af-south-1, or KMS/Secrets Manager availability there (believed available but not checked this session).
- Did not research Appwrite's compliance certifications or the self-hosted Appwrite option.
- No verified EC2 or Azure VM prices for the SA regions.

---

## 4. Where SA healthcare software vendors host (market norms)

### Takeaway
GoodX, a leading SA practice-management/EHR vendor, explicitly markets **"All cloud infrastructure is hosted in South Africa"**, on its own servers in a local PCI DSS / ISO 27001-certified data centre, with no cross-border transfer without the client's written instruction. That suggests the SA market norm, and patient and practice expectation, is in-country hosting for health data. Healthbridge's hosting location could not be confirmed.

### Cited Findings
- GoodX IT Security Policies page (last modified 10 Nov 2022) says:
  - "All cloud infrastructure is hosted in South Africa."
  - "All data is hosted locally on GoodX servers and processed in a PCI DSS-compliant data centre." The data centre holds ISO 9001:2015, ISO/IEC 27001:2013 and an ISAE 3402 Type 1 attestation. "The data centres don't have access to the data on the GoodX servers."
  - "All data is transferred using TLS 1.2." "Sensitive data is encrypted at rest."
  - "no data will be sent cross-border without the prior written instructions from the Client."
  - No hosting provider is named.
  
  — [GoodX IT Security Policies & Strategies](https://learning.goodx.co.za/mod/page/view.php?id=5279)
- A BSI client directory lists GoodX under certificate IS 770515, scope "medical software solutions and related services to the medical industry". — [BSI directory](https://www.bsigroup.com/en-GB/products-and-services/assessment-and-certification/validation-and-verification/client-directory-certificate/IS%20770515)
- GoodX marketing claims POPIA compliance and ISO 27001 accreditation (vendor claim). — [GoodX blog](https://goodx.co.za/blog/healthcare-software-compliance-south-africa/page/2/)
- Healthbridge markets "Nova" as a cloud-powered practice-management platform that integrates with Healthbridge Clinical. Its earlier myMPS (2015) was cloud-based. No hosting location was found. — [Healthbridge](https://healthbridge.co.za/?p=11325); [ITWeb Healthbridge profile](https://itweb.co.za/office/healthbridge/about)
- Microsoft runs a "Trusted Cloud South Africa – healthcare services" page, which shows hyperscalers marketing SA-region hosting to healthcare. — [Microsoft Trusted Cloud SA healthcare](https://microsoft.com/mea/trustedcloud/southafrica/healthcare-services.aspx)

### Inferences
- The practice's existing PMS vendor very likely already hosts in SA. A patient portal holding copies of the same data offshore would be an outlier and may raise questions from patients, from medical-scheme partners, or in the practice's own POPIA impact assessment.
- "Hosted in SA" works as a selling point and a trust signal in the local market, not only as a legal requirement.

### Gaps
- Could not confirm hosting for other SA vendors (Healthbridge, Elixir/Medinol, MediSwitch, CGM, Altron HealthTech).
- The GoodX page is from 2022; its current hosting partner and certifications are unverified.

---

## 5. POPIA s72 angle (brief): how vendors and law firms frame offshore cloud hosting of health data

### Takeaway
Law firms say cloud storage and remote access can count as cross-border "transfers" under POPIA s72. They recommend data protection agreements, and for health data (special personal information) they flag s72 including consent. Offshore hosting is legally possible with a binding agreement or adequate law, so it is a manageable rather than prohibitive issue. A 2026 set of POPIA Health Regulations reportedly addresses cross-border transfer of health information specifically; I could not read it (another researcher covers this).

### Cited Findings
- CMS (SA): cloud storage "pose[s] a risk of non-compliance with section 72 as access and storage activities may be considered as data transfers". It recommends a data protection agreement "where it is not onerous to do so". — [CMS: Managing cross-border data transfers](https://cms.law/en/zaf/legal-updates/Managing-cross-border-data-transfers)
- Cliffe Dekker Hofmeyr (2021): health information is "special personal information". If it is "hosted outside of South Africa, consideration must be given to section 72 of POPIA", which can include obtaining the data subject's consent. — [CDH: Digitisation of healthcare](https://www.cliffedekkerhofmeyr.com/en/news/publications/2021/Healthcare/Healthcare-Pharmaceuticals-Alert-The-digitisation-of-healthcare-Privacy-and-data-protection-considerations-.html)
- Fasken (April 2026) discusses the "POPIA Health Regulations, 2026", which include a section on cross-border transfer of health information. The page returned HTTP 403, so the content is unverified. — [Fasken, Apr 2026](https://www.fasken.com/en/knowledge/2026/04/health-data-under-the-microscope-new-popia-regulations)
- AWS: s72 permits transfers outside SA under specified conditions; customers remain "ultimately responsible" for POPIA compliance. — [AWS South Africa Data Privacy](https://aws.amazon.com/compliance/south-africa-data-privacy/)
- Academic commentary argues s72 has shortcomings in the cloud-computing context, which leaves interpretive uncertainty. — [PER/PELJ 2024 (SAFLII)](https://www.saflii.org/za/journals/PER/2024/48.html)
- GoodX contractually commits to no cross-border transfer without written client instruction, which frames in-country hosting as the default. — [GoodX IT Security Policies](https://learning.goodx.co.za/mod/page/view.php?id=5279)

### Inferences
- Managed Supabase in the EU/UK can probably be justified under s72 (EU/UK data-protection law is broadly comparable, plus the SCC-based DPA). Even so, it adds legal work, patient-notice wording and risk-assessment overhead that SA hosting avoids. If the 2026 Health Regulations add specific conditions for health-data transfers, that overhead may rise.
- If the client wants the simplest compliance story, "data stays in SA" removes s72 from scope for the primary data store. Sub-processors (SMS, email, push) may still move some personal data offshore (see Section 6).

### Gaps
- The content of the POPIA Health Regulations 2026 on cross-border transfers is not verified. Defer to the POPIA researcher.
- Found no Information Regulator guidance note specifically on cloud region choice.

---

## 6. Email/SMS providers for OTP and reminders (SA delivery) and push notifications

### Takeaway
- **SMS:** Twilio lists $0.1355 per outbound SMS to South Africa (Dec 2026). Local aggregators (BulkSMS, Clickatell) are typically cheaper per message, are WASPA-bound, and handle SA network rules. BulkSMS says alphanumeric sender IDs are not available in SA.
- **Push:** Expo stores push tokens and relays notification content through Apple and Google. Health content must never go in push payloads; send a generic alert and fetch details over the authenticated API.
- Under Supabase's shared-responsibility model, any SMS or email vendor is the customer's own third-party integration.

### Cited Findings
- Twilio SMS to South Africa: **$0.1355 per outbound message** (per segment; carrier fees may apply; $0.001 fee per failed message). Verify pricing and sender-ID rules are not on that page. — [Twilio SMS pricing ZA](https://www.twilio.com/en-us/sms/pricing/za)
- Other cited Twilio SA figures conflict ($0.0757; $0.1089 in 2025). Those come from aggregators and are superseded by the official page above. — [sent.dm](https://www.sent.dm/resources/south-africa-sms-pricing)
- BulkSMS: one guide lists about R0.22/SMS. BulkSMS's own regulations page says sender IDs are not available in SA due to mobile-operator policies, and that POPIA requires opt-in for SMS marketing (page last updated 26 Nov 2020). — [BulkSMS SA pricing](https://www.bulksms.com/countries/s/south-africa); [BulkSMS SA regulations](https://www.bulksms.com/resources/regulations/south-africa-sms-regulations.htm)
- Clickatell: price is set per operator through an estimator; it is a WASPA member bound by WASPA's code of conduct. — [Clickatell SA regulations](https://www.clickatell.com/sms-country-regulations/south-africa); [Clickatell bulk SMS SA](https://clickatell.com/promotions/bulk-sms-south-africa)
- Supabase: SMTP/SMS APIs and OAuth providers are third-party integrations whose security and availability are the customer's responsibility. — [Supabase Shared Responsibility Model](https://supabase.com/docs/guides/deployment/shared-responsibility-model)
- Supabase phone MFA (Advanced MFA) add-on: $75/mo for the first project. — [Supabase Pricing](https://supabase.com/pricing)
- **Expo push:**
  - Expo stores end-user push tokens and acknowledges that "the most sensitive part of sending notifications is the notification's content itself." — [Expo privacy explained](https://expo.dev/privacy-explained)
  - An older forum statement says the Expo push service does not store notification content beyond delivery to Apple or Google. — [Expo forums](https://forums.expo.dev/t/apps-made-with-expo-and-gdpr-compliance/10939)
  - Expo's HIPAA page says Expo does not collect individually identifiable health data; it does not address a BAA or payload encryption. — [Expo HIPAA docs](https://docs.expo.dev/regulatory-compliance/hipaa/)
- Common HIPAA-style mitigation: keep push payloads generic and fetch PHI after the user opens the app (vendor guidance). — [Pushwoosh](https://www.pushwoosh.com/blog/hipaa-compliant-push-notifications/); [Rocket.Chat secured push](https://docs.rocket.chat/use-rocket.chat/rocket.chat-mobile/push-notifications/secured-push-notification)
- EFF (Apr 2026): push notifications route through Apple and Google servers and can expose content and metadata. — [EFF, Apr 2026](https://www.eff.org/deeplinks/2026/04/how-push-notifications-can-betray-your-privacy-and-what-do-about-it)

### Inferences
- **OTP cost:** at a few thousand patients, SMS OTP plus reminders could be a few thousand SMS a month. At Twilio's $0.1355 that is several hundred USD, versus roughly R0.20-0.30 per SMS through local aggregators. Email OTP or magic link plus authenticator-app TOTP (free in Supabase and Cognito) reduces SMS spend.
- Reminder SMS should carry no clinical detail ("You have an appointment tomorrow at 10:00. Open the app for details."). That limits special personal information flowing to offshore SMS and push infrastructure.
- A local SA aggregator (Clickatell, BulkSMS or similar) keeps the SMS leg more clearly within SA jurisdiction and WASPA rules, though their hosting locations were not verified.

### Gaps
- Did not research email providers (Postmark, Resend, AWS SES in af-south-1, SendGrid) or their data locations and DPAs.
- Did not verify AWS SNS SMS delivery to SA, or SES/SNS availability in af-south-1.
- Did not verify where Clickatell or BulkSMS host message data, or whether they offer DPAs or operator agreements.
- Did not verify Twilio Verify pricing for SA, or sender-ID registration requirements.
- Did not verify FCM data-handling terms.

---

## 7. Backups, disaster recovery and encryption key management in each option

### Takeaway
- **Managed Supabase** has daily backups (7 days on Pro, 14 on Team), optional PITR ($100/mo per 7 days, required for HIPAA projects) and AES-256 at rest with Supabase-managed keys. Backups stay in the project region. There is no published customer-managed-key option, so application-layer encryption is the recommended extra control.
- **Self-hosted Supabase** has no managed backups or PITR; you build all of it.
- **AWS and Azure** native options give managed automated backups and the provider's KMS/Key Vault, but those specifics were not verified in this session.

### Cited Findings
- Supabase: all paid databases backed up daily; retention 7 days Pro, 14 days Team; PITR $100/mo per 7 days. — [Supabase Security](https://supabase.com/security); [Supabase Pricing](https://supabase.com/pricing)
- Supabase: AES-256 at rest, TLS in transit, and application-level encryption of access tokens and keys. — [Supabase Security](https://supabase.com/security)
- Supabase HIPAA guidance: enable PITR and "consider encrypting data at the application layer". — [Supabase Shared Responsibility Model](https://supabase.com/docs/guides/deployment/shared-responsibility-model)
- Supabase DPA: the primary DB and backups stay in the selected region; deletion includes backups within 30 days. — [Supabase DPA](https://supabase.com/legal/dpa)
- Self-hosted Supabase: "managed backups and PITR" are not available; backups and DR are the operator's responsibility. — [Supabase Self-Hosting](https://supabase.com/docs/guides/self-hosting)
- Entra (Azure identity) backup snapshots are AES-256 with Microsoft-managed keys, replicated within the tenant's region. — [Microsoft Learn: Entra data residency](https://learn.microsoft.com/en-us/entra/fundamentals/data-residency)
- AWS: customers can encrypt content with AWS-provided or third-party encryption mechanisms. — [AWS South Africa Data Privacy](https://aws.amazon.com/compliance/south-africa-data-privacy/)
- PocketBase: no built-in backup or replication; Litestream suggested for DR. — [PocketBase FAQ](https://pocketbase.io/faq/)
- GoodX: "strict backing up and Replication processes", data encrypted in transit and sensitive data at rest. — [GoodX IT Security Policies](https://learning.goodx.co.za/mod/page/view.php?id=5279)

### Inferences
- **Managed Supabase (EU/UK):** turn on PITR. Add a periodic logical dump (pg_dump) to customer-controlled storage as an extra copy and an exit path. Consider column-level encryption (pgsodium/Vault or app-side) for the most sensitive fields.
- **Self-hosted in SA:** need WAL archiving plus base backups (pgBackRest or WAL-G) to object storage in the same SA region. Add a second copy: a different AZ, or a second SA region (Azure has South Africa North and South Africa West). Encrypt backups and run quarterly restore tests. AWS af-south-1 is the only AWS region in Africa, so a cross-region AWS DR copy would leave SA.
- **AWS native:** RDS automated backups with PITR, S3 versioning, and KMS customer-managed keys (CMKs) in af-south-1, assuming KMS is available there.
- **Azure native:** Flexible Server automated backups (geo-redundant backup to the paired region, South Africa West, if supported) and Key Vault customer-managed keys. Pairing and CMK support for SA regions were not verified this session.

### Gaps
- Did not verify whether Supabase supports customer-managed encryption keys (BYOK) on any plan.
- Did not verify RDS or Azure Flexible Server backup retention limits, geo-redundant backup support for the SA regions, or KMS/Key Vault availability in af-south-1, South Africa North or South Africa West.
- Did not verify Azure region pairing (South Africa North with South Africa West) from a primary source this session.
