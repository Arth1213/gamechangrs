# Observed isolated restore procedure

November 26, 2026, Los Angeles. This is the record of one actual drill, not an unattended production installer. Main was not modified. External provider operation and off-device key recovery are separate gates.

## Artifacts and identities

Private root: `/Users/artharun/Downloads/GAME-CHANGRS/backups/20261126/live-restore-191834-PST`.

| Location inside private root | Content |
| --- | --- |
| `main-app/manifest.json` | Lovable export, decoded archive, uploaded video, counts/hashes |
| `analytics-compatible-tools/manifest.json` | Read-only analytics snapshot, counts, roles, TOC, hashes |
| `source.bundle`, `source-security-update.bundle` | Candidate Git history; original capture and additive security correction |
| `private-evidence/` | Original local runtime files and companion evidence with source inventories |
| `reinstall/` | Standalone fresh clone, newly installed npm/Python dependencies |
| `local-stack/` | Unlinked local Supabase configuration and private local status/keys |
| `edge-bootstrap/` | Public source, cached modules and 12 offline ESZIP function bundles |
| `ui/` | Desktop/mobile screenshots, real restored reports and printed PDFs |

Raw capture manifests intentionally retain `CAPTURED_NOT_RESTORED`: they describe the immutable capture. Restore outcomes are in separate count, integrity, API and UI receipts. Failed attempts are retained, not overwritten or passed off as successes. Local test users/bookings/messages are later additions to the drill, not source data.

## Restore order and review correction

The original successful drill is preserved. Final review found that its one-off import helper assigned its own marker before checking both manifests. The corrected helper now requires a pre-recorded provisioning binding and fails before writes. Its original version is retained as `restore-databases.before-review.mjs`, **not an approved entry point**. Do not re-run the import on the already-populated drill.

1. Verify raw manifests with `verifyArtifacts` from `scripts/recovery/live-capture.mjs`, Git bundles with `git bundle verify`, and source SHA. Use new absolute destinations; reject symlinks and linked Git/Supabase metadata.
2. Install PostgreSQL clients with zstd support. The successful client was PostgreSQL 18.4; the installed libpq 18.3 lacked zstd. Production capture used `verify-full` and Supabase's official root CA, never disabled TLS verification.
3. Create a dedicated Colima VM and local Supabase stack. Actual settings: Colima 0.10.3, Lima 2.2.0, Docker server 29.5.2, Supabase CLI 2.84.2, PostgreSQL 17.6. Only the private drill root is mounted in that VM. Keep seeds/migrations, Realtime, Studio, analytics, pooler, external Auth and real mail disabled.
4. Publish only loopback ports: gateway `55421`, database `55422`, mail capture `55424`. The `gc-restore-filtered-1126` bridge uses `172.28.112.0/24`. A VM-only DOCKER-USER rule rejects NEW outbound connections from that subnet to other destinations. Internal traffic and replies remain allowed. Confirm the actual rule and an attempted connection, not merely a config file. Recheck after VM restart. The normal Docker internal bridge did not publish ports in this environment.
5. Bootstrap public dependencies before importing private data. Function compilation used a separate empty container with only public source mounted. Preserve ESZIP bundles; some unpinned imports attempted network access despite a populated module cache. The local Edge dispatcher was adjusted to load those bundles using `maybeEszip`; no function business logic or production deployment changed.
6. **Before any restore write**, record the newly provisioned container ID, Supabase project label, sole isolated network, named data volume/creation timestamp, loopback publication and PostgreSQL system identifier in private `local-stack/restore-binding.private.json`. Obtain the system identifier through `docker exec` into that known new container, not through an untrusted TCP listener. Set the unique marker there as a provisioning step, then reconnect. The import helper must verify both complete manifests, re-inspect the recorded container/volume, and compare the TCP cluster identifier/marker in a read-only transaction. Refuse nonempty public/Auth/Storage records or an existing `analytics_restore`. A marker alone, PG version, or fixed port is insufficient. Only then restore main public pre-data, Auth users/identities, public data and post-data. Preserve UUIDs. Retain old session/OTP material privately in the archive, but do not activate it. Restore Storage policies and Auth user trigger. Create `supabase_migrations` before restoring its tracking table. Do not recreate Supabase-managed Auth/Storage internals blindly from a provider dump.
7. Restore analytics into separate `analytics_restore`, owned by `postgres` to match the source. Add missing captured service roles as NOLOGIN locally; do not replay login passwords. Preserve original object ownership/grants. Restore all 116 captured table counts before migrations.
8. Verify both database markers still match the independently verified cluster. Apply only reconciled candidate migrations. Analytics: four files listed in `local-migrations.json`. Main: six files listed in `main-local-migrations.json`, applied atomically. Historical/provider timestamps differ; the coaching schema already exists and must not be blindly recreated. Contact-message access correction follows creation in the same transaction. No production migrations were run.
9. Create the two application Storage buckets through the local API and upload the captured video. Restore original object UUID/owner/timestamps, let local Storage generate its own physical version, and verify read-back SHA-256. The export's own backup bucket is not an application upload.
10. Restore main runtime files into the fresh checkout's `bay-area-u15/storage`. Preserve competing T20 and companion evidence separately. Existing generated-test files were moved into `test-generated-storage`, not overwritten. The one Git-tracked audit file collision must be compared before copying; do not assume every same-named file is disposable.

## Fresh application startup

The private `app-drill.mjs` exercises the reviewed guards in `scripts/recovery/isolated-runtime.mjs`. It is part of the private drill evidence, not a globally installed command.

- Discard inherited keys, HOME and NODE_OPTIONS. Supply only the explicit local frontend/API environment and blank AI/email/scraping keys.
- Use an empty private working directory and verify it and its parent contain no `.env`. Both the API and Vite normally read environment files from cwd; do not start them from a production-backed directory.
- Vite needs explicit `envDir`, local defines, loopback binding and an absolute Tailwind configuration/content root. Without the latter, the empty cwd caused a missing `border-border` build error. The corrected isolated build passed.
- Preload `local-network-only.mjs` for the Node API/build process. It rejects non-loopback sockets/fetch and forces local listeners. It is defense in depth, not a hostile-code sandbox. The database/function containers additionally have firewall egress filtering.
- Build first, then run tests needing `dist/assets`. Worker tests require cwd `bay-area-u15`. Stop the drill API before the proxy test binds `4010`; restore it afterward if a preview is needed.
- Run browser checks in a new context with external requests blocked. macOS required approval for Chromium outside the command sandbox. No user browser cookies or production sessions were imported.

Local auth proof used an admin-generated magic link without email delivery, verified by local GoTrue, retaining a restored authorized user's UUID. A separate synthetic local password account proved successful login and denied portal access. Test identities and tokens stay in owner-only private receipts.

## Limits to retain in any handoff

- No single globally atomic snapshot across databases, Storage and local files.
- November 27 owner-signed-in Storage enumeration matched the November 26 application bucket/key sets. The known video's exact size, hash, ETag and second-resolution modification time also matched. The UI did not expose internal version UUIDs; public GETs were CDN HIT responses. This establishes later set/content coverage, not an atomic original capture or independent origin/version-UUID proof. Keep the private enumeration and comparison receipts.
- Actual source data captured is the November 26 snapshot, not a perpetually updated backup.
- Nine live Lovable functions versus 12 candidate functions remains a deployment-parity finding. Running all 12 candidate functions locally does not prove the live deployed source is identical.
- Google OAuth, real mail, AI generation, Firecrawl, billing, MFA/credential ownership and personal OneDrive remote recovery were not exercised here. No secrets were rotated or migrated.
- Standard Technique AI still uses a CDN. The supplemental test fulfilled its asset URLs from the locked npm package and initialized the pose model without errors; the normal blocked-network test did not. This is not a production offline-mode change.
- Existing lint debt remains 54 errors and 47 warnings. Do not call the repository lint-clean.
- The separate non-live `tpieg…` project has no new full capture in this drill. Its earlier inventories and original local work are preserved, not substituted for the actual production backend.
- Stage 5 release and Stage 6 encrypted archive, independent decryption-key recovery, personal OneDrive upload/download hash verification remain unperformed.
