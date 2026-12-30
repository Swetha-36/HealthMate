# 11 · Independent Release Gates & Human Sign-Off Register

> **Rule:** Each gate is evaluated independently using **PASS / FAIL / BLOCKED** (evidence) and **GO / CONDITIONAL GO / NO-GO** (release recommendation). Never average gates into a readiness percentage. **No human approvals exist yet** — all sign-off cells remain deliberately blank until authorized stakeholders sign.

## 1. Independent 6-Gate Evaluation

| Gate | Evidence Status | Release Recommendation | Evidence Summary | Minimum Evidence Required to Advance |
|---|---|---|---|---|
| **1. Local engineering** | **PASS** *(scoped isolated suite)* | **CONDITIONAL GO** *(local synthetic dev only; external providers OFF; stop if real data touches dev)* | `57/57` backend `pytest` (`17/17` scoped + `15` classified warnings), `76/76` pure frontend unit tests, `0` lint errors, `0017` SQLite migration round-trip, `3,193`-module web export, `manifest.sha256` intact. | Resolve `F-001`–`F-008`, `F-010`, `F-011`, `F-012`, `F-014` (`requirements` lockfile + `expo-constants` + `edge-tts` decision) before cutting a staging candidate. |
| **2. Staging (PostgreSQL + PostGIS)** | **BLOCKED** | **NO-GO** | Disposable PostGIS container & runtime-role DB unavailable in this sandbox (`55489` untouched). | Isolated PG16+PostGIS `alembic upgrade head`, `hm_runtime` least-privilege DML test, concurrent row-lock tests (blood final unit, ambulance double-accept, stock count vs hold), `preflight` exit `0`, encrypted backup + timed restore drill proving RPO/RTO. |
| **3. External providers** | **BLOCKED** | **NO-GO** | Mocked HTTP only. Missing `extra.eas.projectId`, `ios.bundleIdentifier`, APNs/FCM keys, masked-calling vendor contract/creds/allowlist, DPAs, and PII scrubbing for Gemini/TTS. | Signed DPAs & region verification for each enabled vendor; live sandbox ticket+receipt+fallback tests for Expo/APNs/FCM; live masked-call sandbox + HMAC webhook test with explicit `LIFELINE_BRIDGE_ALLOWED_HOSTS`; PII scrub/consent gate on Gemini/TTS (or keep disabled). |
| **4. Devices (Android + iOS)** | **BLOCKED** | **NO-GO** | Web viewport QA only (Pass 2 `LOCAL`). No signed native builds or physical Android/iOS hardware. | Signed staging builds (owner-approved app identity) + passed `D01`–`D12` evidence separately on Android & iOS (or documented explicit exclusion of an OS). |
| **5. Controlled pilot** | **BLOCKED** | **NO-GO** | High findings `F-001`–`F-008` open, `F-003` mismatch with India donor rules, `F-026` SaMD/AI classification pending, `F-028` NBS escalation gap, absent privacy notices/DPDP Phase 3 plan/CERT-In PoC, absent facility SOPs & Gates 2–4 blocked. | All prior gates PASS; Blood-Centre Medical Officer & Clinical Safety Officer sign-off on [06-clinical-decisions.csv](06-clinical-decisions.csv); legal/privacy approval of [07-applicability.md](07-applicability.md) & [05-privacy-impact.md](05-privacy-impact.md); named pilot staff, after-hours escalation, training, stop rules, and explicit owner launch authorization. |
| **6. Production** | **BLOCKED** | **NO-GO** | All pilot blockers open plus zero load test, live incident drill, external penetration test, or supply-chain SBOM/advisory review. | Completed pilot review with patient-safety outcomes, load & failover evidence, independent external penetration test (separately scoped), automated dependency/SBOM CI, CERT-In 180-day India log store + NTP sync verified, and accountable executive sign-off. |

## 2. Explicit Scope Note for Local Conditional Go

- **Permitted scope:** Isolated developer machines / CI using synthetic fictional data only (`LIFELINE_PUSH=0`, empty `LIFELINE_BRIDGE_*`, empty `GEMINI_API_KEY` / `SARVAM_API_KEY` / `FISH_API_KEY` / `GOOGLE_MAPS_API_KEY`, SQLite or disposable non-`55489` DB).
- **Disabled capabilities:** Real push notifications, real masked calls, live emergency dispatch, external AI/TTS forwarding, production authentication, payments, WebRTC video.
- **Stop rule:** Stop immediately if real patient data, production tokens, or unapproved external endpoints are observed in local/dev logs or storage.
- **Owner / Expiry:** Product & Engineering Owner — expires automatically upon any staging deployment or next code change touching auth/consent/clinical logic (re-run Pass 4 delta review).

## 3. Blank Human Sign-Off Register *(No Approvals Granted in This Audit)*

| Role | Scope / Artifact | Decision | Signature / Name | Date (UTC) |
|---|---|---|---|---|
| **Product / Engineering Owner** | App identity (`MediConnect` vs `HealthMate`), `provider-app/` fate, Gate 1–6 | `[PENDING]` | `[BLANK]` | `[BLANK]` |
| **Security Lead / External Assessor** | `03-controls.csv`, `04-access-matrix.csv`, separate pen-test report | `[PENDING]` | `[BLANK]` | `[BLANK]` |
| **DPO / Privacy Lead** | `05-processing-register.csv`, `05-privacy-impact.md`, retention schedule | `[PENDING]` | `[BLANK]` | `[BLANK]` |
| **Indian Legal & Regulatory Counsel** | `07-applicability.md`, DPDP, CERT-In, CDSCO SaMD, Telemedicine | `[PENDING]` | `[BLANK]` | `[BLANK]` |
| **Clinical Safety Officer** | `06-clinical-hazards.csv`, `06-clinical-decisions.csv`, NBS/vitals/pregnancy | `[PENDING]` | `[BLANK]` | `[BLANK]` |
| **Blood-Centre Medical Officer** | Donor cooldown/weight rules (`F-003`), blood desk SOP (`LF02`–`LF05`, `LF09`) | `[PENDING]` | `[BLANK]` | `[BLANK]` |
| **Operations / SRE Lead** | `08-operations-and-tabletops.md`, CERT-In PoC, 180d logs, backups, RPO/RTO | `[PENDING]` | `[BLANK]` | `[BLANK]` |
| **Hospital & Pharmacy Partner Leads** | Pilot MoUs, staffing SLAs, shift stock-count SOP (`LF06`, `LF09`, `LF10`) | `[PENDING]` | `[BLANK]` | `[BLANK]` |
