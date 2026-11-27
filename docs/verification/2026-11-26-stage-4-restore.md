# Stage 4 live capture and isolated restore

Date: November 26, 2026, America/Los_Angeles. **In progress; not a full-recovery certification.** Main and production application state are unchanged. No push or deployment is authorized at this stage.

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

## Isolation currently established

- Dedicated local Colima VM, PostgreSQL 17.6 Supabase services, new local volumes, no production volume mount. Only the private drill directory is mounted into the VM.
- Database `127.0.0.1:55422`, Auth/REST/Storage gateway `127.0.0.1:55421`, captured mail `127.0.0.1:55424`. Real port bindings checked.
- Docker's internal network did not publish ports with this runtime. Replaced it with a dedicated `172.28.112.0/24` bridge and VM-only DOCKER-USER egress rejection. An actual outbound connection was rejected. Host firewall and production networking were not changed.
- Edge runtime needs dependency downloads before it can boot. Bootstrap downloads occurred with an empty local database and no production credentials; outbound filtering was restored before loading private data.
- New recovery helpers discard inherited credentials/Node preload options and reject hosted endpoints and linked worktrees. A Node preload adds non-loopback network rejection and loopback listeners as defense in depth, not as a hostile-code sandbox.

## Checkpoint, not completion

Thirty-five recovery-tool tests passed. The main application's 13 public tables plus Auth users and identities have been restored with matching counts. Analytics restore, Storage restoration, migration reconciliation, fresh-checkout application tests, print and final review remain in progress. Do not interpret this checkpoint or a successful dump decode as a complete reinstall.
