# Stage 3 recovery wiring implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Native execution, then one independent review. Steps use checkbox syntax.

**Goal:** Make recovery configuration explicit and testable, and audit accessible service connections without modifying main or production.

**Architecture:** Continue from isolated candidate `c88f925`. Keep migration ownership in an exhaustive catalog, local recovery configuration in secret-free examples, and a fail-closed preflight that validates isolated targets before offering startup commands. Record live observations separately from code-derived settings and unavailable account access.

**Tech Stack:** Existing Node/Vite/Express, PostgreSQL/Supabase, built-in Node test runner and existing lockfiles. No wholesale upgrades.

**Spec:** Approved `2026-11-26-single-source-recovery-design.md` in the original canonical checkout. The owner explicitly authorized Stage 3 execution; native method and design are already approved.

## Global Constraints

- No main edits/merge, push, deployment, production SQL writes, credential changes, DNS changes, outbound email, billable AI, ingestion or learning activation.
- Read-only service checks may use existing authorized credentials; never print or commit their values.
- Fresh database/object capture and isolated restoration belong to Stage 4. Encrypted upload and independent key recovery belong to Stage 6.
- Preserve original source, snapshots and worktrees. Keep Stage 2 lint debt disclosed.
- Distinguish code inventory, live configuration, operational tests and unavailable checks. A healthy endpoint does not certify all features.

## Review Focus

1. All SQL files must have exactly one reviewed owner or explicit exclusion; duplicate historical bootstrap must not replay over its replacement.
2. Recovery checks must reject remote/production targets, cross-project Auth settings, service keys in frontend settings and enabled external side effects without leaking values.
3. Local proxy and API ports must agree; generated recovery commands must not load production defaults implicitly.
4. Service observations must not inflate account/configuration checks into restore certification; secrets and private records stay out of reports.
5. Incomplete manifests and missing archive/key/cloud receipts must remain visibly incomplete rather than look like a usable certified release.

## Task 1: Migration ownership and integrity

**Files:** `scripts/recovery/migrations.mjs`, `scripts/recovery/migrations.test.mjs`, `migration-manifests/ownership.json`, existing curated migration lists.
**Interfaces:** `auditMigrations(root)` returns `{ok, errors, counts, files}`; no database connection or SQL execution. Every file has a content hash in its returned inventory. The catalog names manifest paths, bootstrap files and excluded SQL with reasons/replacements.

- [x] Add failing real-filesystem tests for unassigned/duplicate/missing files, unsafe paths, explicit exclusions and required threat-score ownership.
- [x] Implement catalog audit; classify the two omitted main-app SQL files and add analytics threat score to its owning list. Preserve historical duplicate with an explicit exclusion.
- [x] Run tests and `node scripts/recovery/migrations.mjs`; expected complete coverage, no database access.
- [x] Commit only candidate changes.

## Task 2: Safe local configuration and startup

**Files:** `scripts/recovery/preflight.mjs`, `scripts/recovery/preflight.test.mjs`, `recovery/env/*.example`, `vite.config.ts`, `scripts/recovery/proxy.test.mjs`, `package.json`.
**Interfaces:** `checkLocalConfig({frontend,api})` returns `{ok,errors,summary}` with only safe fields; CLI reads explicit files and never launches services. Config templates bind frontend/API to the same isolated Auth URL, analytics to a separate loopback database, API port 4010 and frontend port 8080. `recovery:check` validates configuration plus migration coverage.

- [x] Add failing tests for mismatched/remote targets, nonpublic frontend keys, missing settings, nonlocal API/proxy, enabled AI/mail/learning/UI, invalid ports, and redacted failures. Test Vite proxy against a real loopback HTTP server.
- [x] Implement guarded configuration check and secret-free templates; align default Vite proxy with API 4010. Preserve hosted runtime configuration and existing tracked public frontend configuration pending hosting verification.
- [x] Run focused tests, existing API/root suites, types and build. Expected preflight rejects incomplete examples; a complete synthetic local config passes without external requests.
- [x] Commit only candidate changes.

## Task 3: Service verification and operator handoff

**Files:** `START_HERE.md`, `docs/recovery/INSTALL.md`, `docs/recovery/CODEX_RECOVERY_PROMPT.md`, `docs/recovery/services-20261126.json`, `docs/recovery/SERVICES.md`, `recovery/manifest.example.json`, `docs/verification/2026-11-26-stage-3-recovery.md`, package entry points.
**Interfaces:** Service inventory records identity, code/config/operation evidence, credential recovery references and blockers. Manifest template is explicitly incomplete, contains no secrets and identifies all required source/database/Storage/key/restore/cloud evidence. The Codex prompt starts with integrity and isolation checks, never automatic production restoration.

- [x] Read-only checks: Git refs, accessible Supabase projects/functions/secrets names/Auth/storage metadata, public site/API, published frontend project identity, DNS, local OneDrive presence. Obtain dashboard settings only if already authenticated; otherwise record exact access needed.
- [x] Write concise canonical recovery guide and Codex prompt; mark legacy guides historical. Document absent credentials and live configuration drift without guessing or replacing settings.
- [x] Run whole candidate tests, types/build, real proxy check and secret-safe diff inspection. Obtain one independent stage review and fix Important/Critical findings with regressions.
- [x] Commit and hand off verified/blocked results. Confirm main HEAD/index unchanged. No push, publish or backup upload.

Service audit scope completed with explicit access blockers, not with a claim that all connections work. Full restore, isolated build/startup, deployment and cloud archive remain later stages. See the Stage 3 verification report for review fixes and gate decisions.
