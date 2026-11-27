# Stage 4 live capture and isolated restore

Capture date: November 26, 2026, America/Los_Angeles. Closure: November 27. **Stage 4 isolated core restore complete, including the later signed-in Storage coverage check. This is not an off-device or external-service recovery certification.** Main and production application state are unchanged. No push or deployment is authorized at this stage.

Private capture directory:

`/Users/artharun/Downloads/GAME-CHANGRS/backups/20261126/live-restore-191834-PST`

This directory contains private database/Auth data and uploaded files. Do not commit it, email it, or upload it unencrypted. The eventual encrypted archive and OneDrive verification are Stage 6, not this capture.

## Capture evidence

- Analytics project `azgebbtasywunltdhdby`: verified-TLS, read-only repeatable-read snapshot; 116 table counts and 24,214,957-byte custom archive. Full archive decode and SHA-256 checks passed using PostgreSQL client 18.4. Source snapshot includes 524 matches, 183,344 deliveries, eight match reports and three playoff plans.
- Main app `snlutvotzeijzqdwlank`: Lovable native database export, fully decoded. Thirteen public-table counts match the dashboard observation; 14 Auth users and 15 identity records captured. Auth session material remains private in the archive, not a portable active login.
- Storage: one application object, 13,853,904-byte video. UI download, export metadata size and a fresh public read agree; downloaded and live-read SHA-256 match. `profile-pictures` was empty. The native export's own private backup bucket is not recursively backed up as an application upload.
- Private runtime evidence: copied and hash-compared 2,460 main Storage files, 29 T20 Storage files, 13 T20 data files and 417 companion-workspace files. No mismatches. Original files remain unchanged. These are distinct source locations, not silently overlaid competing versions.
- Failed capture attempts are retained and labeled incomplete. Root causes: absent CA trust, then the default libpq build lacking zstd support. Certificate validation was not disabled. Use a zstd-capable client to decode the Lovable export.

Database, Storage and filesystem captures are not globally atomic. Timestamps and hashes must remain attached; no live write pause was requested or performed. The separate non-live `tpiegapsjeetvwsybjiu` backend is not substituted for production, and no fresh complete export of that separate backend is claimed.

## Isolation established

- Dedicated local Colima VM, PostgreSQL 17.6 Supabase services, new local volumes, no production volume mount. Only the private drill directory is mounted into the VM.
- Database `127.0.0.1:55422`, Auth/REST/Storage gateway `127.0.0.1:55421`, captured mail `127.0.0.1:55424`. Real port bindings checked.
- Docker's internal network did not publish ports with this runtime. Replaced it with a dedicated `172.28.112.0/24` bridge and VM-only DOCKER-USER egress rejection. An actual outbound connection was rejected. Host firewall and production networking were not changed.
- Edge runtime needs dependency downloads before it can boot. Initial bootstrap occurred before private import. Later dependency compilation used a separate empty container mounting public source only, without database access or production credentials. Restored services retained outbound rejection. Twelve candidate functions subsequently booted from saved ESZIP bundles without external requests.
- New recovery helpers discard inherited credentials/Node preload options and reject hosted endpoints and linked worktrees. A Node preload adds non-loopback network rejection and loopback listeners as defense in depth, not as a hostile-code sandbox.

## Actual restore proof

| Gate | Result and private receipt |
| --- | --- |
| Main public data and Auth identities | All 15 counts match the capture: 13 public tables, users and identities. `main-app/restored-counts.private.json` |
| Analytics data | All 116 counts match the same-snapshot capture. `analytics-compatible-tools/restored-counts-final.private.json` |
| Integrity | 51 analytics sequences cover restored maxima; 190 analytics and 40 main foreign keys, none unvalidated; zero Auth identity orphans. Both `*-integrity.private.json` receipts |
| Storage | Both application buckets recreated; single video uploaded through local Storage and read-back hash matches. Original UUID/owner retained, local physical version regenerated. `main-app/storage-restore-receipt.private.json` |
| Migrations | Four analytics and six main files reconciled against actual schema and applied locally only. Provider history has 32 rows; timestamp differences prohibit a blind push. `local-migrations.json`, `main-local-migrations.json` |
| Auth and permissions | Restored authorized UUID signs in through local GoTrue and accesses reports; anonymous portal 401, synthetic signed-in user without grant 403. Private contact messages denied to anonymous/authenticated roles. `api-smoke-results.json`, `feature-smoke-results.json` |
| Functions | All 12 candidate functions answer OPTIONS 204; real JWT validation, malformed-body validation and a local contact-message insert exercised. External side effects remain disabled. `edge-boot-results-eszip.json` |
| Local application writes | Synthetic player, coaching booking and marketplace listing created locally; owner update and public read succeeded. No production records written. `feature-smoke-results.json` |
| Analytics features | Viewer series, portal, two completed reports, three playoff game plans, and representative playoff/division assessment and intelligence routes succeeded. Division harness initially sent an undefined ID; corrected paths all returned 200. `division-report-smoke-final.json` supersedes those six harness failures |
| UI and print | Eleven actual routes rendered on fresh install; three plans each show seven cards and print control; mobile has no horizontal overflow. All three two-page PDFs rendered and visually inspected: backgrounds, borders, logos and cards retained; expanded evidence appendix excluded. `ui/results.private.json` and three PDFs |

Counts were verified **before** synthetic local test writes and candidate migrations. Later local additions are not mismatches in the captured source. Historical Auth session/OTP material was not activated.

## Fresh-install test results

Fresh standalone clone initially at application source `8dd04c6c93495d4d5377e510c4fddc27085e1859`, then fast-forwarded by a local bundle to reviewed guard correction `8fa57a496728d28a6fe939028496b900e9716ba1`. Both npm lockfiles and Python lock installed from scratch. The isolated application build passed, with large-chunk warnings. No frontend application files changed in the guard correction. The full suites and TypeScript were rerun successfully after that correction.

| Suite | Passed | Failed | Skipped | Receipt |
| --- | ---: | ---: | ---: | --- |
| Root/UI/recovery | 148 | 0 | 0 | `root-review-final.private.log` |
| API | 55 | 0 | 0 | `api-review-final.private.log` |
| Worker, including disposable local learning DB | 210 | 0 | 0 | `worker-review-final.private.log` |
| Python | 27 | 0 | 0 | `python-review-final.private.log` |
| **Total** | **440** | **0** | **0** | `review-final-suite-results.private.json` and individual logs |

**Lint did not pass:** 54 existing errors and 47 warnings. This was not silently waived as a green check. No unrelated lint rewrite was attempted.

Failed attempts are retained: missing CA, incompatible zstd client, internal-network forwarding, missing local service roles/schema, Tailwind cwd, dependency bootstrap, tests racing build, wrong worker cwd, Chromium sandbox permission, proxy-port collision and malformed division test IDs. Successful retry receipts are named explicitly; older `fresh-suite-results*.json` summaries are not the final verdict.

## Security correction discovered by the drill

The historical contact-message migration named a policy for the service role but applied it to PUBLIC. A regression reproduced anonymous access when SELECT was granted. Additive candidate migration `20261127044000_restrict_contact_submissions.sql` removes public/client privileges and scopes management to `service_role`. A real disposable-database test then proved anonymous/authenticated denial and service-role access. Creation and correction were applied in one local transaction. **Nothing was applied to production.** Stage 5 must review this migration before release.

## Limited or untested coverage

- Storage's original capture-window set consistency and internal version UUID equality are not proven. The November 27 signed-in full UI enumeration and content comparison below close the later coverage gate, not these stronger claims. Anonymous list endpoints previously returned empty arrays despite the known object and were rejected as evidence.
- Technique AI UI and restored analysis history loaded. With outbound requests blocked, its standard CDN model initialization failed as expected. A separate test served the exact six locked MediaPipe assets from the installed npm package and initialized without Pose/WebGL errors. No new AI analysis or production offline-mode change is claimed.
- Google OAuth, external email/AI/Firecrawl, credential/key recovery, billing and personal OneDrive remote recovery were not exercised. Paid providers and real mail stayed disabled.
- Nine deployed Lovable functions versus 12 candidate functions remains unresolved deployment parity. Local boot proves candidate functionality, not byte-equivalence to deployed source.
- Exact frontend deployed revision, GitHub administrative protections, alternate `tpieg…` project disposition and external-secret ownership remain Stage 3/5 decisions.
- Captures and local receipts are private but unencrypted. No final encrypted archive, independent key-recovery drill or remote OneDrive upload/download verification exists yet. Those are Stage 6 gates.

Procedure: [STAGE4_DRILL.md](../recovery/STAGE4_DRILL.md). Main remains `2d265a3553932288bd634002218d38f0e9d92041`; candidate work stays separate. This stage did not push or initiate any production deployment. Keep all original worktrees, captures and failed attempts for traceability.

## Independent review and correction

The fresh reviewer independently verified all 50 review-manifest artifacts and historical restore receipts. No Critical finding; two Important findings. The destination gate is corrected: five regressions observed failing then passing, plus a new isolated empty PostgreSQL 17 fixture proved wrong-cluster and corrupt-second-manifest rejection, zero write statements, and unchanged database/role/table fingerprints. The import helper no longer grants itself identity by writing its own marker. Both captures are checked before import; a provisioning record binds container, volume, network, port and cluster system identifier. Original helper is preserved as `restore-databases.before-review.mjs`, not approved for reuse. `restore-guard-live.private.json` records the real fixture check.

The other Important finding, Storage listing coverage, was resolved by the November 27 follow-up below. Deferred Minor: the historical one-off receipt checker does not itself recursively verify the top-level handoff manifest or list two supplemental follow-up receipts there. It is retained unchanged; top-level and raw manifests are verified separately. The new closing manifest also includes the follow-up receipts. No automatic complete-backup certification is claimed.

## November 27 Storage closure and preserved state

After the owner reconnected Chrome, read-only inspection of the signed-in Lovable Storage page enumerated every visible bucket and application folder. No filters or pagination controls were present. `profile-pictures` was reloaded and showed zero files. `analysis-videos` contained one folder with one MP4, 13.2 MB displayed. The details pane showed creation and modification on December 11, 2025 at 11:18:10 PM PST. The only additional bucket was the native export's private `database_export_27_11_26`, containing the already-captured database backup; it is explicitly excluded from recursive application-upload capture.

Comparison against the exported Storage inventory found **two application buckets, one application object and no missing or added application keys**. A new GET at **08:35 AM PST November 27** returned 13,853,904 bytes with the same SHA-256, ETag and Last-Modified value as the capture. A unique-query GET also matched. Both responses reported CDN HIT, so this is not an independent origin bypass. Internal version UUIDs are not exposed by the UI and were not compared; byte/content equivalence is the accepted restore gate because local Storage regenerates its physical version on import. No production writes were performed during this follow-up.

Private evidence: `main-app/storage-ui-enumeration-20261127.private.json`, `main-app/object-recheck-20261127.private.json`, `main-app/object-recheck-cachebust-20261127.private.json`, `storage-coverage-20261127.private.json`, and `verify-storage-coverage-20261127.mjs`. The UI record is a transcription of observed accessibility/DOM output, not an API export. This is a later comparison, not a retroactive atomic snapshot.

The closing manifest is `stage4-manifest-final-20261127.private.json`; its source bundle is `source-stage4-final-20261127.bundle`. The manifest records the candidate documentation commit separately from tested application/guard commit `8fa57a496728d28a6fe939028496b900e9716ba1`. The full 440-test run, builds and interactive restore checks occurred before shutdown; closure revalidated their unchanged source and receipts, reran **16 recovery safety tests (all passed, none skipped)** and verified all 66 prior-checkpoint artifact hashes plus the 2,919 private runtime files. No unnecessary database restore or production operation was repeated.

Main and remote main remain `2d265a3553932288bd634002218d38f0e9d92041`. Original main index SHA-256 remains `535c97a5ffd4eba9f47dc171a0f7bc5fce7a8e4f79fe62af7919e41d9a4b370f`, and its pre-existing untracked work is unchanged. Candidate-only documentation is committed locally, not pushed. All drill containers/previews remain stopped and their files/volumes preserved. Stage 5 release/service decisions and Stage 6 encrypted archive, independent key recovery and personal OneDrive verification still require their own execution and evidence.
