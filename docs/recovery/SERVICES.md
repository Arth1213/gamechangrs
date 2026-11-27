# Service verification and recovery access

**Latest status, November 27, Stage 5:** [Release execution and findings](../verification/2026-11-27-stage-5-release.md). Main is merged/pushed and the frontend published. Fresh suites pass 463 tests plus TypeScript/build; the scoped API parser dependency update has zero production-dependency audit findings. The reviewed live role/contact repair preserves existing rows. Owner-added Render `RESEND_API_KEY` is present; Chromium install and offline PDF smoke passed. The required onboarding function is deployed to the live Lovable backend, with safe preflight/anonymous-denial checks. Signed-in reports and all three playoff plans load; native print preview retains the design. Actual server-PDF download, real mail delivery, fresh Google OAuth and paid AI/scrape operations are not certified. Optional Edge PDF/chat remain undeployed. Consult the release record for exact host revisions. Stage 6 off-device recovery remains incomplete. The Stage 3 tables below are historical, not current missing-work claims.

### Render PDF recovery configuration added November 27

- Root: `bay-area-u15`; branch: `main`; start: `npm run api:start` (unchanged).
- Add `PLAYWRIGHT_BROWSERS_PATH=0` to both build/runtime environment. Preserve existing variable values; owner supplies `RESEND_API_KEY` directly from the authorized Resend account.
- Build command (contains no credentials):

```sh
npm ci && npx playwright install chromium && node -e "const {chromium}=require('playwright'); (async()=>{const b=await chromium.launch({headless:true,args:['--disable-dev-shm-usage']}); try {const p=await b.newPage(); await p.setContent('<html><body>PDF runtime check</body></html>'); const pdf=await p.pdf({format:'A4',printBackground:true}); if(pdf.subarray(0,5).toString()!=='%PDF-') throw new Error('PDF runtime check failed'); console.log('PDF_RUNTIME_OK');} finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});"
```

Eight environment names are now present: `DATABASE_SSL_MODE`, `DATABASE_URL`, `OPENAI_API_KEY`, `PLAYWRIGHT_BROWSERS_PATH`, `PORT`, `RESEND_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_URL`. Do not treat configuration presence or the offline build smoke as actual mail-delivery verification.

Stage 3 read-only audit: November 26, 2026, Los Angeles. Exact observations are in [services-20261126.json](services-20261126.json). No production settings, databases, credentials or DNS were changed by that audit. No paid AI, scrape, test email or upload was performed.

**Stage 4 follow-up:** The actual live main-app and analytics databases plus application Storage bytes were subsequently captured and restored locally. See [Stage 4 results](../verification/2026-11-26-stage-4-restore.md). The historical table below records Stage 3 observations, not the latest capture status. External operation/secret recovery and live-vs-candidate function parity remain open. Lovable's native export created its own private backup artifact and owner notification; no application records or configuration were changed.

## Confirmed live service map

| Evidence | Project |
| --- | --- |
| Live website, Lovable-managed backend, Google callback and Render Auth URL | `snlutvotzeijzqdwlank` |
| `supabase/config.toml` and accessible project named `game-changrs-app` | `tpiegapsjeetvwsybjiu` |
| Accessible analytics project and Render database connection | `azgebbtasywunltdhdby` |

The signed-in follow-up established that `snlut…` is managed through **Game Changer Hub in Lovable**, owned by Arth Arun. Its Google Auth settings name that exact callback. The separate Supabase dashboard account explicitly says it does not have access to `snlut…`; that does not mean the live backend is inaccessible through Lovable. The site's Auth URL and Render's Auth URL agree, while Render's PostgreSQL connection targets analytics `azgeb…`. This separation is expected by the application's configuration.

`tpieg…` remains a separate accessible app project and the CLI deployment target. Its intended future role and parity with the live backend are unresolved. **Do not substitute projects or deploy functions blindly using the current CLI target.** A cutover could affect users, uploads and grants. Stage 4 tested restoration of the actual live backend, not a cutover to this alternate project.

## What passed and what did not

| Service | Verified | Still needed |
| --- | --- | --- |
| GitHub | Public repo, default branch `main`, remote main SHA | Admin/write access, deployment hooks and branch protections |
| Published site | HTTP 200; actual frontend Auth/API host references | Exact deployed commit and signed-in feature checks |
| Render API | Signed-in dashboard, live commit `2d265a3`, repo/main binding, build/start/root settings, analytics DB and live Auth bindings; health 200 and protected anonymous 401 | Authorized reports, credential recovery, full restore; health-check path is currently blank |
| Supabase `tpieg…` | Healthy management status; Auth/REST metadata; 12 active functions; 2 public buckets | Whether it should be production; source/schema parity, object bytes, credential validity |
| Supabase analytics | Healthy; REST exposes threat-score/game-plan/report tables; Storage lists no buckets; Render DB binding verified | Fresh DB capture/restore, all schemas/RLS |
| Lovable backend `snlut…` | Owner access, table inventory, Google/email enabled, 2 public buckets, 9 active functions, daily restore-point list | Portable DB/Auth/object capture, RLS/function-source parity, secrets recovery and isolated restore |
| Google OAuth | Production client found in `data-watch-480500-e2`; client ID, origin and callback match Lovable; consent is External/Testing | End-to-end login, credential recovery, review of consent setup; configuration is not operation proof |
| OpenAI/Lovable AI, Resend, Firecrawl | Code dependencies; selected secret names on accessible project | Actual live keys/account access and authorized operation tests |
| DNS | Apex A/NS/MX/SPF observed | Owner account/complete zone; `www` A/CNAME did not resolve in this check |
| Personal OneDrive | Local folder exists; latest date-named folder observed October 4 | Personal account/remote sync verification; new encrypted archive and independent key recovery |

The first Render health request timed out; a bounded retry succeeded. Storage on `tpieg…` initially returned 544, then 200. These observations do not establish the cause or guarantee availability.

The accessible `tpieg…` project names `OPENAI_API_KEY`, `PLATFORM_ADMIN_EMAIL`, `RESEND_API_KEY`, `SITE_URL` plus Supabase built-ins. It does **not** list `LOVABLE_API_KEY` or `FIRECRAWL_API_KEY`, although some functions require them. This is a configuration gap **on that project**, not evidence about live secret availability. No credential values are stored in this audit. Deployed function status/version is not source equivalence.

The live Lovable function list has nine active functions. `request-series-onboarding`, `analytics-player-report-chat` and `send-report-pdf` appear on `tpieg…` but were **not listed** on the live Lovable backend. That is a deployment-parity gap to investigate, not proof that every corresponding user flow fails. Lovable's new built-in Emails feature displays an Enable button; do not confuse it with the existing Resend-based functions or enable it as a repair. Firecrawl is visibly connected to this Lovable project, but no scrape was run.

No learning tables appeared in the exposed analytics REST schema inspected. This is not proof of absence from every database schema; do not run migrations based solely on that observation.

## Owner access identified in Stage 3

1. Plan portable capture of Lovable-managed `snlut…` and analytics `azgeb…`, including Auth identities and Storage object bytes. The Lovable database settings offer Export data; export/restore was not executed in Stage 3. Resolve what to retain from `tpieg…` without changing the live bindings.
2. Establish private credential recovery and verify GitHub administration/branch protection and the exact published frontend revision. Render's deployed commit is confirmed; Lovable's latest GitHub history item is not proof of the live frontend commit.
3. Verify email/AI provider ownership, sender/domain status and key-recovery references. Review production Google consent configuration and test actual login only under the approved test plan. Do not edit the similarly named `gamechangrs-auth` project as a proxy for production; it uses a different client and the `tpieg…` callback.
4. Verify the personal Microsoft account and independent encryption-key recovery before Stage 6. A local synced-folder path does not prove remote upload.

Credentials belong in an owner-approved password manager or the future encrypted recovery archive, with the archive key stored independently. Git contains names and recovery references, not credential values. A previously pasted password is not a reliable or safe recovery source.

## Hosting verification checklist

Render service `srv-d7nofd0k1i2s739qidl0`, workspace Game Changrs, is Node/Free in Oregon. Dashboard-verified: repo `Arth1213/gamechangrs`, branch `main`, root `bay-area-u15`, build `npm install`, start `npm run api:start`, auto-deploy **On Commit**, last successful live commit `2d265a3553932288bd634002218d38f0e9d92041`. Health-check path is empty. No environment groups are linked. Six environment names are present: `DATABASE_SSL_MODE`, `DATABASE_URL`, `OPENAI_API_KEY`, `PORT`, `SUPABASE_ANON_KEY`, `SUPABASE_URL`. The key values were not tested or saved to this report. **Pushing main may trigger a deployment.** No setting was changed.

The [Lovable project](https://lovable.dev/projects/e14399ba-fbf2-42cf-bf82-4c38048ee762) is confirmed: Game Changer Hub, Arth's Lovable workspace, owner Arth Arun. `game-changrs.com` is Active/Primary and labeled IONOS; `gamechangrs.lovable.app` is its Lovable address. Latest visible GitHub history item is “feat: publish private Grizzlies playoff game plans and print layouts.” The exact published frontend commit and GitHub integration branch controls remain unverified.

Its managed database settings report Europe (Ireland), PostgreSQL 17.6.1.054, Tiny/shared CPU/up to 0.5 GB RAM, 0.32 GB of 8 GB used. The backup list shows daily restore points November 13–26 UTC; the newest observed is `2026-11-26T07:48:18Z` (November 25, 11:48:18 PM PST). A listed provider restore point is **not** a downloaded archive or a restore test. Storage lists public `profile-pictures` and `analysis-videos`; no object bytes were exported.

Production Google configuration is the `game-changrs` web client under **My First Project**, project `data-watch-480500-e2`. Its ID matches Lovable, origin is `https://game-changrs.com`, and callback is `https://snlutvotzeijzqdwlank.supabase.co/auth/v1/callback`. Lovable labels this “(Legacy) Your own credentials.” Google consent displays External/Testing with no listed test users; no sign-in attempt was made, so this does not establish a sign-in failure. Client-secret recovery and future consent readiness need separate review.
