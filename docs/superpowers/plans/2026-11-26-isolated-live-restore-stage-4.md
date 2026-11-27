# Stage 4 Live Capture and Isolated Reinstall Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Native execution is already approved. Steps use checkbox syntax for tracking.

**Goal:** Capture the current live data and files, then prove recovery from the candidate source into a separate local stack without changing main or production application state.

**Architecture:** Owner-controlled exports and read-only PostgreSQL snapshots go into an owner-only directory outside Git. A fresh standalone checkout and separately identified local Supabase/PostgreSQL services consume those artifacts. Receipts distinguish source capture, restoration, application checks, and untested external integrations.

**Tech Stack:** Node, PostgreSQL client tools, Supabase CLI, local Docker-compatible runtime, Playwright, Python locked dependencies.

**Spec:** `docs/superpowers/specs/2026-11-26-single-source-recovery-design.md`

## Global Constraints

- Main stays at its existing commit; no push, publish, production migrations, credential changes, or DNS changes.
- Preserve every original workspace and backup. Capture directories are mode 700 and private files mode 600.
- Production reads only, except the provider's native export job and its backup artifact/notification. No application-record writes or pause of live traffic.
- Production credentials are confined to capture processes. Restored services receive local-only endpoints and keys, with schedulers, mail, ingestion, publication, and paid AI calls disabled.
- A PostgreSQL-only restore is partial; full recovery requires Auth, Storage, Edge Functions, and application checks.
- Use actual captures, counts and hashes. Mark inaccessible or untested items explicitly; never replace unavailable live data with fabricated fixtures.
- No paid staging resources. Ask if required host permissions or security-sensitive changes exceed the approved local drill.

## Review Focus

1. Wrong environment loaded from a source checkout or inherited shell: test production URL/key and environment rejection before service startup.
2. Missing Auth users, grants, Storage bytes or private evidence: capture manifests and restored counts must expose missing coverage.
3. Non-atomic database/object capture: record snapshot timing, enumerate objects again, and report differences without claiming a global transaction.
4. Restored functions, triggers or jobs contacting production: inspect export metadata and disable local schedules/outbound integrations before data import or app startup.
5. A successful archive decode mistaken for a reinstall: require actual fresh-checkout dependency/build, database restore, auth/permissions and feature receipts.

### Task 1: Portable live capture

**Files:** Create `scripts/recovery/live-capture.mjs`, `scripts/recovery/live-capture.test.mjs`; create private capture artifacts outside Git; update `docs/verification/2026-11-26-stage-4-restore.md`.

**Interfaces:** Consumes explicit source project identity, private credential file and PostgreSQL tools path. Produces immutable hashed database archives, per-table counts, object inventory/bytes and capture timestamps in a private directory. Shared `verifyArtifacts(root, manifest)` verifies relative regular files, lengths and SHA-256, rejecting escapes and symlinks.

- [ ] Write and observe failing tests for artifact tampering/path escape, capture target mismatch, existing output refusal and credential-free error output.
- [ ] Implement the minimal capture/verification utilities. Dumps use a read-only repeatable snapshot and bounded connection/lock waits; production SQL is read-only.
- [ ] Capture Lovable main-app through its native database export and Storage download UI. Capture analytics through owner credentials. Preserve the separate non-live app backend if available, clearly labeled.
- [ ] Capture exact candidate source, migration inventory and required private runtime evidence; record object and database coverage and consistency gaps.
- [ ] Verify every captured artifact can be fully decoded and hashed; compare accessible counts. Commit only code/docs to candidate after tests pass.

### Task 2: Fail-closed local restore environment

**Files:** Create `scripts/recovery/isolated-runtime.mjs`, `scripts/recovery/isolated-runtime.test.mjs`; local stack configuration and receipts outside Git; update recovery runbook.

**Interfaces:** Consumes Task 1 capture manifest and exact candidate source SHA. Produces fresh standalone checkout, explicit loopback service identities and environment files, local database/Storage restore receipts, clean child-process environment.

- [ ] Test that runtime preparation rejects hosted endpoints, credential inheritance, linked production metadata, unsafe destinations and invalid capture manifests before starting services.
- [ ] Prepare a dedicated local container runtime/stack with loopback-only ports and no shared production volumes. Preserve runtime version and configuration.
- [ ] Inspect archive TOCs and schema for jobs/webhooks/extensions. Restore selected compatible schema, records, Auth identities and local Storage objects in documented order. Do not replay production schedules or secrets.
- [ ] Verify counts, sequences, UUID relationships, RLS/policies and object hashes. Record unsupported components as failed/blocked, not passed.
- [ ] Commit candidate utilities/docs only after real local-target guards and restore tests pass.

### Task 3: Fresh application reinstall and feature proof

**Files:** Create `scripts/recovery/restore-smoke.mjs` and tests if new shared logic is needed; update private receipts and public verification summary.

**Interfaces:** Consumes Task 2 isolated services/checkouts. Produces fresh-install build/test receipts and authorized/denied feature outcomes, screenshots and print artifacts without private content in Git.

- [ ] Install both npm locks and the Python lock from scratch in the restored checkout. Install/launch locked Chromium offline.
- [ ] Build and start with explicit isolated configurations, ignoring tracked production environment files. Verify listeners and actual Auth/database origins.
- [ ] Test anonymous denial and local authorized access with preserved UUID/grants; local test account changes never reach production.
- [ ] Check main site, Arth page, coaching, marketplace, Technique AI local UI, analytics/intelligence, Grizzlies schedule/completed reports/three playoff plans, mobile layout and print with evidence omitted.
- [ ] Run root/API/worker/Python suites and types/build; retain known lint result separately. Record external Google/AI/mail operations as skipped without live-test approval.

### Task 4: Review and handoff

**Files:** Update `START_HERE.md`, `docs/recovery/INSTALL.md`, `docs/recovery/CODEX_RECOVERY_PROMPT.md`, `docs/verification/2026-11-26-stage-4-restore.md` and private manifest.

**Interfaces:** Consumes all real capture/restore/test receipts. Produces a bounded Stage 4 verdict and exact remaining gates for Stage 5 and Stage 6.

- [x] Run one fresh-context review of Stage 4 code, safety controls and evidence; address important findings with failing regressions followed by passing tests.
- [x] Recheck main SHA/index/status and remote main; do not fetch into or modify main. Confirm no production deploy was triggered.
- [x] Preserve the drill, capture, execution ledger and original backups. State passed, failed, blocked and skipped outcomes individually. Stage 4 is complete only when all critical restore gates pass. See the November 27 closure and bounded Storage ruling in the verification record and execution ledger.
