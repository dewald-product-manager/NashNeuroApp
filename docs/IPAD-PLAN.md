# iPad first: the strategy

_15 December 2026. The practice has only iPads, so they come first. Android and Google Play ([PLAN.md](PLAN.md), phase 4) wait until this is done. Steps for installing: [IPAD.md](IPAD.md). Points marked ⚖ are for the practice's adviser._

## The decisions

| | Choice | Why |
|---|---|---|
| **Try it** | Expo Go, today | Free, no Apple account |
| **Pilot, made-up patients only** | **TestFlight**, internal testers | No Apple review, no registering of iPads, updates arrive by themselves. Apple's terms say not to use test apps with important data, so never real patients |
| **Real use** | One **unlisted App Store app** | The same app for the practice's iPads and later for patients' iPhones, opened from a link and not found by searching. Apple reviews it, and must agree to "unlisted" |
| **If Apple refuses "unlisted"** | A private **Custom App** for the practice's iPads | Also reviewed. Once approved as private it cannot become unlisted without starting a new app, so ask for unlisted first |
| **Looking after the iPads** | **Apple Business** | Free, and offered in South Africa with device management: passcode rules, updates, and locking or erasing a lost iPad |
| **Who goes first** | Staff, then patients on a reception iPad, then patients' own iPhones | Each step needs more safeguards than the one before. Until the gate below is passed, patients use paper |

## The stages

### Stage 1: try it (now)

- [ ] Open the app on one iPad with Expo Go ([IPAD.md](IPAD.md), part A) and do "Check these first". Nothing has run on a real iPad yet.
- [ ] List every iPad: model, iPadOS version, where it was bought. The app needs iPadOS 16.4.

**Start at the same time, because others set the pace:**

- [ ] Is the practice a registered company? Then look up or request its **D-U-N-S number** (free, up to 7 working days) and join the **Apple Developer Program** as an organization (US$99 a year). A sole proprietor can only join as an individual, and should first ask Apple whether it accepts a health app from one.
- [ ] Open the **Cloudflare and Azure** accounts ([SERVER.md](SERVER.md)).
- [ ] Start the POPIA paperwork (the gate below) and ask for a quote for a penetration test.

### Stage 2: pilot with made-up patients

- [ ] **Put the server online** with made-up data, and keep that one for good as the test server: the pilot, training and Apple's reviewer need it. Real patients get a second server with its own database, files and keys.
- [ ] **TestFlight** on one iPad, then the others. A build stops after 90 days: upload a new one at least every 60.
- [ ] **Apple Business:** sign up once the D-U-N-S number is there, because the sign-up must be completed within 60 days. Each iPad is **erased** when it is added, so do it before it holds anything. iPads not bought through a business reseller are added with an iPhone (borrow one: the app for it does not run on an iPad). Do one iPad first and try out erasing and Lost Mode.

**To build, in this order:**

| # | What | Why | Size |
|---|---|---|---|
| 1 | A **personal PIN** for each staff member, and a lock after 3 minutes without a touch | Today the iPad's own passcode opens the app, and everyone knows it: the access log can name the wrong person | Medium |
| 2 | A **fresh code or PIN for every signature** | For ten minutes after the doctor signs in, the iPad's passcode is enough to sign | Small |
| 3 | No authenticator app and no saved codes on a practice iPad | Both steps of signing in would sit on the same shared iPad | Small |
| 4 | Lists that **refresh by themselves**, and keep showing on weak Wi-Fi | An iPad left open shows yesterday's "Today", and one failed reload wipes the screen | Small |
| 5 | A warning before unsaved work is lost | One tap on Back loses a half-written prescription | Small |
| 6 | **Switch user** with the PIN | A full sign-in each time tempts people to share one name | Medium |
| 7 | **Delete my account**, the test server for Apple's reviewer, privacy answers | Apple's review asks for them | Medium |
| 8 | ✅ **Forms mode:** an iPad locked to chosen forms, unlocked only by staff ([IPAD.md](IPAD.md)). Built on 15 December 2026, not yet tried on a real iPad | Needed before any patient holds a practice iPad | Done |
| 9 | Taking a photo inside the app; printing a filled-in form; safe resending | Photos of IDs now stay in the iPad's Photos. A form cannot be printed | Medium |
| 10 | Patient list beside the file, a day view in the diary | Half of a wide iPad is empty | Large |

### Stage 3: Apple's review

- [ ] Submit as a **public** app with a **manual release**, say in the notes that it is meant to be unlisted, and send Apple's [unlisted request](https://developer.apple.com/support/unlisted-app-distribution/). It must not be released before Apple answers.
- [ ] Give the reviewer a patient and a staff account on the **test server**, already linked, and ask Apple beforehand how they should get past the authenticator step.

### Stage 4: real patients

1. **Staff only:** one doctor, one receptionist and a few patients, with GoodX still the main record and patients on paper. Needs items 1 to 7 and the gate below.
2. **Patients on a reception iPad:** needs forms mode (item 8) tried on a real iPad in Guided Access, and the same gate.
3. **Patients' own iPhones:** needs safe resending (item 9), kept drafts, a robot check on sign-up and the larger email plan.

## The gate before real patients

This is the one list that counts. Nothing real goes in before all of it is done.

**The app and server**
- [ ] Items 1 to 7, working on a real iPad, in the version Apple approved
- [ ] A fresh server for real data, separate from the test server
- [ ] A restore tried, with the time it took written down
- [ ] A penetration test, and its findings fixed
- [ ] Virus scanning of uploads, or a written rule for opening them
- [ ] The open items in [SERVER.md](SERVER.md) and [EMAIL.md](EMAIL.md)

**The iPads**
- [ ] Each one listed, up to date, managed, with a passcode and without iCloud backup
- [ ] A lost-iPad routine: lock it, end its sessions, erase it, report it where the law asks
- [ ] Two people can get into the Apple, Expo, Azure and Cloudflare accounts

**The practice** ⚖
- [ ] Information Officer registered, PAIA manual and impact assessment done
- [ ] Agreements with Cloudflare, Microsoft, Resend and the device-management provider
- [ ] Advice on the data that passes outside South Africa (POPIA s57 and s72)
- [ ] A paper routine for when the Wi-Fi or server is down

## What it costs

| | |
|---|---|
| Apple Developer Program | US$99 a year |
| Server for real use | about US$27 a month ([SERVER.md](SERVER.md)) |
| Test server | about US$22 a month more: a second database and its files |
| Apple Business, TestFlight, Expo's free plan | US$0 |
| Penetration test | ask for a quote |

## Not known yet

- Whether Apple will allow "unlisted" for a practice's patients. Its examples are staff, partners and students.
- Whether printing, the file picker and the payment page work in Guided Access. Test on an iPad.
- Whether Apple Business can lock an iPad to one app. If not, Guided Access does it by hand, or another device manager can.
