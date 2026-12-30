# Emergency Lifeline — E2E & Physical-Device QA Matrix

## Backend & Web Real-Auth Matrix (`P3-01`–`P3-10`)

Highest verified environment in this session: **Isolated local SQLite + `httpx.MockTransport` + real JWT auth + Node unit tests + Expo web export**. No live PostgreSQL/PostGIS, live Expo push, live masked calling, or real dispatch was performed.

| ID | Workflow / Guard | Local Contract Status | Notes / Evidence |
|---|---|---|---|
| `P3-01` | Guest transport & retry idempotency | **PASS** (SQLite real auth) | Duplicate `POST /lifeline/transport` with same receipt returns same incident & creates `1` `AmbulanceAssignment`. |
| `P3-02` | Family permission grant & revoke | **PASS** (SQLite real auth) | Permitted family member succeeds; revoked family member returns `403`. |
| `P3-03` | Wrong-site bank desk isolation | **PASS** (SQLite real auth) | `desk_b` cannot verify `bank_a` case (`403`). |
| `P3-04` | Blood proof ownership privacy | **PASS** (SQLite real auth) | Non-owner patient gets `403` on `/cases/{id}/proof`. |
| `P3-05` | Donor accept → QR scan → donated + staff revocation | **PASS** (SQLite real auth) | Full flow works; deleting `lifeline_staff` immediately revokes active JWT (`403`). |
| `P3-06` | Pharmacy lot hold & release ownership | **PASS** (SQLite real auth) | Unrelated user gets `403` releasing another patient's hold. |
| `P3-07` | Pharmacy optimistic version lock | **PASS** (SQLite real auth) | Stale `version` rejected with `409`; current version updates cleanly. |
| `P3-08` | Medical ID QR role gating | **PASS** (SQLite real auth) | `DOCTOR` and `AMBULANCE_STAFF` allowed; `PATIENT` rejected (`403`). |
| `P3-09` | Minimal ops health probe | **PASS** (SQLite real auth) | `GET /lifeline/ops/health` returns 4 non-PHI keys + `Cache-Control: no-store`. |
| `P3-10` | Admin-only ops metrics & leak check | **PASS** (SQLite real auth) | `PATIENT` gets `403`; `HOSPITAL_ADMIN` gets aggregate JSON with zero IDs/emails/phones + `no-store`. |

Additional automated local test coverage (`backend/tests/test_lifeline_pass3.py`):
- Populated `0016 -> 0017` Alembic upgrade preserving existing records, `0017 -> 0016 -> 0017` round-trip.
- Ambulance concurrency (rejects double active assignment) and terminal/backward state guards (`CANCELLED`, `PATIENT_ARRIVED`, `Picked Up -> En Route`).
- Worker lease contention & expired takeover, `429 Retry-After`, `401` credential fast-fail, undecryptable token isolation, `DeviceNotRegistered` cleanup with rotated-token preservation, mid-flight withdrawal race, malformed receipts, and disabled-push `tick()` execution.
- Bridge HTTPS + host allowlist, `RedirectBlocked`, 30s idempotency deduplication, HMAC webhook replay/signature/monotonic transition guards.
- Access-log path redaction canary + `lifeline_synthetic.py` refusing production, port `55489`, missing env flag, or missing confirmation.

## Physical-Device Qualification Matrix (`D01`–`D12`)

All hardware items below are honestly **BLOCKED** pending signed native staging builds (with owner-approved `extra.eas.projectId` and `ios.bundleIdentifier`) and physical Android + iOS devices. **Never call `112` during QA.**

| ID | Scenario | Android | iOS | Required Evidence When Run |
|---|---|---|---|---|
| `D01` | Fresh install, sign-in, donor opt-in & GPS permission grant/deny | **BLOCKED** | **BLOCKED** | Screenshot of graceful denied-GPS message (no crash, redacted coords). |
| `D02` | Push permission grant, token registration (`installationId`), token rotation | **BLOCKED** | **BLOCKED** | Worker log confirming `RECEIPT_OK` without printing token. |
| `D03` | Foreground Lifeline push arrival while on non-Lifeline screen | **BLOCKED** | **BLOCKED** | No duplicate modal alongside `Incoming` poll (deduper check). |
| `D04` | Background tap on Lifeline push notification | **BLOCKED** | **BLOCKED** | Routes strictly to `Lifeline`, never hijacks other routes. |
| `D05` | Cold-start (killed app) tap on Lifeline push notification | **BLOCKED** | **BLOCKED** | Waits for `navReady` & patient session, opens `Lifeline`. |
| `D06` | Coexistence with `MedicineReminderController` alerts | **BLOCKED** | **BLOCKED** | `MEDICINE_REMINDER` opens `MedicineReminder`; `Lifeline` uses `lifeline-alerts` channel. |
| `D07` | Logout / account switch clears pending push navigation & pauses donor | **BLOCKED** | **BLOCKED** | Second user never sees first user's notification route or token. |
| `D08` | Camera QR scan (Blood Desk check-in & Medical ID scanner) | **BLOCKED** | **BLOCKED** | Scan valid QR once, verify duplicate scan rejected (`409`). |
| `D09` | Offline / airplane mode & mid-request retry (guest transport & blood request) | **BLOCKED** | **BLOCKED** | Honest error state, nonce preserved, single server record on recovery. |
| `D10` | Dynamic font scaling (Large Text) + Dark Mode on small phone (`≤390px`) | **BLOCKED** (Web QA passed in Pass 2) | **BLOCKED** | Native screenshots with no clipped CTAs or low-contrast badges. |
| `D11` | Ambulance crew background GPS handoff (Wi-Fi ↔ cellular) | **BLOCKED** | **BLOCKED** | Tracking snapshot updates smoothly; stale timestamp warning if paused >120s. |
| `D12` | Keyboard & screen reader (TalkBack / VoiceOver) traversal | **BLOCKED** | **BLOCKED** | Confirm 44×44 hit areas, clear labels, logical focus order. |
