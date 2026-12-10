# CivicLens

This edition integrates the original `civiclens-app-main.zip` React/Vite frontend with CivicLens's Node API and shared SQLite database. It keeps the original citizen layout, violet and pink palette, typography, stories, feed cards, bottom navigation, report wizard, activity and profile. Authority and notification screens use the same visual language. The prototype's sample records, simulated voice and random insights have been replaced with real data and operations.

## Run locally

Install Node.js 24+ and Python 3. Run these commands inside the extracted `CivicLens_React` folder. The ZIP includes the compiled frontend, so starting it does not require NPM packages.

```sh
python3 -m pip install -r requirements.txt
npm start
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000). Choose **Create account** for a citizen account. On Windows PowerShell, run `python -m pip install -r requirements.txt`, then `$env:CIVIC_PYTHON = "python"`, then `npm.cmd start`.

## Deploy the full app to Vercel

Vercel runs the frontend and API as a static build plus serverless functions. The Vercel version uses Supabase Postgres and a private Supabase Storage bucket because Vercel's function filesystem is not persistent.

1. Create a Supabase project. In its SQL Editor, run [`supabase/schema.sql`](./supabase/schema.sql).
2. In Supabase Storage, create a **private** bucket named `civiclens-media`. Keep its file-size limit at 4 MB or higher. Do not make this bucket public.
3. Import the public [CivicLens GitHub repository](https://github.com/NithyanandamAA1-56/Civiclens) into Vercel. Keep the project root at the repository root; the checked-in `vercel.json` builds the frontend and configures the API function.
4. Add these environment variables to the Vercel project for Production (and Preview if desired):
   - `SUPABASE_DB_URL`: Supabase's Postgres connection string. Use the Supavisor transaction-pooler URL for serverless deployments.
   - `SUPABASE_URL`: the Supabase project URL.
   - `SUPABASE_SERVICE_ROLE_KEY`: the Supabase service-role key. This is server-only; never prefix it with `VITE_` or put it in frontend code.
   - `CIVIC_AUDIT_KEY`: a persistent 64-character hexadecimal key. Generate one with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"` and paste it directly into Vercel's environment settings. Keep a secure backup; changing it invalidates audit signatures.
5. Deploy from Vercel. After the build succeeds, open the assigned `*.vercel.app` HTTPS URL on phones. Register citizen accounts in the app.

The Supabase free tier may be sufficient for a small trial, but it has storage, database, and availability limits. Check current provider terms and usage before sharing the app broadly. The deployed database and media are separate from the local `data` directory.

To provision an authority account, set `SUPABASE_DB_URL`, `CIVIC_AUDIT_KEY`, and `CIVIC_AUTHORITY_PASSWORD` in a trusted local shell, then run `node scripts/provision-authority.mjs officer@example.org`. The authority password must be 12–128 characters. Never commit these values or send them in chat.

## Public deployment (Render)

The `render.yaml` and `Dockerfile` configure CivicLens as an always-on Render web service. The service uses a persistent disk for its SQLite database and audit key, installs Python/Pillow for photo processing, and enables secure cookies. The persistent disk and always-on service may incur hosting charges; check the provider's current pricing before deployment.

To publish it, push this project to a Git provider account you control, then create a Render Blueprint from that repository and apply the `render.yaml` configuration. Render will provide the public HTTPS URL after the service is healthy. Do not upload the local `data` directory or `.env` files; the Docker build excludes them and the hosted service creates a separate database. Use the public URL on your mobile device. This folder alone cannot produce a public URL until connected to a hosting account.

Provision an authority account locally before signing in as staff. The password must be at least 12 characters. Run account provisioning with the same `CIVIC_DATA` used by the server.

```sh
read -rs CIVIC_AUTHORITY_PASSWORD
export CIVIC_AUTHORITY_PASSWORD
node server.mjs authority officer@example.org
unset CIVIC_AUTHORITY_PASSWORD
```

For Windows Command Prompt, run `python -m pip install -r requirements.txt`, `set CIVIC_PYTHON=python`, then `npm start`. To provision an authority in Command Prompt:

```cmd
set /p "CIVIC_AUTHORITY_PASSWORD=Enter a password of at least 12 characters: "
node server.mjs authority officer@example.org
set "CIVIC_AUTHORITY_PASSWORD="
```

After editing the React code, rebuild it with these commands:

```sh
npm ci --prefix frontend
npm run build
npm start
```

You can reuse the prior full-stack package's SQLite data by stopping its server and copying its whole `data` directory into this project's root, or pointing `CIVIC_DATA` at that directory. The server adds the community tables on startup. Existing reports remain private unless their owners share them while editable. The original prototype's browser-only demo records are separate.

The server defaults to loopback. For shared deployment, run behind an HTTPS reverse proxy and set `CIVIC_SECURE_COOKIE=1`. Set `CIVIC_HOST` if binding to a different address, and `PORT` for a different port. Use one application instance per SQLite data directory and back up the database with a SQLite-aware backup procedure. Preserve the audit key separately with equivalent file permissions. Old prototype browser records are outside this database.

## Requirements and implementation

| Abstract requirement | Implementation |
|---|---|
| Citizen report intake | Text, photos, microphone recording or audio upload, manual coordinates or browser GPS. Tamil, Hindi and English report prompts and text analysis. Other Unicode languages are accepted with manual categorization. A manual transcript can make voice evidence available to text classification. |
| Civic issue coverage | Roads, waterlogging, drain blockages, garbage, water supply, sewage, streetlights, electrical safety, fallen trees, air, noise, public-space safety and traffic. |
| Triage | Weighted multilingual terms and a character-trigram classifier, severity estimate, recommended department, and possible duplicate detection using category, text similarity and distance. Authority approval controls assignment. |
| Image processing | Server-side decoding, dimensions, luminance, edge detail and quality flags with Pillow. Optional semantic hazard analysis runs against an operator-configured Ollama vision model. |
| Tracking and verification | Submitted → assigned → in progress → resolved → citizen verified. The citizen can reopen incomplete work. Authorities record notes and can attach proof. Citizens can edit or withdraw their own unassigned submissions. |
| Notifications | Persistent in-app notifications on submission, comments by another account, progress and resolution. |
| Original community UI | Opt-in sharing, database-backed votes, bookmarks and comments, recent-report stories, editable profile name, activity XP and achievements derived from reports and votes, and local theme/location preferences. |
| Geographic intelligence | Authority radius filter, geographic risk overlay, recurring categories per cell, severity-ranked queue, department throughput and mean time to resolution. |
| IoT | Per-device authenticated drainage water-level endpoint with timestamp deduplication, latest readings, alert thresholds, stale-reading indicators and dashboard polling. |
| Auditing | Transactional hash-linked, HMAC-authenticated blocks for report creation, edits, withdrawal, status transitions and authority provisioning. Server verifies the chain. Citizens see their report timeline. Staff can export the ledger. |
| Access control | Scrypt password hashes with per-account salts, random revocable sessions, HttpOnly cookies, role checks on every protected route, input validation and upload size/type limits. |

## Chennai issue maps

The citizen map and report location picker open on a city-wide Chennai view. Drag to pan across Chennai and nearby areas, use the zoom controls for street detail, and use **Reset to Chennai** to return to the city view. In the report wizard, tapping the map fills the issue latitude and longitude. You can also use GPS or enter them manually. The map search finds existing reports by title or location label.

The authority dashboard starts with a 30 km radius around central Chennai. Staff can change that radius, switch to all areas, or select a risk cell to inspect it. The monitoring radius is a configurable reporting area. It is independent of administrative ward boundaries. OpenStreetMap street imagery requires an internet connection.

## Operations

### Sensor ingestion

Set `CIVIC_SENSOR_KEYS` to a JSON object mapping each device ID to its own randomly generated bearer token of at least 24 characters. Restart the server when changing keys. `POST /api/sensors` accepts water levels and thresholds in centimetres. `taken` is an optional Unix timestamp in milliseconds. A device's repeat submission with the same timestamp is idempotent. Use HTTPS for device traffic outside localhost.

```sh
curl http://127.0.0.1:3000/api/sensors \
  --request POST \
  --header "Authorization: Bearer ${DRAIN_SENSOR_KEY}" \
  --header 'Content-Type: application/json' \
  --data '{"lat":13.4167,"lng":80.1167,"level":75,"threshold":60}'
```

The dashboard displays the most recent reading per device within the query window, flags records older than 15 minutes, and polls every 30 seconds while visible.

### Semantic image analysis

Set `CIVIC_VISION_MODEL` to the name of an installed image-capable Ollama model and set `CIVIC_OLLAMA` if Ollama runs anywhere other than `http://127.0.0.1:11434`. The server sends the uploaded image to the configured service and can use its observations for report triage. If the model is unavailable, the report still saves with verified image quality metrics and a visible service status. Raw report audio is retained as playable evidence. This package has no automatic transcription provider.

### Risk and audit assumptions

Risk is a relative planning score, derived from report severity and a 30-day exponential decay applied to up to 90 days of reports. The most recent sensor measurement from the preceding 24 hours can add risk relative to its configured threshold. Cells are 0.005 degrees in latitude and longitude. A flagged possible duplicate is excluded from recurrence and geographic risk until it no longer links to an active candidate at reassessment. The model has no training history from a municipality, so its scores are not calibrated probabilities. Street basemap imagery uses OpenStreetMap tiles and needs internet access. Cells remain visible when the basemap is unavailable.

The audit implementation is a centralized, signed chain of blocks. It has one operator and no distributed consensus. Database triggers prevent ordinary updates and deletes of ledger entries. Chain verification detects modified records and links. It cannot independently prove completeness if an administrator removes the chain's tail or gains control of the audit key. Retain timestamped ledger exports and their head hashes in separate controlled storage for external comparison. Withdrawal removes media and hides the report from routine views while retaining the historical audit record.

Microphone and GPS access require browser permission and a secure origin such as HTTPS or localhost. In-app notices appear when the user opens Notifications. Sensor hardware and semantic vision require supplied configuration.

## Verification

`npm test` starts disposable instances on a temporary SQLite database. It covers auth, role isolation, validation, duplicates, media bytes and range requests, report lifecycle, notification changes, sensor idempotency, area filtering, persistence over restart and ledger tampering.

The optional Chromium UI check in `test/browser_check.py` uses Playwright. It needs a disposable server with a provisioned authority and these test variables.

```sh
python3 -m pip install playwright
python3 -m playwright install chromium
CIVIC_TEST_URL=http://127.0.0.1:3021 \
CIVIC_TEST_AUTHORITY=officer@example.org \
CIVIC_TEST_PASSWORD='your-disposable-test-password' \
python3 test/browser_check.py
```

Set `CHROMIUM_PATH` to use an existing browser executable. Use an empty disposable data directory because the browser check creates records.

### Upgrade verification

Run `npm test` from the project directory. The tests also exercise category corrections,
anonymous aggregate reporting, duplicate reference privacy, and resolution photo integrity.

## Source and deployment audit

The live Vercel site shows the existing feed, reporting wizard, map, profile and
activity UI. This upgrade uses the saved Chennai Map source package, which already
has a working React frontend, Node server and SQLite schema. The existing deployed
database and deployment configuration were not available in that archive. The
existing Vercel deployment is independent of this package.

The upgrade keeps the existing database schema and adds category correction before
assignment, a community dashboard aggregated only from explicitly shared reports,
and resolution photo verification against the signed audit history. It also adds a
web app manifest and allows browser zoom. The manifest does not provide offline
submission.

The runnable package retains Node and SQLite. The master specification's FastAPI
and PostGIS stack, granular administrator and officer roles, email verification
and recovery, public dataset import, trained hotspot forecasting, external alert
delivery, distributed blockchain, and MQTT hardware integration remain pending.
The existing optional Ollama integration needs a locally installed model.
