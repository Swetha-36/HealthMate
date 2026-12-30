# 06 · Clinical Governance Review Packet & Unsigned Decision Forms

> **Status:** **UNSIGNED PREPARATION PACKET (`Mode A`).** Zero clinical approvals, protocol endorsements, or hazard acceptances exist. Every threshold cited below from current code (`dineshwin@5770bd8` working tree) is a **historical observation to review — NOT an approved clinical protocol**. A non-clinical owner **cannot** accept a clinical hazard.

## 1. Key Conflict & Safety Callouts (Read First)

1. **`F-003` — Active Regulatory Mismatch (Blood Donor Rules):**
   - `backend/app/routers/lifeline.py:381` defaults all non-SDP cooldowns to `90 days` (misses `120 days` female whole-blood rule) and `14 days` flat for SDP.
   - `frontend/src/features/lifeline/Blood.js:948` displays a flat `"I weigh 45 kg or more"` checkbox (misses `>=50 kg` SDP/apheresis and `>55 kg` / `>=55 kg` 450 mL WB thresholds).
   - **New source conflict flagged `2026-12-29` (`CD-002`):** `A4/07-applicability.md` states **`7 days`** SDP→WB (with full red-cell reinfusion), whereas current secondary blood-centre summaries cite **`28 days`** SDP→WB (with full reinfusion; `90 days` if incomplete). Blood-Centre MO + Legal Counsel **must** confirm from the Gazette original of **Drugs & Cosmetics Rules 1945 Schedule F Part XII-B** and the latest **NBTC** edition before engineering codes `RT-003`.
2. **`F-015` — Adult-Only Vitals Bounds Block Critical Hypoglycemia & Pediatric Weights:**
   - `backend/app/services/vitals_service.py:25` rejects `GLUCOSE <30 mg/dL` and `WEIGHT <20 kg` with HTTP `422` (confirmed in `IV-003`: `BG=22`, `WT=8` rejected).
3. **`F-028` — Single-Channel NBS Alerting:**
   - `newborn_screening_service.py` sets `doctor_alerted=True` by inserting a DB `Notification` row only — zero acknowledgement SLA timer, retry, SMS/phone escalation, or backup neonatology desk if the pediatrician is offline.
4. **`F-026` — Intended Use / SaMD / Telemedicine 2020 AI Boundary:**
   - Quantitative thresholds + automated flags (`NBS`, `Vitals`, `Pregnancy`, `MedMini`) coexist with "educational" disclaimers without a signed CDSCO MDR-2017 SaMD determination or Telemedicine 2020 RMP oversight review.

## 2. Specialty Review Cover Sheets (Cross-Referenced to CSV Registers)

Full per-row worksheets live in [06-clinical-decisions.csv](06-clinical-decisions.csv) (`CD-001`–`CD-020`) and [06-hazards.csv](06-hazards.csv) (`HZ-001`–`HZ-020`).

| Review Owner | Required Scope | Decisions Requested | SOP / Evidence Required | Current Outcome |
|---|---|---|---|---|
| **Blood-Centre Medical Officer** (`APR-10`) | `CD-001`–`CD-006`, `F-003`, `LF02`–`LF05`, `LF09` | Approve component-, sex-, and bag-volume-specific donor rules (or blank bank-entered review dates); resolve **`7d vs 28d`** SDP→WB; set `24h` refresh, `5→20 km` expansion, `2h` case TTL, after-hours desk SLA, maker/checker direct issue, and inter-bank handoff. | Licensed Blood-Centre SOP vTBD + Gazette Schedule F XII-B check + `TT-01` outcome. | **`PENDING`** (`CD-001`, `CD-003` **`FAIL - PENDING CHANGE`**) |
| **Responsible Pharmacist** (`APR-11`) | `CD-007`–`CD-008`, `LF08`, `LF10`, `F-004` | Approve `15-min` stock freshness gate, unit conventions, batch/expiry/recall controls, `10-min` non-dispensing hold validity, Rx verification authority (`F-004` staff role), and shift variance reconciliation. | Retail/Hospital Pharmacy SOP vTBD (Sch H/H1/X) + `TT-05` outcome. | **`PENDING`** |
| **Emergency & Ambulance Dispatch Leads** (`APR-12`) | `CD-009`–`CD-010`, `CD-020`, `F-001`, `F-002`, `F-005`, `F-011`, `F-016` | Confirm `10-min` ER bed hold, `120s` stale-GPS rule, `2h` legacy SOS QR expiry, assignment/cancellation crew reuse (`F-005`), cross-site boundaries (`F-011`), `transport_only` fallback, and downtime dispatch roster. | Ambulance Dispatch & ER Handover SOP vTBD + `TT-04` outcome. | **`PENDING`** |
| **Platform, Security & Operations Leads** (`APR-03` / `APR-04`) | `CD-011`–`CD-012` | Assess `45s` worker heartbeat stale (`20s` lease), `30s` bridge dedupe, `±300s` webhook replay window, alerting time windows (`F-022`), and staffed on-call response SLA. | On-call Runbook vTBD + `ST-08`/`ST-12` + `TT-01`. | **`PENDING`** |
| **Neonatology & Pediatric Hepatology Leads** (`APR-13`) | `CD-013`–`CD-016`, `F-015`, `F-020`, `F-028` | Review CCHD SpO₂ cutoffs (`<90%`, `90–94%`, `>3%`), neonatal hypoglycemia (`<20`, `<45 mg/dL` + missing gestational-hour stratification), sepsis CRP (`>12 mg/L` assay variability), direct bilirubin (`>1.0 mg/dL` + 6-swatch stool card / 60-day Kasai window), guardian communication, and timed backup escalation (`F-028`). | Versioned IAP/NNF/ISPGHAN/AAP/CDC citations + lab assay spec + `TT-06`. | **`PENDING`** |
| **Clinical Safety, Cardiology & OB-GYN Leads** (`APR-09` / `APR-14`) | `CD-017`–`CD-019`, `F-015`, `F-026` | Separate adult vs. pediatric vitals & critical-low ER escalation (`F-015`), validate BP crisis (`>=180/120`) / Stage 2 (`>=140/90`) / preeclampsia warnings, Naegele `280d` (`1–42w`) & `RED`/`AMBER`/`GREEN` symptom triage, and CDSCO intended-use boundary. | Versioned AHA/ACC/FOGSI/WHO ANC citations + CSO protocol. | **`PENDING`** (`CD-017` **`FAIL - PENDING CHANGE`**) |
| **Medical Director & Cross-Functional Panel** (`APR-08` + panel) | **All `HZ-001`–`HZ-020`** incl. medicines (`HZ-011`), diagnostics (`HZ-015`), home care (`HZ-016`), telehealth (`HZ-017`), AI voice (`HZ-018`), accessibility (`HZ-019`), persistent doctor access (`HZ-020`) | Reconcile cumulative risk, unverified RMP credentials (`CLN-006`), caregiver vetting, English-only red flags / AI hallucination controls, and remaining manual safeguards before pilot authorization. | Panel minutes + site-specific residual risk acceptance. | **`PENDING`** |

## 3. Unsigned Clinical Decision & Sign-Off Forms *(Do Not Pre-Fill Names or Approvals)*

Each accountable specialist returns a separate attributable record stored **outside** the public repository, referenced in [07-approvals.csv](07-approvals.csv) by restricted document ID only:

```text
DECISION RECORD TEMPLATE (UNSIGNED — NOT AN APPROVAL)
----------------------------------------------------
Record ID / Linked CD or HZ IDs : [CD-___ / HZ-___]
Candidate Manifest SHA-256      : [UNBOUND — CT-000 OPEN]
Named Site Code & Clinical Scope: [SITE_CODE / SERVICE_SCOPE / EXCLUDED_POPULATIONS]
Authoritative Source & Version  : [SOP / Guideline / Gazette citation + version + date]
Reviewer Role & Verified Reg #  : [ROLE — store identity/reg cert outside public repo]
Decision (select one)           : [ ] PENDING  [ ] APPROVED  [ ] APPROVED WITH CONDITIONS  [ ] REJECTED  [ ] EXPIRED
Conditions / Required Changes   : [NONE / LIST]
Dissent / Minority Opinion      : [NONE / RECORD VERBATIM]
Expiry / Review Date (UTC)      : [YYYY-MM-DD]
Invalidation / Retest Triggers  : [Any change to threshold, UI wording, vendor, site, or code]
Restricted Signature Ref & UTC  : [BLANK — EXTERNAL SYSTEM REF ONLY]
```

## 4. Dissent & Invalidation Governance

- Recorded dissent **must** remain visible beside any panel approval and cannot be averaged away.
- Any modification to clinical thresholds, age/sex logic, wording/disclaimers, site staffing, notification vendor, or frozen build manifest **immediately invalidates** affected approvals (`EXPIRED` → re-review required in a new run ID).
