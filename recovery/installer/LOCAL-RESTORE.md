# Finish the local application restore

This is the protected operator stage, not a copy-paste production deployment. The installer prepares the files, source and dependencies. **It does not automatically restore databases, Auth, Storage or Edge Functions, start the application, or certify that it works.**

The generated `RESTORE-NEXT-STEPS-*.md` in your new recovery folder contains exact paths for this Mac. Give that file and this guide to your technical restore operator. Do not share the key or private data through chat.

## What a nontechnical owner does

- Finish the checklist and recovery menu first.
- Keep the three `.age` archives unchanged. Keep the key in the password manager.
- Open the generated `RESTORE-NEXT-STEPS-*.md` file.
- Ask the operator to restore **only into a new isolated local environment** using those paths and the checks below.
- Do not run the historical scripts by double-clicking them. Do not paste production database credentials into the local setup.
- Do not publish until the operator gives you a verification report and you approve the cutover.

## Inputs and order for the operator

1. Verify the snapshot catalog, all inner payload inventories, the fixed source commit, and the two database hashes in the generated handoff. Prefer `archives/lovable/gamechangrs_261128.backup`. The older `gamechangrs_261127.backup` is preserved history, not the main restore input.
2. Use the recovered source's `docs/recovery/STAGE4_DRILL.md` as the recorded procedure. Its absolute paths and container/cluster identifiers are historical examples. Never reuse them as proof about the new target.
3. Provision a new dedicated VM/local Supabase stack. Plain PostgreSQL alone does not restore Auth, Storage or Edge Functions. Do not link it to any hosted Supabase project. No seed, migrations, real SMTP, Google OAuth, Realtime, schedulers or paid API keys at startup. Public dependency downloads happen before importing private data.
4. The earlier tested toolchain was Supabase CLI 2.84.2, Colima 0.10.3, Lima 2.2.0, Docker server 29.5.2 and PostgreSQL 17.6. Use a PostgreSQL restore client that can read the dump's zstd compression (18.4 worked). Version equality is not a substitute for a compatibility test.
5. Mount only the new private recovery directory. Bind the gateway, DB and mail-capture ports to loopback; the previous drill used 55421, 55422 and 55424. A port conflict means stop, not kill the existing process. Block container egress and prove it with an attempted external connection, then repeat that check after restart.
6. Record the actual newly created container ID, project label, sole isolated network, data volume creation time, loopback ports and PostgreSQL system identifier. Obtain the system identifier through `docker exec` into that known new container. Set a unique provisioning marker there, not on a database discovered by guessing a TCP port.
7. Use `scripts/recovery/isolated-runtime.mjs` and `scripts/recovery/live-capture.mjs` for the read-only pre-write guard. It must verify both snapshot artifact sets and compare the recorded identities with Docker inspection and the TCP cluster identity. Require empty public/Auth/Storage records and no existing analytics restore database. The newer Lovable capture has a different manifest shape; adapt and test its manifest validation rather than bypassing it. No restore write until every guard passes.
8. Restore main `public` pre-data, Auth users/identities only, public data and post-data. Preserve user UUIDs; do not activate backed-up sessions, OTPs or tokens. Restore Storage policies, the Auth user trigger and migration tracking separately from the managed local Supabase schemas. Do not blindly recreate managed internals.
9. Restore analytics into a separate local database, with captured ownership/grants and required local service roles set NOLOGIN. Use its current `table-counts.json`, not the old drill's fixed table count. Reconcile migration tracking/schema before applying anything. The refreshed Lovable dump already includes the Stage 5 contact and role repairs; do not replay obsolete SQL.
10. Recreate application Storage buckets from the snapshot; upload the actual stored video; preserve object UUID/owner/timestamps while allowing the new Storage engine to generate its physical version. Download it back and compare SHA-256. The provider database-export bucket is not an application bucket to mirror recursively.
11. Restore runtime files into the new checkout's `bay-area-u15/storage` after collision review. Keep the ignored-work supplement and competing historical artifacts separate. Do not overlay the whole preserved tree.
12. Load the saved offline Edge bundles in the isolated runtime, with local keys and blank external provider credentials. Review candidate-versus-live function inventory differences. A local function loading successfully does not certify a hosted deployment.
13. Generate **new local** frontend/API configuration. The main app and API must agree on the local Auth endpoint/key. The analytics DB is separate. Use `npm run recovery:check` with explicit private frontend/API env paths. This structural check is not database isolation proof.
14. Start only with the recorded clean-environment pattern: empty private cwd; no inherited HOME, NODE_OPTIONS or production secrets; explicit local Vite env/defines/Tailwind paths; Node loopback guard; verified database identity; real VM firewall. Do not run ordinary `npm run dev` from a production-backed checkout. The installer build uses a deliberately unusable local key and must be rebuilt with valid local credentials.

## Required verification report

Record actual evidence and PASS / FAIL / NOT TESTED for each item. Never turn unchecked boxes into PASS.

- Latest main Auth: 14 users, 15 identities, preserved UUID/access relationships.
- Main table counts match the refreshed COPY inventory; analytics counts match its own manifest.
- Anonymous users cannot access private reports. A restored authorized local test session can.
- Main site and Arth profile; Grizzlies schedule, both completed reports and all three playoff plans.
- Restored video download hash matches the Storage manifest; local upload/read works.
- API, worker, frontend and Python tests; typecheck; local production-mode build.
- Desktop/mobile report layout and native PDF print, including borders/backgrounds and excluded evidence panels.
- External Google sign-in, email delivery, AI and scraping stay NOT TESTED until separately authorized. An HTTP 200 or a present key is not verification.

## Separate production cutover

No command in this bundle changes GitHub, Render, Lovable, hosted Supabase or DNS. A new hosted backend requires explicit URL/key remapping, Google redirect changes, server secrets, function deployment, Storage settings and domain validation. Keep old production available for rollback. Obtain owner approval before any write, paid resource, real email/AI test or DNS/publish action.

Sources: [Supabase local restore](https://supabase.com/docs/guides/local-development/restoring-downloaded-backup), [backup/restore scope](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore), and the project-specific drill evidence inside the encrypted backup.
