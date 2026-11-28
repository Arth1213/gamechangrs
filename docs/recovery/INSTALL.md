# Installation and recovery runbook

## Guided Mac installer

The [guided installer](../../recovery/installer/README.md) and [service pre-setup checklist](../../recovery/installer/PRE-SETUP.md) prepare the November 27 recovery set, including the newer Lovable export. They automate archive verification, private file recovery, clean source checkout and opt-in dependency preparation. Database/Auth/Storage/Edge restoration remains an explicitly guarded operator step; this is not an unattended production restore. Existing backups and local work are preserved.

November 27, 2026 follow-up to November 26 captures. Stage 4 completed an isolated core restore, corrected the destination-guard review finding, and closed the Storage coverage gate through a later signed-in enumeration and content comparison. See [the actual drill procedure](STAGE4_DRILL.md), [restore limits](../verification/2026-11-26-stage-4-restore.md) and the subsequent [Stage 5 publication record](../verification/2026-11-27-stage-5-release.md). Off-device backup and external provider operation remain separate gates. Git, a successful build and an API health response alone do not prove recoverability.

## 1. Select and verify the source

Use the exact source commit in the eventual completed recovery manifest, not whichever version of `main` is newest. Stage 5 consolidated and pushed the candidate to GitHub main, including the reviewed API dependency fix at `0d5b842fa3a4950b0864eb1884c28eed1f67f7db`. Later closing documentation does not change application code. Original main `2d265a3553932288bd634002218d38f0e9d92041` is retained as `backup/pre-stage5-main-20261127`; this is a historical rollback reference, not the current install target. GitHub source alone still does not recover private live data, files, credentials or provider ownership.

Use a new empty destination outside existing checkouts. Verify the archive SHA-256, Git bundles (`git bundle verify`), source commit and private artifact manifests before extracting or restoring. An incomplete manifest, absent archive, failed hash or missing independent decryption key means **stop**. Retain all original worktrees and snapshots.

The Stage 1 preservation directory is recorded in [START_HERE](../../START_HERE.md). Its full local archive SHA-256 is `bfbd65eb7e04c4a41b81b6652a1228e883aa7e91fc83799359228f91e2892c93`; companion archive SHA-256 is `5a4eeb5d26be07e772cf2eabc39c39d610165b9c8cb13c115e06f4cf4345048b`. Those archives are unencrypted local safety copies, contain sensitive material, and do not contain the later candidate changes. Do not upload them unencrypted.

## 2. Install pinned dependencies in the fresh checkout

Validated candidate runtimes: Node 25.8.0, npm 11.11.0, Python 3.12.14. These record what was tested, not a guarantee for another runtime. Supabase CLI 2.84.2 and the dedicated Colima/Docker/Supabase restore stack were exercised in Stage 4. Portable backup encryption and independent key recovery are not yet tested.

From the fresh repository root:

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm --prefix bay-area-u15 ci --ignore-scripts --no-audit --no-fund
python3.12 -m venv bay-area-u15/ml/.venv
bay-area-u15/ml/.venv/bin/python -m pip install -r bay-area-u15/ml/requirements.lock
npm run recovery:migrations
npx tsc --noEmit -p tsconfig.app.json
```

Do not build or serve the recovery frontend at this step. The tracked `.env` targets production; an ordinary `npm run build` embeds that configuration into its output even though building itself does not contact the backend. Use the isolated environment-loading procedure in STAGE4_DRILL.md and verify active Auth/API origins. Stage 3's `dist` is not an isolated recovery artifact. Stage 4's separate build exercised local Auth and proxy requests in the browser.

Install the locked worker Playwright browser in that new environment when the restore drill is authorized. Demonstrate an offline Chromium launch before claiming ingestion/PDF prerequisites work. Do not run ingestion, queue processors, learning, publication, or mail commands as installation tests. Existing lint debt is separately recorded; do not describe this candidate as lint-clean.

## 3. Reconcile the live service identities first

Read [SERVICES.md](SERVICES.md). The signed-in audit identifies Lovable-managed `snlut…` as production Auth/main-app, and Render's analytics database as `azgeb…`. The separate CLI target `tpieg…` has a different function inventory and unresolved future role. Do not change URLs/keys to make that discrepancy disappear. A frontend Auth key must match the Auth project validating analytics API user tokens; the analytics PostgreSQL database can legitimately be a different project.

Inventory Google OAuth client ownership/redirects, Edge Function deployment/config, Storage, Render environment names/settings, Lovable connected branch/published build and email/AI providers. Credential names or function status are not proof that the credential works. Recover values only through owner-authorized secret storage or regeneration. Never paste them into Git, logs, reports or a chat transcript.

## 4. Capture and restore in isolation

Capture the actual live main-app project plus analytics, preserving Auth UUIDs, access grants, schema, roles/policies and application data. Include Storage **object bytes**, metadata, policies and settings. [Supabase database backups omit Storage object bytes](https://supabase.com/docs/guides/platform/backups). Record capture start/end times, counts, hashes and any cross-service consistency gap. Request approval before any write pause, paid staging resource or credential change.

Restore into a fresh local Supabase stack or explicitly approved isolated staging account. Plain PostgreSQL does not supply Auth, Storage or Edge Functions. Before any restore/migration, verify both capture manifests, independently recorded container/volume and cluster identities, empty application/Auth/Storage data, and the pre-provisioned marker. Do not create a marker merely because a server responds on the expected local port. Follow the corrected gate in STAGE4_DRILL.md. Avoid a raw `supabase db push`: migrations belong to two distinct databases, and the historical duplicate is explicitly excluded.

`migration-manifests/ownership.json` is the ownership authority. `npm run recovery:migrations` audits paths, ownership and file hashes without connecting to a database. Analytics has one base schema plus its migration list; main-app has its own list. For an existing restored snapshot, compare migration tracking/checksums and actual schema before applying only needed changes. The legacy `db:apply:*`/`--baseline-existing` helpers are not a validated restore entry point and can load old defaults. Do not run them in a recovery drill without a separately tested explicit-target procedure.

Stage 5 applied minimal reviewed SQL directly to live `snlut…`: restricted role policy/RPC access and created `contact_submissions` with service-only access. This was not a CLI migration-history push. November 26 snapshots predate that repair; compare actual schema before applying anything and include the new table/policies/functions in Stage 6 captures. The required onboarding function was separately deployed; optional report-chat/PDF Edge functions remain inactive. Recreate the documented Render browser/PDF build configuration in SERVICES.md, and verify it rather than assuming `npm ci` installs Chromium.

## 5. Validate isolated configuration

Copy `recovery/env/frontend.env.example` and `recovery/env/analytics.env.example` into a private directory outside the repository; set mode `600`. Fill them with the new isolated endpoints and **local** public Auth key. The example placeholders intentionally fail. Keep AI/email credentials empty and learning/local-ops UI explicitly disabled.

```sh
npm run recovery:check -- --frontend-env /absolute/private/frontend.env --api-env /absolute/private/analytics.env
```

This command only checks explicit file syntax, migration coverage and structural local-only settings. It neither starts services nor proves key validity/database isolation. Passing output intentionally says `isolationVerified: false` and `credentialsVerified: false`.

The agreed local interface is frontend `127.0.0.1:8080` → `/cricket-api` → API `127.0.0.1:4010`. The frontend/API must share one isolated Auth origin; analytics must use a separate isolated database. A real HTTP proxy test verifies the port/path forwarding contract.

**Structural preflight is not the startup gate.** Existing API startup loads `.env` from the current/parent directory and listens on all interfaces; ordinary Vite startup loads repository environment files. Do not run plain `npm run dev` or `api:start` with backed-up production environments present. Stage 4's private launcher and recorded procedure establish a clean environment, empty env-file cwd, explicit Tailwind paths, local guards and actual database identity checks. Review and adapt that procedure for a new machine; a green structural preflight is insufficient.

Stage 4 booted all 12 candidate Edge Functions locally from saved ESZIP bundles and exercised local authorization/validation and a contact write. Keep schedulers/webhooks and external provider calls disabled. This does not establish deployed-source parity or working external credentials.

## 6. Prove the restored application

Record pass/fail/skipped independently for each item:

- Anonymous and authorized login, denied private access, Auth UUID/access-grant consistency.
- Main site, `/arth/`, Technique AI, coaching and marketplace using isolated test data.
- Analytics series, assessments, player intelligence, Grizzlies schedule, completed reports and all three playoff plans.
- Desktop/mobile layout and professional print/PDF output, with evidence details excluded from print.
- Storage upload/read and representative restored object hashes against the capture manifest.
- API/worker/frontend/Python tests, type checks and production build. Learning tests use only a disposable loopback DB and preserved fixtures.
- Google sign-in and AI/email/Firecrawl operations only after explicit live-test permission; otherwise mark skipped, not passed.

No remote main push, production migration, deploy or final archive certification until the restore gates and access blockers are resolved and that stage is approved.

## 7. Release and seal later

Stage 5 rechecks upstream, releases the exact reviewed candidate and verifies actual deployments separately. Stage 6 creates the matching encrypted archive, proves decryption-key recovery independently of this Mac, then verifies both local copy and remote personal OneDrive upload. Fill every required field in `recovery/manifest.example.json` only with observed evidence. Retain rollback refs and original work.
