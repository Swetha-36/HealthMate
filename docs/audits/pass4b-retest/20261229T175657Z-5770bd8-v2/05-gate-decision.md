# 05 · Independent 6-Gate Decisions (`v2` Read-Only Retest)

| Gate | Evidence Status | Release Decision | Strongest Evidence Layer | Blocking Finding IDs |
|---|---|---|---|---|
| **1. Local engineering** | **PASS** *(baseline unchanged regression)* · **FAIL** *(no Pass 4B candidate / open P0–P2 code defects)* | **NO-GO** *(for Pass 4B promotion)*; **CONDITIONAL GO** *(local synthetic dev only, external providers OFF)* | Isolated SQLite (`57/57` backend pytest + `15` harness probes), Node (`76/76` pure unit), `expo lint` clean, web export `3,193` modules | Missing `docs/audits/pass4b/` candidate; `F-001`–`F-006`, `F-009`, `F-010`, `F-013`, `F-016` |
| **2. Staging (PostgreSQL + PostGIS)** | **BLOCKED** | **NO-GO** | None (Docker / disposable PostGIS unavailable; port `55489` untouched) | `F-001`–`F-014`, `F-022`, `F-024`, `F-027` + PG concurrency/runtime-role tests |
| **3. External providers** | **BLOCKED** | **NO-GO** | `httpx.MockTransport` only (not accepted as provider validation) | `F-007`, `F-010`, `F-012`, `F-018` + EAS `projectId`, APNs/FCM, bridge creds, DPAs |
| **4. Devices (Android + iOS `D01`–`D12`)** | **BLOCKED** | **NO-GO** | Web viewport QA (Pass 2) + JS unit tests only (not accepted as hardware qualification) | `F-008`, all 24 OS cells (`D01`–`D12` Android + iOS), `ios.bundleIdentifier` & signing |
| **5. Controlled pilot** | **BLOCKED** | **NO-GO** | Unremediated baseline only | All `21` Pilot Blockers + `F-019`/`F-023` + clinical/MO/DPO/legal sign-offs |
| **6. Production** | **BLOCKED** | **NO-GO** | Unremediated baseline only | All above + `F-014` (lockfile/SBOM/official TTS), load test, live drills, external pen-test |

## Scope Limits & Highest Verified Environment
- **Highest verified environment:** Isolated local SQLite + `httpx.MockTransport` + Node.js pure unit tests + Expo web export (`3,193` modules).
- **Automated verification limits:** Cannot verify PostgreSQL/PostGIS concurrency, `hm_runtime` role separation, encrypted backup restore, live push/call/AI/email/maps behavior, native OS notifications/cameras/GPS/accessibility (`D01`–`D12`), clinical safety acceptability, legal compliance, or independent human security assurance.
- **No sign-offs granted:** Zero clinical, legal, regulatory, or external security approvals are issued by this verifier.

## Remaining Human Decisions Required
1. **Engineering Lead:** Run the Pass 4B **Implementation Session** (remediating `RT-001`–`RT-028`), generate `docs/audits/pass4b/<RUN>/06-candidate-manifest.sha256`, and freeze a candidate for re-verification.
2. **Product Owner:** Confirm app identity (`MediConnect` vs `HealthMate`), approve `ios.bundleIdentifier` & `extra.eas.projectId`, and resolve `provider-app/README.md` (`RT-013`).
3. **Blood-Centre MO & Clinical Safety Officer / Neonatologist:** Sign off donor intervals & weights (`RT-003`), pediatric/critical-low vitals escalation (`RT-015`), NBS backup SLA (`RT-028`), and clinical guidelines.
4. **DPO & Indian Legal Counsel:** Supply DPDP Phase 3 / SPDI / CERT-In (`RT-025`) / CDSCO SaMD & Telemedicine 2020 opinion (`RT-026`), parental consent (`RT-020`), retention schedule (`RT-024`), and processor DPAs (`RT-007`).
5. **SRE & External Assessor:** Stand up disposable PostGIS staging (`RT-027`, backup/restore drill `RT-024`) and schedule an independent external penetration test prior to production.
