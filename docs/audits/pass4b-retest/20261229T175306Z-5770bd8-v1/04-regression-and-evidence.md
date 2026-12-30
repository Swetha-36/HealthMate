# 04 · Independent Regression Evidence & Reproduction Log

## 1. Fresh Isolated Verification Runs (`2026-12-29`)

| Ref | Command / Scope | Environment | Result | Warnings / Limits |
|---|---|---|---|---|
| **R-001** | `find docs/audits` + `shasum -a 256 -c /tmp/hm-pass4-meta/manifest.sha256` | Local macOS shell | **`PASS4_MANIFEST_MATCH=OK`** (414/414 files unchanged); **`docs/audits/pass4b/` missing (`CT-000`)** | Proves no Pass 4B code candidate was created yet |
| **R-002** | `alembic heads` + `uv pip check --offline` + `pytest -p no:cacheprovider -q tests/test_lifeline.py tests/test_lifeline_pass3.py tests/test_security_hardening.py` | Fresh `mktemp -d` SQLite, all provider env vars blank/`0`, `PYTHONDONTWRITEBYTECODE=1` | **`0017_lifeline_pass3_ops (head)`**, `81` packages compatible, **`17 passed, 0 failed`** (`18.39s`) | `15` warnings (`1×` Starlette `httpx2`, `13×` `slowapi` `asyncio.iscoroutinefunction` Py 3.16, `1×` Alembic `path_separator`); SQLite only, mocked HTTP |
| **R-003** | `node --test frontend/tests/lifeline.test.mjs` | Local Node.js | **`6 passed, 0 failed`** (`152.8ms`) | Unit tests only; `frontendApiIntegration.test.mjs` not run (loopback `:8019` blocked); no native OS test |
| **R-004** | Inline read-only defensive probes against fresh temp SQLite `TestClient` (zero repo edits) | Fresh `mktemp -d` SQLite (`task-4292`) | **9/9 sampled findings independently reproduced OPEN** (verbatim lines below) | Ordinary benign synthetic fixtures only; no exploit payloads |
| **R-005** | Static review cross-check of Pass 4 cited lines | Working tree (`5770bd8` + uncommitted Pass 1–3) | All remaining findings unchanged because manifest matches Pass 4 byte-for-byte | Static inspection only; external legal/clinical/vendor evidence absent |

## 2. Verbatim Sanitized Probe Outputs (`R-004`)

```text
F-001_STAFF_QR_EXPOSED: 200 True
F-004_PATIENT_ADVANCE_RX: 200 None
F-005_CANCEL_LEAVES_ASSIGNMENT: 200 amb= Available assign= Assigned
F-002_WS_AFTER_CANCEL: got_snapshot=True closed=False
F-006_ORM_QR_DEFAULT_TRUE: True
F-009_NBS_PATH_REDACTED: False
F-010_MAPS_PHOTO_UNAUTH_STATUS: 503
F-015_REJECT_BG_22: True REJECT_WT_8: True
F-018_BLANK_ALLOWLIST_ACCEPTS_ANY_HTTPS: True
```

*(Note on `F-004_PATIENT_ADVANCE_RX: 200 None`: HTTP `200` confirms the `PATIENT` role was authorized through the endpoint; `None` reflects only that the response payload did not wrap the object under key `"order"` — verify the exact JSON key and persisted status transition during the future Pass 4B retest.)*

## 3. Reconciliation Against Pass 4 Register (`10-findings-and-remediation.csv`)

- **CSV SHA-256:** `1a0b077f43bc284c21c6a46cfde340294e9b0949094e4508c588aea7408a0dfe`
- **Total unique parent IDs:** `28` (`F-001`–`F-028`, each once)
- **Severity counts:** `17 High`, `9 Moderate`, `2 Low` *(exact match to brief)*
- **Priority counts:** `5 P0 Immediate` (`F-001`–`F-005`), `18 P1` (`16` Pre-Pilot + `F-014` Pre-Production + `F-018` Pre-Providers), `5 P2` (`3` Pre-Staging `F-013, F-022, F-027` + `2` Pre-Pilot `F-019, F-023`) *(exact match to brief)*
- **Conservative gate reconciliation:** `AUDIT/01` stop rule mentions `F-001`–`F-004`, while `AUDIT/10` marks `F-001`–`F-005` as P0 — all **five** retained as P0. `AUDIT/11` staging candidate lists `F-001`–`008`, `F-010`–`012`, `F-014`, while `AUDIT/01` also cites `F-009` — conservatively treat `F-009`, `F-013`, `F-022`, and `F-027` as pre-staging checks as well.

## 4. `LF01–LF10`, `P3-01–P3-10` & `D01–D12` Cross-Check

- **Lifeline surfaces (`LF01`–`LF10`):** Unchanged since Pass 4 (`R-001`); `LF04` (`F-003`), `LF06` (`F-005`, `F-018`), and `LF07` (`F-001`, `F-006`, `F-016`) retain active High/Moderate defects.
- **Pass 3 checks (`P3-01`–`P3-10`):** All 10 local SQLite contracts reproduced in `R-002` (`17/17` scoped backend tests pass). Note `P3-08` tests Lifeline `/card` only — it does **not** cover legacy SOS `F-001`.
- **Device matrix (`D01`–`D12` Android + iOS):** **All 24 OS-specific cells remain `BLOCKED`** (no signed native builds, no `extra.eas.projectId` / `ios.bundleIdentifier`, no physical hardware).
