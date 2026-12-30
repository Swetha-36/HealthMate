# 04 · External Assurance Review Packets (Redacted — Do Not Transmit)

> **Non-transmission notice:** Prepared solely for future authorized review once a frozen Pass 4B candidate (`docs/audits/pass4b/<RUN>/`) exists. **No documents, code, or messages were transmitted to any external assessor, counsel, vendor, or facility.** No names, signatures, contracts, or deadlines are invented.

---

## Packet A · Independent External Security & Supply-Chain Assurance

- **Exact question to decide:** Does the frozen Pass 4B candidate satisfy security control design, authorization isolation, secret/log hygiene, and reproducible build/supply-chain integrity required for controlled pilot and (after separately scoped penetration testing) production?
- **Non-sensitive evidence index (supply after Pass 4B freeze):**
  - Frozen `06-candidate-manifest.sha256` & `02-remediation.csv`
  - `A4/03-controls.csv` (`40` controls), `A4/04-access-matrix.csv` (`28` actor/resource rows), `02-finding-crosswalk.csv`
  - `backend/app/main.py`, `core/dependencies.py`, `routers/lifeline.py`, `emergency.py`, `ambulances.py`, `pharmacy.py`, `diagnostics_recovery.py`, `websocket/routes.py`, `services/lifeline_bridge.py`, `lifeline_push.py`, `lifeline_ops.py`, `medmini_*.py`
  - Dependency & provenance bundle (`F-014`): hashed `uv.lock`, `frontend/package-lock.json` (with direct `expo-constants`), SBOM (CycloneDX/SPDX), CI advisory scan output, official TTS replacement decision (removing `edge-tts`), container scan + non-root `id` output (`F-027`), signed image digests, native app ownership/signing certificate metadata (no private keys).
- **Assessed build / environment:** **UNBOUND (`CT-000` OPEN)** — do not commission pen-test on unremediated `5770bd8` baseline.
- **Explicit exclusions:** No live patient data, no real credentials, no `.env` / admin files / upload folders, no testing against `55489` / `8019` / production, no unapproved offensive scanning of third-party providers.
- **Unresolved tickets included:** `F-001`, `F-002`, `F-004`–`F-012`, `F-014`, `F-016`–`F-019`, `F-022`, `F-023`, `F-027`.
- **Requested deliverable:** Restricted external report reference (do not commit raw exploits/details to public repo) containing: scope, assessor **independence declaration**, exact assessed commit/manifest/image/app digest, limitations, dated conclusions, severity summary, signed remediation/retest disposition, and owner-approved CVE exception list (if any).
- **Reviewer independence requirement:** Separate organization / assessor with zero authoring role on HealthMate Pass 1–4B code; differentiates internal automated checks (Pass 4/V1/V2/4C) from the **separately commissioned external penetration test** mandatory for **Gate 6 (Production)**.
- **Decision due point & retest trigger:** Prior to Gate 6 (and security architecture review prior to Gate 5 pilot). Any change to auth, RBAC, QR consent, WS routing, logging, bridge/push adapters, dependencies, or signing invalidates the opinion and triggers delta retest.
- **Current status:** **`PENDING` — NOT COMMISSIONED / NOT RECEIVED.**

---

## Packet B · Privacy, Data Processing & Indian Regulatory Counsel Review

> **Primary-source re-check date:** `2026-12-29` *(public web verification against MeitY, CERT-In, MoHFW/NBTC, CDSCO, Telemedicine 2020 summaries — **NOT formal legal advice**; counsel must verify Gazette originals and latest amendments).*

### B.1 Legal & Regulatory Applicability Matrix (Updated `2026-12-29`)

| Instrument & Clause | Authority / Release / Effective Dates | Binding vs. Future / Guidance | Applicability & Unresolved Questions | Linked Tickets |
|---|---|---|---|---|
| **DPDP Act, 2023 & DPDP Rules, 2025** (`G.S.R. 843(E)` / `846(E)`) | MeitY · Notified Nov 13–14, 2025. **Phase 1 (Nov 13, 2025):** DPBI & admin rules *(binding/in force)*. **Phase 2 (Nov 13, 2026):** Consent Manager rules *(binding/in force)*. **Phase 3 (May 13, 2027):** Core Data Fiduciary/Processor obligations — itemized standalone notice, security safeguards, **72-hour breach notice**, rights, **verifiable parental consent (Sec 9 / Rule 10)**, storage limitation *(future commencement — MeitY stated May 2027 is final)*. | Binding (phased) | Directly applicable to India digital personal data across patients, donors, minors/newborns, caregivers, staff. Counsel must determine: (a) Data Fiduciary vs. Joint Fiduciary vs. Processor role per hospital/pharmacy; (b) Significant Data Fiduciary (SDF) threshold; (c) Section 17 emergency/medical exemptions; (d) multilingual Schedule-language notice & Consent Manager roadmap. | `F-006`, `F-007`, `F-008`, `F-016`, `F-017`, `F-020`, `F-021`, `F-024` |
| **IT Act, 2000 Sec 43A & SPDI Rules, 2011** | MeitY · Effective 2011 | **Binding today** *(transitional until repeal at DPDP Phase 3)* | Covers sensitive personal data (health records, medical history). Requires privacy policy URL, consent for disclosure/transfer, reasonable security practices (`F-008` plaintext `AsyncStorage` gap). Verify exact Gazette repeal/transition date. | `F-007`, `F-008`, `F-021` |
| **CERT-In Directions `No. 20(3)/2022-CERT-In`** (IT Act Sec 70B(6)) | CERT-In · Issued Apr 28, 2022 (`cert-in.org.in`) | **Binding today** | Requires **6-hour** reporting across 20 Annexure I categories (`incident@cert-in.org.in` / phone / fax), **180-day** rolling ICT logs physically stored in India, NIC/NPL NTP sync, and designated PoC. **Distinct clock** from DPDP 72-hour breach notice and clinical safety reporting! | `F-009`, `F-025`, `F-024` |
| **Drugs & Cosmetics Rules, 1945 — Schedule F, Part XII-B** & **NBTC Guidelines** | MoHFW / CDSCO / NBTC · *(verify current amended edition in Gazette)* | **Binding on licensed Blood Centres**; guidance for volunteer coordination | Weight: `>=45 kg` (350 mL WB), `>=55 kg` / `>55 kg` (450 mL WB — verify exact inequality), **`>=50 kg` SDP/apheresis**. Interval: **`90d` male WB, `120d` female WB**, **`48h` min between SDP** (`<=2/wk`, `<=4/mo`, `<=24/yr`), `28d` WB→SDP. **Source conflict flagged `2026-12-29`:** `A4/07-applicability.md` cites **`7d`** SDP→WB (full reinfusion), whereas current secondary blood-centre summaries cite **`28d`** SDP→WB (full reinfusion) and `90d` incomplete reinfusion! Counsel & Blood-Centre MO must resolve from Gazette original before coding `F-003`. | `F-003`, `CD-001`–`CD-003` |
| **CDSCO Medical Devices Rules, 2017 (MDR-2017) & Guidance on Medical Device Software (SaMD/SiMD)** | CDSCO · MDR-2017 eff. Jan 1, 2018 + CDSCO Medical Device Software Guidance (Class A–D, ISO 13485 QMS, cybersecurity, **SBOM**, clinical eval, PMS) | **Binding if intended use meets SaMD definition** | Automated quantitative flags in Newborn Screening (`SpO₂`, `BG`, `CRP`, `Direct Bilirubin`, `G6PD`, `SCID`), Vitals (`BP`/`Glucose`), Pregnancy `RED`/`AMBER`/`GREEN`, and MedMini Q&A coexist with "educational" disclaimers. Written intended-use opinion required. | `F-014`, `F-015`, `F-026`, `CD-013`–`CD-019` |
| **Telemedicine Practice Guidelines, 2020** | MoHFW & BoG-MCI (now NMC) · Mar 2020 | **Binding on RMPs** | AI/ML **cannot** autonomously diagnose, counsel, or prescribe; human RMP remains accountable (List O/A/B/Prohibited drug rules, video requirement for first-time List A/other consults, cross-border exclusion). Independent NMR/SMC verification flow (`CLN-006`) unbuilt. | `F-007`, `F-026`, `HZ-017`, `HZ-018` |
| **Clinical Establishments Act & Drugs/Pharmacy Licensing (Schedule H/H1/X)** | MoHFW / State Authorities | Binding (state-specific adoption) | Governs pilot hospitals, NABL labs, blood banks, retail pharmacies. `F-004` patient self-advance undermines pharmacy/lab verification integrity. | `F-004`, `HZ-010`, `HZ-011`, `HZ-015` |
| **ABDM / NHA Health Data Management Policy** | NHA | **Not applicable currently** *(voluntary/conditional)* | No ABHA/HFR/HPR integration evidenced in repo. Re-evaluate only if roadmap adds ABDM exchange. | None |
| **HIPAA / GDPR** | Foreign jurisdictions | **Not applicable currently** | India-only working assumption. Re-evaluate before serving foreign markets or cross-border telemedicine. | None |
| **WHO Patient Safety Incident Reporting & Learning Systems (Sep 2020)** | WHO · ISBN `978-92-4-001033-8` | Non-binding reference framework | Used for non-punitive learning, tabletop structure (`07-tabletops.md`), and escalation governance. Not certification. | `CLN-005` |

### B.2 Third-Party Vendor Data-Transfer Summary *(Detailed Capability Matrix in [04-providers.csv](04-providers.csv))*

For **every** processor (`Expo Push`, `APNs`, `FCM`, `Masked Calling Gateway`, `Google Maps Platform`, `SMTP Provider`, `Google Gemini API`, `Sarvam AI`, `Fish Audio`, `edge-tts` [unofficial — must remove/replace], `WebRTC SFU`, `Cloud Hosting / PG / Encrypted Storage`, `Operational Telemetry / Alerting`, `Connected Hospital/Lab Systems`), counsel & DPO require:
1. Exact data categories & field minimization, purpose, processing/storage geography (India vs. cross-border), subprocessors.
2. Signed DPA / Terms, retention, deletion/exit SLA, breach-notification SLA (aligned to 6h CERT-In / 72h DPDP clocks).
3. **Disabled-service proof** for excluded providers — a **blank env key alone is insufficient**; require automated preflight + outbound network/egress test + user-facing honest disabled state.

### B.3 Requested Legal Deliverables & Due Point
- Written, signed determination covering entity/role mapping, DPDP/SPDI/CERT-In/CDSCO/Telemedicine obligations, Schedule F `7d vs 28d` SDP→WB Gazette verification, retention schedule (harmonized with 180-day CERT-In ICT logs), parental-consent design (`F-020`), grievance officer & notice text (`F-021`), and vendor DPAs (`PRV-008`).
- **Independence:** Qualified Indian legal/regulatory counsel independent of engineering authorship.
- **Due point:** Prior to **Gate 3** (DPAs for any enabled vendor) and **Gate 5** (controlled pilot). **Current status: `PENDING`.**

---

## Packet C · Facility & Site Operating Agreements (6 Distinct Templates — All Unsigned)

> UI labels ("Verified", "24/7", "10-min hold", "15-min freshness") **never** establish cross-facility approval or 24-hour staffing. Each site must complete a separate dated record tied to its `site_code`.

| Facility Type | Site Code | Approved Services | Staffing Hours & Shift Role | Handover & After-Hours Route | Downtime / Manual Fallback | Data Correction & Reconciliation | Clinical Escalation & Stop/Restart Authority | SOP Version & Tabletop Ref | Status |
|---|---|---|---|---|---|---|---|---|---|
| **1. Hospital / ER** | `[TBD]` | Emergency bed hold (`ER-HOLD-XXXX`), `lifeline_staff` desk, legacy SOS disposition | `[TBD — no 24/7 assumed]` / `[Shift Role]` | `[TBD handover & after-hours desk]` | Manual ER phone/radio desk; `108`/`112` direct notice | `audit_logs` + shift reconciliation; `lifeline_access --revoke` | Named ER Lead + Hospital Admin; stop on double-booking or privacy leak (`HZ-006`, `HZ-009`) | `[SOP vTBD]` / `TT-01`, `TT-04` | `PENDING` |
| **2. Ambulance Dispatch** | `[TBD]` | Guest `transport_only` dispatch, crew status updates, GPS telemetry | `[TBD]` / `[Dispatcher / Crew Lead]` | `[TBD backup vehicle roster]` | Phone dispatch + direct `108`/`112`; never wait on app callback | Reconcile cancelled/reassigned assignments (`F-005` fixed first) | Dispatch Lead; pause if stale GPS `>120s` repeats or crew blocked (`HZ-006`) | `[SOP vTBD]` / `TT-04` | `PENDING` |
| **3. Blood Centre** | `[TBD]` | Requisition slip review (`LF02`), donor coordination (`LF03`–`LF05`), direct issue (`LF09`), inter-bank transfer | `[TBD — critical after-hours SLA]` / `[Blood Desk Officer + MO]` | `[TBD backup MO & partner bank phone tree]` | Manual blood register & direct donor/bank calling (`TT-01`) | Physical identity check + unit receipt reconciliation; maker/checker SOP | Licensed Blood-Centre MO; mandatory stop if `F-003` unresolved or wrong-donor attribution (`HZ-002`–`HZ-005`, `HZ-009`) | `[SOP vTBD]` / `TT-01` | `PENDING` |
| **4. Partner Pharmacy** | `[TBD]` | Urgent stock search (`LF08`), shift stock count (`LF10`), 10-min lot hold (not dispensing/payment) | `[TBD]` / `[Responsible Pharmacist]` | `[TBD off-hours substitute store]` | Phone confirmation before patient travels; hold release SOP | Batch/expiry/recall physical count vs. `lot.version` (`409` handling); quarantine variance | Responsible Pharmacist; pause store if variance repeats (`HZ-008`, `HZ-010`) | `[SOP vTBD]` / `TT-05` | `PENDING` |
| **5. Diagnostics Lab (NABL)** | `[TBD]` | Booking workflow (`F-004` fixed), Home DBS collection, critical result routing | `[TBD]` / `[Lab Manager / Pathologist]` | `[TBD critical-value call tree]` | Direct clinician phone call for critical lab values | Confirm staff-only advance transitions (`F-004`); abnormal-result acknowledgement log | Ordering Clinician + Lab Director; pause if unauthorized advance or missed critical value (`HZ-015`) | `[SOP vTBD]` / `TT-06` *(analog)* | `PENDING` |
| **6. Newborn Follow-Up Site** | `[TBD]` | `NBS` alerts queue, confirmatory testing (Echo/OAE/TSB/DBS), pale-stool triage, NICU escalation | `[TBD — 24/7 NICU fallback required]` / `[Linked Pediatrician / Neonatology Desk]` | `[TBD timed backup escalation (`F-028`)]` | Immediate 24/7 Allopathy ER/NICU routing + direct phone alert (`TT-06`) | Audit acknowledgement timestamps & preliminary disclaimer display | Neonatology Clinical Lead + CSO; block live NBS alerting until `F-028` & `F-020` resolved (`HZ-013`) | `[SOP vTBD]` / `TT-06` | `PENDING` |

- **Operator training & attestation required:** Written training completion log per shift role (covering generic push, privacy withdrawal, `108`/`112` fallback, `lifeline_access --revoke`, quarantine, `F-003`/`F-028` escalation) prior to Gate 5. **Current status: `PENDING` (no pilot site contracted or onboarded).**
