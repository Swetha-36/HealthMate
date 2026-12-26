# HealthMate demo on this Mac

Use fictional accounts and records only. The integrated repository is ~/healthprojectbuild/HealthMate. The Desktop starter is separate. The frontend talks to FastAPI over /api/v1 and uses a WebSocket for emergency updates. Only Python connects to PostgreSQL. Both modes below keep FastAPI on this Mac. Neither requires a Supabase API key.

## Reopen the existing Supabase demo

Provisioning is complete on this Mac. Skip setup, recovery, migration and seeding. Keep Docker's local demo on port 8019 separate. Start the following only if the corresponding server has stopped.

Terminal 1 runs FastAPI against Supabase.

```sh
cd ~/healthprojectbuild/HealthMate/backend
.venv/bin/python -m scripts.setup_supabase --serve
```

Terminal 2 runs Expo for this session.

```sh
cd ~/healthprojectbuild/HealthMate/frontend
EXPO_PUBLIC_DATA_SOURCE_MODE=REMOTE EXPO_PUBLIC_API_BASE_URL=http://127.0.0.1:8020/api/v1 npx expo start --web --localhost --port 8081 --clear
```

Open http://localhost:8081 and use Login. The file ~/.healthmate-cloud-credentials.tsv contains the cloud demo accounts. View privately before screen sharing. Use patient1@demo.example, doctor1@demo.example and admin1@demo.example in separate browser profiles. After booking a future weekday visit with Dr Demo 01, reopen the doctor dashboard to refresh All Upcoming. The login token is memory-only. Use fictional records only.

## Local rehearsal

1. Open Docker Desktop and run `docker start healthmate-ceo-db` if the container is stopped. Preserve that container and its volume. The database listens on loopback port 55489.
2. Check http://127.0.0.1:8019/api/v1/health in your browser. If offline, run the following in Terminal and leave it open.

```sh
cd ~/healthprojectbuild/HealthMate/backend
.venv/bin/python -m uvicorn app.main:app --host 127.0.0.1 --port 8019 --no-access-log
```

3. In a second terminal, run the smoke check. It creates one cancelled appointment and audit events per successful run. Use only the isolated fixture. Wait a minute between repeated runs if rate limited.

```sh
cd ~/healthprojectbuild/HealthMate/backend
.venv/bin/python -m scripts.check_ceo
```

4. Start Expo from the integrated frontend. Use the Login screen after onboarding.

```sh
cd ~/healthprojectbuild/HealthMate/frontend
npx expo start --web --localhost --port 8081 --clear
```

5. With screen sharing off, use Finder → Go → Go to Folder and enter `~/.healthmate-ceo-credentials.tsv`. Open locally with TextEdit. Columns are role, email and password. Avoid online viewers and do not send this file. Log in as patient1@demo.example. Search Vijayawada for Demo Lotus Hospital and choose Dr Demo 01, In-Person, a future weekday at 09:00, 10:30, 14:00 or 16:00 IST. Confirm the booking. In a separate browser profile use doctor1@demo.example and check All Upcoming. Use admin1@demo.example to inspect the hospital. Use a separate browser profile per role to avoid mixing local preferences. Remote tokens are kept in memory. Sign in again after reload.
6. The app reads frontend/.env.local. Local demo mode is available by starting Expo with EXPO_PUBLIC_DATA_SOURCE_MODE=LOCAL. Stop Expo with Control-C before switching. Never put a database URL or secret in an EXPO_PUBLIC variable.

## Optional hosted database

Use a dedicated empty Supabase demo project. Verify Data API disabled, SSL enforcement enabled, and PostGIS installed in extensions or public. Save the database CA certificate from Database settings to a permanent local path. In Connect select Session pooler, port 5432, database postgres. Copy the host and username separately. Obtain the project database password privately. If forgotten, check dependent clients before resetting the password in project settings.

```sh
cd ~/healthprojectbuild/HealthMate/backend
.venv/bin/python -m scripts.setup_supabase
```

Enter only the host, username, and absolute CA path when asked. Confirm SETUP DEMO only after checking the project. Enter the password at the hidden prompt. Confirm SEED DEMO after reviewing the destination. This writes schema, synthetic fixtures, grants and a runtime role. The script checks the certificate and hostname. It does not validate dashboard switches. Never weaken TLS to bypass failures. If setup fails after migration, inspect the project first. Steps commit separately. Do not delete or overwrite existing data or credential files to force a retry.

After success run the cloud-backed API in one terminal.

```sh
cd ~/healthprojectbuild/HealthMate/backend
.venv/bin/python -m scripts.setup_supabase --serve
```

In another terminal run the check first. Start Expo only if the check succeeds, after stopping any previous Expo instance.

```sh
cd ~/healthprojectbuild/HealthMate/backend
.venv/bin/python -m scripts.check_ceo --cloud
cd ../frontend
EXPO_PUBLIC_API_BASE_URL=http://127.0.0.1:8020/api/v1 npx expo start --web --localhost --port 8081 --clear
```

Cloud demo accounts use ~/.healthmate-cloud-credentials.tsv. Runtime secrets live in ~/.healthmate-cloud.env. The local API uses backend/.env and its separate local administrator backup is ~/.healthmate-local-admin.env. Protect these files. Never share screenshots containing credentials. Local and hosted datasets are independent. Stop the cloud API and restart Expo without the override to return to local.

## Limits

Loopback works for a browser on this Mac. A physical phone needs a reachable HTTPS API and WSS endpoint. Do not expose the development server publicly. Test on actual devices before presenting. This demo has no verified email invitation flow, staff self-provisioning, reset email delivery, real dispatch, payment settlement or video provider integration. Family additions create separate dependents. Local-only and placeholder features remain. Before real data, review consent, retention, encrypted storage, authentication recovery and MFA, isolation, rate limits, access logs, backup restoration and independent security testing. Keep project administrator credentials separate from the application.
