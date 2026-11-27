# Stage 2 source disposition

Date: November 26, 2026 (America/Los_Angeles).

Candidate branch: `codex/consolidate-recovery-20261126`.
Base: `2d265a3553932288bd634002218d38f0e9d92041`.
Canonical repository remains `Arth1213/gamechangrs`. This is a local candidate, not a release, deployment or new cloud recovery point.

## Recovery location for every original

The original package root is `/Users/artharun/Downloads/GAME-CHANGRS`.
The protected Stage 1 folder is:

`/Users/artharun/Downloads/GAME-CHANGRS/backups/20261126/local-preservation-170149-PST`

| Artifact | SHA-256 | Coverage |
| --- | --- | --- |
| `game-changrs-full-local-verified.tar.gz` | `bfbd65eb7e04c4a41b81b6652a1228e883aa7e91fc83799359228f91e2892c93` | Entire original package, including dirty/ignored files, original Git directories and sibling apps; excludes only its own preservation folder |
| `companion-workspace.tar.gz` | `5a4eeb5d26be07e772cf2eabc39c39d610165b9c8cb13c115e06f4cf4345048b` | Companion report previews and private source/evidence workspace |

The first, superseded `game-changrs-full-local.tar.gz` is retained but is **not** the verified archive. Use the filename containing `verified`.

Stage 1's `package-before.json`, `package-after.json`, `package-restored.json`, companion equivalents, `verification-receipt.json`, `git-restore-verification.json`, `git-source-state-check.json` and `SHA256SUMS.txt` provide the path/hash/mode/link and Git restoration evidence. `git/repositories.json` maps each repository and worktree ID below to the original absolute path, HEAD, refs and captured index. Each worktree directory includes its original status, index and binary patches. The full archive holds untracked and ignored bytes, not just Git content.

These are private, **unencrypted local preservation artifacts**. Do not upload them as-is. Independent key recovery, fresh databases/Storage objects, restore rehearsal and encrypted personal OneDrive upload remain later stages. Raw extracted linked worktrees contain original Git pointers; use the verified portable Git reconstruction procedure rather than running Git blindly inside an extracted tree.

## Canonical repository and linked worktrees

All worktree paths below are under `gamechangrs-phase10-deploy/`; linked trees are under `.worktrees/`. All original branches, dirty files and directories remain in place.

| Source / preservation ID | Disposition | Reason and candidate result |
| --- | --- | --- |
| Main `2d265a3`, `git/repo-3/worktree-1` | Retained baseline | Main website, Auth, analytics access, Arth profile, current Grizzlies portal, three playoff plans and print implementation remain the starting version. Main itself is not changed. |
| `arth-subpage-html`, `9b2c53a`, `repo-3/worktree-2` | Already integrated | No unique branch commits beyond main. Preserve current `public/arth` and `src/arth-profile`, including newer normalized asset names. |
| `automatic-restore-points`, `21aae33`, `repo-3/worktree-3` | Archive-only experiment | One unique commit and two dirty files. Verification checks presence, not complete hash/readback/cloud integrity; default encryption recovery is machine-bound; database copies may be plaintext. Do not activate this helper. Its exact source remains recoverable. |
| `grizzlies-2026-portal`, `2999188`, `repo-3/worktree-4` | Branch already integrated; two dirty files archive-only | Added canonicalization helper and test are not called by season aggregation. No demonstrated integration gap justifies changing current player aggregation semantics. |
| `grizzlies-action-and-milc-logo`, `0b9ba74`, `repo-3/worktree-5` | Already integrated | No unique branch commits; clean original tree. |
| `grizzlies-live-west-analysis`, `db0a22b`, `repo-3/worktree-6` | Already integrated | No unique branch commits; clean original tree. |
| `lovable-ncca-top-players`, `15b7f2e`, `repo-3/worktree-7` | Already integrated | No unique branch commits; clean original tree. |
| `ncca-top-players`, `3c18cb7`, `repo-3/worktree-8` | Already integrated | No unique branch commits; clean original tree. |
| `t20-learning-reports`, `a69d7a4`, `repo-3/worktree-9` | Integrated selectively | Merge retains 16 unpublished commits and useful dirty cross-league integration. Preserves newer main coach-plan selector, historical-summary semantics, playoff migration and print implementation. New reconciliation regressions cover these overlaps. |
| `unified-refresh-contract`, `090ee51`, `repo-3/worktree-10` | Already integrated | No unique branch commits; clean original tree. |

T20 integration includes immutable learning records, queue/control, evaluation and correction gates, additive migrations, Python training/evaluation code, shared report rendering, private export allowlisting, and cross-league adapters/identity checks. No learning job is enabled, no production model is promoted, and no accuracy improvement is claimed.

T20 untracked source promoted into the candidate: the cross-league worker module/test; `docs/data` adapter/index/builder/readiness scripts and tests; hash-pinned source manifests and public roster identifiers. Raw profile observations, historical status notes, generated report JSON/HTML and raw player evidence remain private/archive-only. They are not web assets or training inputs by default. All original T20 material remains under its original archive path.

## Sibling copies, independent apps and operational material

Source comparisons used Git blob hashes against main and every object in canonical Git history, followed by review of nonmatching runtime source. Counts below exclude dependencies, Git internals, linked worktrees, virtualenvs, storage/exports, environment files and generated/cache directories. They are source-comparison counts, not full-backup coverage counts.

| Source (relative to package root) | Same as main / historical / unmatched | Disposition and inspected differences |
| --- | --- | --- |
| `gamechangrs-main` | 114 / 62 / 4 | Superseded checkout. Old pose hook uses fixed 30 frames and full-body checks; current main has adaptive sampling/readiness/cache and upper-body support. Old VideoAnalyzer wording matches the old hook. Old About copy is superseded. Fourth unmatched item is `.DS_Store`. Do not overwrite newer source. |
| `gamechangrs-phase10-deploy-codex-general` | 84 / 16 / 9 | Reduced Gear/Contact-only shell and historical workspace notes. It omits current analytics/coaching routes; archive-only, not the main website. |
| `gamechangrs-phase10-deploy-codex-min` | 173 / 97 / 1 | Superseded subset, no unmatched runtime source. Unmatched item is `.DS_Store`. |
| `gamechangrs-phase10-deploy-codex-safe` | 243 / 98 / 11 | Superseded copy. Unmatched items are workspace/ignore metadata and Supabase local state, not missing runtime features. Private environment remains in the protected archive, never imported into the candidate. |
| `_worktree-archives/push-analytics-fix-20260529-233412/gamechangrs-repo-main-worktree` | 208 / 114 / 53 | Independent historical repo at `3933005`, preserved as `git/repo-1`. Old Auth/server/App/CORS differ from newer access-gated main; April Phase 8 handoff is pre-current tenancy/ingestion behavior. Keep newer code. Historical refs and 54 dirty files/127 untracked files are retained, not discarded. |
| `animated-bar-chart` | 0 / 0 / 12 | Independent Remotion demo, `78e802c`, `git/repo-2`. Two dirty animation files preserved. Not a production route, not merged into the deployed bundle. |
| `sports-edge-platform` | 0 / 0 / 4 | Independent EdgeSignal demo. Preserve `README.md`, `app.js`, `index.html`, `styles.css`; no production wiring. |
| Package-root batting prototype | Separate non-Git files | Archive-only prototype, not a replacement for current Technique AI. |
| `tools/recovery` | Four tested source files | Integrated at canonical `scripts/recovery/`: tree inventory and Git capture plus real-filesystem/Git tests. These are preservation primitives, not a full encrypted cloud-backup system. |
| Canonical untracked `work/` | Historical operational scripts | Archive-only one-off repairs/publications/backups with production-specific context. Do not execute or auto-stage them. |
| Canonical untracked design/Stage 1 plan and `.superpowers/` | Recovery history | Preserved in Stage 1 including `final-status-docs`; Stage 2 gets its own plan, disposition and verification record. Existing scratch is not deleted. |
| `bay-area-u15/storage`, uploaded/private payloads, `.env` variants | Required private recovery material | Preserved locally, excluded from new Git additions. Coverage and service restoration require later stages. |
| `node_modules`, build output, browser caches, virtualenvs | Generated/rebuildable | Original bytes remain preserved; candidate recreated dependencies from existing lockfiles. Not committed. |
| Companion visualization workspace | Private evidence and standalone previews | Preserved by `companion-workspace.tar.gz`; cached report used only for local regression checks. No generated private report is committed or published. |

The complete file-level comparison is retained in this plan's ignored workspace as `source-inventory.json`. It records path, size, Git blob hash, comparison and main-path presence, not file contents or credential values. No original copy has been deleted or designated safe to delete.

## Decisions and boundaries

- Keep existing tests and code history; do not pretend consolidation of existing work was test-first. New reconciliation defects receive observed failing tests before fixes.
- Existing main lint debt is 54 errors and 47 warnings. Candidate must not add lint findings, but Stage 2 is not an unrelated whole-application lint rewrite.
- Preserve old backup experiments rather than activate them. Proper recovery wiring is Stage 3.
- Retain all scratch and preservation evidence through acceptance. This costs local disk space.
- Migrations are not applied to production in Stage 2. Learning tables/revision controls must be reconciled and migrated in the appropriate analytics database before release. Keep learning disabled until explicit operational approval.
- This source consolidation does not certify live credentials, OAuth, Lovable/Render revisions, Supabase Auth/Storage restoration, production report freshness or OneDrive sync. Those checks remain part of the approved later stages.
