# Stage 2 source consolidation implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Execute natively; one fresh whole-branch reviewer at the end. Steps use checkbox syntax.

**Goal:** Produce a reviewed, tested candidate that consolidates useful preserved local source without changing main or production.

**Architecture:** Base the isolated candidate on main `2d265a3553932288bd634002218d38f0e9d92041`. Integrate the T20 branch with its reviewed cross-league supplement while preserving the newer playoff routes, scoped evidence and printable coach plans. Keep obsolete prototypes and unsafe backup experiments recoverable through the Stage 1 archive rather than adding them to the runtime.

**Tech Stack:** Existing locked React/Vite, Node/Express/pg/Playwright and Python T20 dependencies. Temporary localhost PostgreSQL for database tests.

**Spec:** The approved `2026-11-26-single-source-recovery-design.md` in the original canonical checkout, preserved in Stage 1 `final-status-docs`. This plan implements stage 2 only.

## Global Constraints

- Do not change main, push, publish, delete original work, rewrite history or change cloud configuration/data.
- Do not activate learning, ingestion, model promotion, email or paid AI calls.
- Do not copy production DSNs into the candidate. Database tests must use dedicated loopback targets.
- Preserve the three playoff game-plan routes, private access gates, MiLC-2026-only opponent scope and print behavior from main.
- Partial cross-league role history remains supplementary scouting, not training data or calibrated opponent-specific evidence.
- Keep private payloads, raw data, credentials, database exports and user uploads out of Git.
- Install lockfiles without wholesale package upgrades. Record pre-existing failures separately from introduced regressions.
- Retain all original source/checkouts and Stage 1 artifacts, including the plan workspace, through acceptance.

## Review Focus

1. Reconciliation must not remove the existing `?view=game-plan` view or three playoff plans while sharing report rendering. Test actual rendered views.
2. Pre-migration analytics databases must fail safely, not silently publish unreviewed learning or leak private data. Exercise migration-backed lifecycle and authorization tests locally; record deployment prerequisite explicitly.
3. Cross-league incomplete or unreviewed identities must not become trained or certain matchups. Run validation, cutoff, eligibility and identity-version regressions.
4. Report export must retain opponent scope and escape untrusted text without serializing session data. Run export tests and desktop/mobile/print checks.
5. Historical checkout files must not overwrite newer Arth assets, API authorization or analytics behavior. Record every source disposition with artifact mapping and inspect nonmatching source.

## Task 1: Inventory and isolated baseline

**Files:** Create `docs/recovery/source-disposition-20261126.md` and a machine-readable file-level audit under the ignored plan workspace.
**Interfaces:** Consumes preserved original trees and refs; produces a source disposition ledger and baseline test logs.

- [x] Inspect every changed worktree, standalone app and old sibling checkout. Compare source hashes and relevant diff content, excluding private payload contents from logs.
- [x] Establish immutable base, create isolated branch, install both lockfiles.
- [x] Run backend worker/API tests, frontend/script tests, TypeScript, build and lint. Expected: capture exact pass/fail counts and pre-existing failures; no cloud access.
- [x] Record which sources to integrate, already integrated, archive-only, generated or unresolved.

## Task 2: Consolidate T20 learning and report history

**Files:** T20 branch additions under `bay-area-u15/apps/worker/src/learning`, `ml`, migrations, tests, report components/exporters; cross-league source/adapters/tests; merge overlaps in portal service, migration list, cricket API types and report route.
**Interfaces:** Consumes main plus preserved T20 commits and dirty patch; produces an additive candidate with current coach-plan behavior and immutable learning/report revisions.

- [x] Import the existing T20 commits into the candidate only; inspect and resolve overlaps against both parents. Existing tests are retained, not represented as newly authored TDD.
- [x] Apply preserved cross-league source edits and vetted nonsecret data tooling. Do not import raw private evidence.
- [x] Add a behavior regression that renders the current coach-plan route and historical summary fallback; observe failure before reconciliation fixes.
- [x] Preserve coach-plan routing and current summary semantics while using shared report content. Expected: regression passes and current main tests remain green.
- [x] Provision dedicated temporary loopback PostgreSQL and isolated Python dependencies; run all worker/API/frontend/data/export/Python tests and real cached historical lifecycle acceptance when available.
- [x] Commit tested source to the isolated candidate, never main.

## Task 3: Preserve useful recovery utilities and review full candidate

**Files:** `scripts/recovery/{tree-inventory,capture-git}.mjs` and their tests; source disposition ledger; stage verification receipt.
**Interfaces:** Consumes Stage 1 tools and Task 2 candidate; produces reproducible preservation primitives and an evidence-backed handoff.

- [x] Integrate the already-tested Stage 1 inventory/Git capture utilities at their canonical recovery location. Run their real-filesystem/Git fixtures.
- [x] Keep the old automatic backup helper archive-only; document its limitations. Keep the unused portal canonicalization helper archive-only unless inspection proves an integration gap.
- [x] Complete source disposition for originals, including unmatched files and private/generated material; retain exact preservation references.
- [x] Run fresh full suites, TypeScript, build, diff check, browser checks and secret-safe candidate inspection. Record actual failures/skips, not just successful subsets.
- [x] Obtain fresh whole-branch review, fix critical/important findings with failing regressions then rerun suites.
- [x] Commit candidate and report exact branch/commit, test results, remaining blockers and deferred work. Verify original main HEAD/status remain unchanged. No merge/push/deploy.

## Completion

Stage 2 application-source candidate: `74f61bc`, branch `codex/consolidate-recovery-20261126`. All 407 tests passed again after this commit; application types, build and desktop/mobile checks passed. Four independent-review findings were fixed with regressions. Existing lint remains 54 errors and 47 warnings. See [verification receipt](../../verification/2026-11-26-stage-2-consolidation.md) for evidence and limits.

Original main remains `2d265a3553932288bd634002218d38f0e9d92041`, with the original index and untracked items unchanged. Keep this candidate and all preservation work. No merge, push, deployment, production migration or OneDrive upload is part of this completion.
