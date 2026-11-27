# Stage 3 recovery wiring and service audit

Date: November 26, 2026, Los Angeles. Scope: isolated branch `codex/consolidate-recovery-20261126`, based on Stage 2 `c88f925`. **Production recovery remains blocked; no full restore is claimed.**

## Implemented and verified

- Exhaustive migration ownership: 37 main-app migrations, 17 analytics migrations, one explicitly excluded historical duplicate, and one analytics base schema. All 55 migration-directory SQL files have a disposition; all 56 inventoried files have SHA-256 hashes. No SQL was executed by the audit.
- Added the missing analytics threat-score migration and the idempotent main-app career-summary migration to their correct lists. Retained the overlapping historical coaching bootstrap as excluded, not deleted.
- Added private local environment templates and a fail-closed, no-network/no-startup preflight. It checks explicit loopback targets, matching public Auth keys, disabled side-effect settings, owner-only files and migration coverage. Invalid values are not printed. Actual database isolation and key validity remain separate checks.
- Reproduced Vite's incorrect default port as an HTTP 500, then verified a real loopback request reaches API port 4010 with path/query rewriting intact. Hosted API fallback and existing frontend project settings were not changed.
- Added canonical START_HERE, installation gates, Codex recovery prompt, machine-readable service observations and an explicitly incomplete recovery manifest. Older top-level restore entry points are marked historical; original content and worktrees remain preserved.

## Test evidence

Final full run after review fixes: **423 passed, 0 failed, 0 skipped**: 131 root/frontend/recovery, 265 API/worker, 27 Python. TypeScript app check and production Vite build passed. The Vite large-chunk warning remains. Lint remains **54 errors / 47 warnings**, identical to the Stage 2 count; this is not a lint-clean release. The ordinary build proves compilation only and embeds the existing production Auth configuration; it was not served/deployed or certified as isolated recovery output.

The backend suite used the preserved disposable PostgreSQL 18.4 server on loopback port 54876 and the `learning_test` database with production DB/Auth/AI environment settings unset. Cached historical test fixtures stayed private. Local synthetic/model regression tests do not activate production learning or prove prospective model quality. Supabase's accessible live servers report Postgres 17.6; the temporary test server is not a production-version/full-Supabase compatibility certification.

Reproduce the commands and fixtures using the [Stage 2 test instructions](2026-11-26-stage-2-consolidation.md#test-isolation-and-reproducibility). Stage 3 logs are retained in `.superpowers/sdd/2026-11-26-recovery-wiring-stage-3/` in this candidate (ignored local evidence, not portable archive content). Preflight examples were checked and correctly rejected until filled; a synthetic complete configuration passes without making external requests.

Independent whole-stage review: one fresh reviewer inspected `c88f925..09c1b0b`. Four Important findings were accepted and fixed in one pass; no Critical or Minor findings. No second review was used.

1. Independent SQL discovery now traverses source beyond the top-level migration folder; an omitted bootstrap and nested SQL fail the audit. Regression failed before the fix and passed afterward. Dependency, generated and private runtime directories remain excluded.
2. Equal anon keys on both sides no longer bypass detectable hosted-project/issuer conflicts. Regression failed before the fix and passed afterward; privileged identical keys are also rejected. Opaque key validity is still explicitly unverified.
3. The unsafe early ordinary-build instruction was removed from the recovery guide. An actual artifact check confirmed one generated bundle contained the production Auth project. Building/serving the restored frontend is now explicitly gated on Stage 4's isolated environment procedure; no new safe-build claim is made.
4. The real Vite proxy test now isolates both cwd-based config loading and Vite's env directory, and asserts the upstream before making HTTP. A hostile private-env fixture failed before the fix and passed afterward without contacting its override.

All 423 tests, types and compilation then passed. Diff/JSON/local-link checks passed; the secret-pattern review's sole credential-URI match was a synthetic `production.example` negative-test fixture, not a credential. Deferred Minor findings: none.

## Service audit outcome

Read-only observed successes: GitHub repo/default branch/ref, public website and production Auth settings, accessible Supabase project health/REST schema/Storage/function metadata, Render health/database response and anonymous protected-route rejection, DNS records, local personal OneDrive directory presence. See [service evidence](../recovery/services-20261126.json) for exact scope and initial failed attempts.

**Critical unresolved identity:** production frontend uses `snlutvotzeijzqdwlank`; deployment config names `tpiegapsjeetvwsybjiu`. The current management account accesses only the configured project and analytics `azgebbtasywunltdhdby`, not the live frontend project. No mapping was changed. An accessible project's healthy status cannot certify the live site's database/Auth/Storage recovery.

Render/Lovable dashboards require owner login. Current deployed commit, private environment bindings, Google OAuth client ownership/redirects, AI/mail/Firecrawl key validity, complete DNS ownership, personal OneDrive remote upload and independent encryption-key recovery are unverified. No paid/provider operation or unsolicited email was used to test them.

## Scope held

- Original local and remote `main` remained `2d265a3553932288bd634002218d38f0e9d92041` at the pre-review check. Original main index SHA-256 stayed `535c97a5ffd4eba9f47dc171a0f7bc5fce7a8e4f79fe62af7919e41d9a4b370f`; its same untracked preservation/planning files remain.
- No main merge, push, publish/deploy, production DB write, credential/DNS change, archive upload or source deletion.
- Stage 1 archives are retained but predate this candidate. No new encrypted archive exists. The local OneDrive folder's newest observed date-named directory was `20261004`; remote cloud state is unverified.
- Full service startup remains gated on Stage 4. Ordinary API/Vite commands can load existing environment defaults; this stage intentionally does not present them as a safe one-command restore.

## Decisions and cost

1. Explicitly exclude the duplicate SQL bootstrap instead of replaying every file. Cost: actual fresh restore ordering still needs Stage 4 proof.
2. Use available management CLI/read APIs, recording signed-out dashboards as unavailable. Cost: account-side hosting/provider settings are not fully certified.
3. Preserve the conflicting main-app project mappings. Cost: production data/Auth/Storage recovery cannot be certified until ownership/intent is resolved.
4. Keep startup behind the Stage 4 isolation gate. Cost: this checkpoint is not a complete one-command reinstall.
5. Keep full restore, migration replay and actual key validity at Stage 4, as set aside by the reviewer. Cost: no usable restored-application certification yet.
6. Keep owner-only dashboard/provider checks blocked or untested, as set aside by the reviewer. Cost: not every service connection is verified.
7. Keep merge/deployment/encryption/key/cloud receipts at their later approval gates, as set aside by the reviewer. Cost: no published candidate or current certified cloud archive yet.
8. Retain pre-existing lint debt rather than expand into unrelated app changes. Cost: 54 errors/47 warnings remain.

## Next gate

Obtain owner access to the live Supabase/Lovable/Render configuration, reconcile the project mapping without changing it blindly, then separately approve Stage 4's fresh DB/object capture and isolated restore plan. Keep main unchanged until the later release gate.
