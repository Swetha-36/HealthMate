# 05 · Updated Independent Release Gates & Verification Limits

## 1. Independent 6-Gate Decisions (Post-Retest)

| Gate | Evidence Status | Release Recommendation | Change vs. Pass 4 | Blocking Ticket IDs |
|---|---|---|---|---|
| **1. Local engineering** | **PASS** *(baseline regression only)* · **FAIL** *(Pass 4B candidate handoff missing)* | **NO-GO** *(for Pass 4B promotion)* / **CONDITIONAL GO** *(local synthetic dev only, external providers OFF)* | Added `CT-000` (missing Pass 4B implementation & frozen candidate manifest) | `CT-000`, `CT-001`–`CT-005`, `CT-013` |
| **2. Staging (PostgreSQL + PostGIS)** | **BLOCKED** | **NO-GO** | Unchanged — no fixes applied, no disposable PostGIS evidence | `CT-000`–`CT-012`, `CT-014`, `CT-022`, `CT-024`, `CT-027` |
| **3. External providers** | **BLOCKED** | **NO-GO** | Unchanged — mocked HTTP only, no DPAs/keys/`projectId`, `F-018` open | `CT-007`, `CT-010`, `CT-012`, `CT-018` + vendor DPAs |
| **4. Devices (Android + iOS `D01`–`D12`)** | **BLOCKED** | **NO-GO** | Unchanged — zero signed native build or hardware observations | `CT-008`, `D01`–`D12` (both OSes), app identity/signing |
| **5. Controlled pilot** | **BLOCKED** | **NO-GO** | Unchanged — all P0/P1 findings & owner approvals still open | `CT-001`–`CT-012`, `CT-015`–`CT-017`, `CT-019`–`CT-021`, `CT-023`–`CT-026`, `CT-028` |
| **6. Production** | **BLOCKED** | **NO-GO** | Unchanged — pilot, load test, pen-test, SBOM/lockfile, CERT-In & owner sign-offs absent | All above + `CT-014`, external pen-test, load/restore drills |

## 2. Explicit Limits of This Automated Verification

1. **Missing implementation session:** No Pass 4B code changes or frozen candidate manifest (`06-candidate-manifest.sha256`) were supplied; retest ran against the unchanged Pass 4 baseline (`PASS4_MANIFEST_MATCH=OK`).
2. **Database & concurrency:** All backend checks ran on single-writer isolated SQLite (`alembic head 0017_lifeline_pass3_ops`), **not** PostgreSQL/PostGIS with real concurrent row locks, `hm_runtime` role separation, or encrypted backup/restore drills.
3. **Simulated providers:** Expo Push, Masked Calling Bridge, Gemini, Sarvam, Fish, Google Maps, SMTP, and WebRTC remain mocked or disabled; zero live provider delivery or privacy guarantees were verified.
4. **No physical devices:** Pure Node unit tests (`6/6` Lifeline) and prior Pass 2 web QA **do not** substitute for Android/iOS physical-device qualification (`D01`–`D12`).
5. **No non-technical approvals granted:** Automated verification cannot grant clinical sign-off (`F-003`, `F-015`, `F-028`), legal/regulatory approval (`F-020`, `F-021`, `F-025`, `F-026`), or independent external security certification.
6. **No mutations performed:** Zero edits to app source, existing tests, Pass 4 audit files, migrations, lockfiles, configs, or live infrastructure.

## 3. Next Required Action

Run the **Pass 4B Implementation Session** first (fixing at minimum Wave A `CT-001`–`CT-005`, then Waves B–D, and producing `docs/audits/pass4b/<run>/06-candidate-manifest.sha256`), then re-run this independent verification reviewer against that frozen candidate manifest.
