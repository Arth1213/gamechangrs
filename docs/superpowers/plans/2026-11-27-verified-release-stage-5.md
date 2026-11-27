# Verified release Stage 5 implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to execute this plan task-by-task.

**Goal:** Verify release-critical service connections, release the tested consolidation candidate to canonical main and both hosts, and preserve all original work and rollback material.

**Architecture:** Continue on the existing isolated candidate until service, source and test gates pass. Perform an ordinary non-force merge/push only after preserving the exact pre-release main and reviewing automatic-deploy effects. Verify GitHub, Render and Lovable independently; a Git push alone is not publication proof.

**Tech Stack:** Git, React/Vite, Node analytics API, PostgreSQL/Supabase, Lovable, Render and the existing provider accounts.

**Spec:** `docs/superpowers/specs/2026-11-26-single-source-recovery-design.md`

## Global constraints

- Owner approved Stage 5, main merge/push/publication and preservation on November 27, 2026. No new overall approval loop is needed.
- Preserve backups, original worktrees, dirty/untracked files and failed attempts. No force push, branch deletion, history rewrite or broad cleanup.
- Do not replace working credentials, change DNS, weaken protections, enable learning/ingestion, or create paid services.
- No unsolicited mail, paid AI calls or paid scraping tests. If operational verification needs those actions or missing owner access, report the precise gate instead of calling configuration proof a successful operation.
- Do not deploy to the alternate `tpiegapsjeetvwsybjiu` project as a substitute for live `snlutvotzeijzqdwlank`.
- Separate main-app and analytics migrations; no blind database push. Any necessary production schema action must have an exact reviewed target and minimal reversible scope, with a pre-change capture.
- Keep secrets and private receipts outside Git in an owner-only dated backup directory. The encrypted OneDrive archive remains Stage 6.

## Review focus

- Remote main advances while local checks run: refuse blind merge and reconcile upstream before push.
- Render deploys automatically on main push: all release-critical gates must pass before the push.
- Lovable function inventory differs from candidate: distinguish unchanged pre-existing dependencies from newly required functions and verify affected flows.
- Main has preserved untracked files overlapping candidate paths: compare exact bytes and preserve conflicts before merging; never delete to force a clean checkout.
- Configuration/API status is mistaken for working external service: record signed-in behavior, missing access and skipped billable operations separately.

### Task 1: Service and source release gate

**Files:** Create `docs/verification/2026-11-27-stage-5-release.md`; update `docs/recovery/SERVICES.md` only with newly observed facts. Private pre-release receipt and source bundle live outside Git.

**Interfaces:** Consumes Stage 4 final manifest and tested commit `8fa57a496728d28a6fe939028496b900e9716ba1`. Produces a written gate verdict, source/deployment identities, required schema/function actions and remaining explicit blockers.

- [x] Verify Stage 4 artifact hashes and candidate source continuity. Run the existing pure recovery checks; expect no failures.
- [x] Record current main/candidate/remote SHA, main index hash/status, worktree list and untracked path collisions. Preserve a new candidate bundle and private pre-release receipt; expect no original changes.
- [x] Inspect signed-in GitHub access/default branch/rules/integration and Render repo/main/deploy revision/settings; inspect Lovable publish/domain/backend/function/secret-name inventory and the Google/AI/email/scrape dependencies. Never record credential values.
- [x] Inspect actual deployed app behavior and safe provider metadata. Determine whether missing functions/migrations are release-critical. No mail/payment/AI/scrape side effects during discovery.
- [x] Write passed, failed, blocked and skipped checks. If release-critical owner access, schema or credential behavior is unverified, stop before merge/push and request only the missing action or decision.

November 27 11:55 AM continuation verdict: integration gate passed after owner key entry, Render browser/PDF build smoke, fresh 455-test run and reviewer clearance. Actual authenticated PDF download and external mail/AI/scrape operations are not certified. Scoped onboarding deployment depends on GitHub source sync and gates frontend publication, not the preceding main push. No new overall approval loop is required.

### Task 2: Release validation and reviewed integration

**Files:** Existing tested source, minimal release fixes only if Task 1 proves a defect, and the Stage 5 verification record.

**Interfaces:** Consumes Task 1 passed gate; produces exact tested release SHA and rollback main SHA.

- [x] For any implementation fix, read relevant diagnosis/domain instructions, write a failing regression, implement minimally and rerun the complete affected suites. No unrelated feature/lint rewrite.
- [x] Run root/API/worker/Python suites, type checks and isolated build with learning DB safeguards as in Stage 4; preserve logs. 455 tests, types and build passed; unchanged lint debt disclosed.
- [x] Run one fresh-context release review before main changes; resolve Important/Critical findings with regressions and tests, and record deferred Minor findings. Reviewer follow-up cleared integration: no remaining Critical or Important findings; exact candidate publication checks remain required.
- [x] Recheck upstream, preserve rollback ref and handle any untracked-file collision by byte comparison and recoverable preservation. Merge the reviewed candidate normally into main; expect exact reviewed tree and preserved local work.
- [x] Push main without force only after tests/review and required service actions pass. Record remote SHA and automatic deployment ID. Final runtime patch is `0d5b842`; all 463 tests, types/build and scoped dependency audit passed. Automatic Lovable commits were reviewed and preserved.

### Task 3: Publish and verify

**Files:** Update `START_HERE.md`, recovery runbook/service status and Stage 5 verification record with observed release receipts, without falsely completing Stage 6.

**Interfaces:** Consumes exact released SHA and deployment IDs; produces separately verified GitHub, Render and Lovable status and Stage 6 inputs.

- [x] Monitor Render's exact deployment to terminal success/failure; verify the deployed commit, health and denied/authorized representative report routes. `dep-dc4ub08jo6nc73c78irg` / `0d5b842` became live at 12:19:20 PM PST; build logged zero vulnerabilities and `PDF_RUNTIME_OK`. Authenticated server PDF download remains an explicit unverified check.
- [x] Publish the matching Lovable project using its existing production domain after confirming synced source. Do not alter domain/settings or add features. Verify the live frontend build/routes, existing signed-in session and Grizzlies report/print controls. Native publication and changed assets confirmed; Dallas three-page print preview retained styling. Fresh OAuth and external paid/send actions were not tested.
- [x] Record any migration/function differences actually changed and any post-release data capture needed for Stage 6. Preserve all rollback material and originals.
- [x] Verify main/remote and worktree status, commit documentation without creating an untested code delta, and track any resulting deployments. Report each host outcome independently. Do not call unpublished or inaccessible services complete. Final source/backup hashes belong in the additive private closing receipt; Stage 6 is not certified here.
