# Game-Changrs single-source recovery design

Date: November 26, 2026, America/Los_Angeles

Status: Written design approved by the owner on November 26, 2026. Execution plan and local preservation authorized first, step by step. No consolidation, new cloud backup, or deployment is claimed complete.

## Purpose

Leave one clean, tested, recoverable Game-Changrs system. A new operator or Codex session must be able to start from the existing GitHub repository, find the matching encrypted OneDrive recovery archive, rebuild an isolated copy, reconnect the required services, and verify the important application flows.

The owner requested step-by-step execution. Report evidence after each stage. Preserve existing work before reconciling it. Do not hide incomplete coverage behind a successful Git push or ZIP operation.

## Agreed approach and alternatives

Selected: retain `Arth1213/gamechangrs` as the canonical source repository and pair each verified release with an encrypted recovery archive in the owner's existing personal `Game-Changrs-Backup` OneDrive folder. Keep obsolete demos and superseded work recoverable but outside the deployed application's runtime.

A Git-only repository cannot safely contain private database contents, credentials, and user uploads, or reproduce external account ownership. A backup-only folder cannot establish a tested canonical application version. Creating another primary repository would add another competing source of truth and risk breaking existing hosting integrations. Neither alternative meets the agreed goal.

## Scope and boundaries

### Production application

The existing `gamechangrs-phase10-deploy` checkout is the starting point, not a declaration that every newer local change is already integrated.

- React/Vite main website, authentication, Technique AI, coaching and gear marketplaces.
- Analytics API, ingestion and intelligence workers under `bay-area-u15`.
- Grizzlies portal, assessments, match analysis, playoff game plans, print/export layouts, and related calculations.
- Arth profile shipped from `public/arth` and `src/arth-profile`.
- Supabase migrations, Edge Functions, database roles/policies, and recovery tooling required by those features.
- Any additional runtime dependencies discovered in code or live configuration must be added to the dependency inventory before completion.

### Preservation, not automatic deployment

Inventory every linked worktree, independent Git repository, non-Git sibling checkout, and standalone demo under the package root. Record a disposition: integrate, already integrated, archive-only, generated/rebuildable, or unresolved. Keep an exact recovery copy of original refs and dirty source before changing any of them.

The separate animation repository, umbrella batting prototype, EdgeSignal demo, and superseded sibling directories are not automatically production applications. An archive index in the canonical repository must identify their exact recovery artifact and disposition. No useful work may become unreachable merely because it was not selected for production.

### Connected services

| Service | Recovery coverage required |
| --- | --- |
| GitHub | Repository identity, default branch, release commit/tag, relevant refs, access requirements, and any deployment hooks/actions |
| Lovable | Project identity, connected repository/branch, publish process, domain binding, and any AI gateway dependency |
| Render | Service identity, root/build/start settings, environment variable names and secret-recovery references, health checks, deploy behavior |
| Main Supabase | Database, Auth users/identities, policies, functions, Storage buckets and object bytes, provider/config settings |
| Analytics Supabase | Database schema/data, roles and access rules, analytics/report tables, migrations, connection configuration |
| Google | Actual OAuth project/client and redirect configuration, access owner, reauthorization requirements; inventory other Google services only if used |
| OpenAI / Lovable AI | Actual feature usage, model/configuration, account access, credential recovery or regeneration |
| Resend | Email integration, verified sender/domain, configuration and credential recovery; no unsolicited test email |
| Firecrawl | Actual feature usage and credential recovery or regeneration |
| Domain/DNS | Registrar/DNS provider, relevant records, hosting ownership, email records and certificate provisioning dependencies |
| Personal OneDrive | Exact recovery folder, account identity, encrypted artifacts, local and remote verification recorded separately |

Code references prove a dependency exists, not that a credential is valid or a cloud service is healthy. Each entry must distinguish inspected code, verified live configuration, tested operation, and missing access. External account ownership, subscriptions, MFA and renewed authorization cannot be recreated from Git alone.

## Starting audit findings

These are November 26 observations to recheck at execution time:

- Canonical local `main` and live GitHub `main` matched commit `2d265a3553932288bd634002218d38f0e9d92041`.
- Seventeen distinct canonical-repository commits were absent from all inspected live remote branches/tags: sixteen T20-report/learning commits and one restore-helper commit.
- Main had 40 nonignored untracked files. Automatic-restore and portal worktrees each had two tracked edits. The T20 worktree had thirteen tracked edits and fifteen untracked files. Independent repositories also had local changes.
- Nine linked worktrees and several non-Git sibling checkouts exist. An all-refs bundle does not capture dirty files or ignored runtime data.
- The main analytics `storage` directory contains approximately 1 GiB of mostly ignored runtime artifacts.
- Existing restore documents refer to old snapshots, include an unfilled guide template, and disagree on local API proxy/port configuration.
- The October 4 analytics backup at `285f0f9` predates the later `grizzlies_game_plan` table. Its existence does not establish a current full backup.
- A required threat-score migration is absent from both curated migration lists. Database ownership and schema coverage need reconciliation, not indiscriminate migration execution.
- Root `.env` is tracked. Classify its contents and relevant Git history before publishing new recovery refs; do not assume every value is a secret or that the archive is secret-free.
- The personal OneDrive backup directory had no November 26 recovery point when inspected. The connected SharePoint tool exposes a business account, which is not the approved backup destination.

## Recovery artifacts

### In Git

- Tested application source and versioned migrations with explicit database ownership.
- Lockfiles and recorded/tested runtime requirements.
- Secret-free environment templates and service/deployment inventory.
- A single `START_HERE` recovery entry point, human installation guide, Codex recovery prompt, and verification commands.
- A versioned release/recovery manifest linking the exact source commit to backup artifact hashes, timestamps, dependency versions, and restore-test results.
- A disposition ledger for every discovered branch, worktree and standalone app.

Never commit private player evidence, database dumps, account tokens, passwords, API secrets, or uploaded user content merely to make Git status clean. Review operational scripts and source artifacts for embedded secrets before staging them.

### In the encrypted recovery archive

- Git bundles preserving the relevant repositories and refs, plus appropriate source snapshots.
- Staged/unstaged binary patches, untracked source, and required ignored runtime artifacts for each workspace being preserved, with path mappings and exclusions recorded.
- Fresh, read-only database exports for both Supabase projects, including the actual schema, required role definitions where available, and Auth-related data needed for consistent UUIDs and access grants.
- Storage object bytes, metadata, policies and bucket settings. Storage SQL metadata alone is not an object backup.
- Private report/evidence payloads required to reproduce the current reports.
- Recoverable secret/configuration material, where access permits, with its source and recovery limitations documented without exposing values in logs or public manifests.
- The matching restore guide, Codex prompt, manifests, integrity hashes and verification receipts.

Use a dated folder and exact artifact names with Los Angeles date/time. Keep a portable outer index containing no secrets, plus a cryptographic hash of the encrypted artifact. Do not ship the decryption secret beside the archive. Before declaring the backup recoverable, prove the owner can recover the decryption secret independently of this Mac. Choose the supported encryption mechanism after inspecting existing tooling; do not invent an inaccessible machine-only key.

## Execution sequence

1. **Preserve the baseline.** Refresh the inventory, identify sensitive material, capture refs and dirty work in a protected local snapshot, verify it can be read, and record all exclusions. This is a pre-change safety copy, not the final recovery certification.
2. **Reconcile source in isolation.** Use an isolated consolidation worktree/branch. Review unpushed commits and dirty changes against current `main`, integrate useful functionality, avoid duplicating already-merged work, and archive superseded material. Pin and test dependencies; do not migrate to a new architecture or upgrade packages wholesale.
3. **Complete recovery wiring.** Reconcile migration ownership, environment templates, local startup/proxy behavior and scripts. Inventory real hosting, Auth, OAuth, email, AI and DNS settings. Record anything requiring account access instead of guessing or substituting credentials.
4. **Capture and rehearse a restore.** Create fresh read-only exports and object backups, then restore into an isolated target. Never restore into the existing production databases. Verify integrity, application flows, authorization and private report coverage using the planned release candidate.
5. **Release the verified candidate.** Review the final diff and test results, reconcile any new upstream commits, merge/commit/push the approved release and verify the actual deployed revisions and behavior. Keep a rollback reference. Deployment must not race ahead of recovery tests through an automatic `main` push.
6. **Seal the final recovery point.** Package the exact final source revision, matching database/object capture and post-release changes if any. If packaging/documentation changes alter the final commit, rerun affected checks and record the final binding. Copy to the approved personal OneDrive, verify local hashes, then verify remote upload independently. Publish the exact archive location and recovery instructions. Retain original worktrees/backups until the validated final state is accepted.

Execution is native in this chat unless the owner chooses otherwise. Focused independent reviews are permitted where the selected workflow requires them. Report stage completion and actual blockers; do not ask again about choices already agreed.

## Restore isolation and verification

- Use a fresh checkout at the manifest's exact commit, not whichever commit happens to be on `main` later.
- Restore into local Supabase with its required services or a separately approved staging environment. Plain PostgreSQL alone does not replace Supabase Auth, Storage and Edge Functions. New paid services require explicit approval.
- Use isolated environment files and explicit target identifiers. Verify database identities before restore/migration commands; refuse known production targets. Never load a backed-up production DSN as a convenient default.
- Match frontend and analytics API to the same isolated Auth project. Preserve Auth UUIDs and analytics grants, or explicitly validate any controlled remapping.
- Disable background ingestion, publication, mail delivery and billable AI calls during the restore test unless specifically authorized. Mocks prove wiring only; record skipped live integrations rather than reporting them as tested.
- Verify checksums, archive extraction and Git bundle restoration. Match database table counts/key identifiers and Storage object manifests to the source capture; account for changes during a non-atomic multi-service snapshot. Coordinate a brief write pause only with approval if consistency cannot otherwise be established.
- Install from both package lockfiles in the fresh environment. Run builds, type checks, relevant unit/integration tests and an actual offline Chromium launch for worker prerequisites.
- Verify the main website, `/arth/`, login and permissions, analytics assessment/intelligence, Grizzlies schedule, completed reports, all three playoff plans, and print/export behavior. Exercise denied and authorized access, not just public health endpoints.
- Verify representative marketplace, coaching and Technique AI flows with isolated test data. Do not contact real users or start production jobs.
- Record pass/fail/skipped separately for every dependency and feature. Missing cloud access or a skipped critical flow prevents an unconditional 'fully restored and working' claim.

## Meaning of one clean final state

- One canonical production repository and a documented, tested release on GitHub `main`.
- No valuable source existing only as an unexplained local edit or commit. Every divergent item has a reviewed disposition and a verified recovery location.
- The canonical checkout has no unexplained tracked or nonignored changes. Remaining private/generated files are intentionally managed, not silently deleted or broadly ignored to conceal unfinished work.
- No competing active checkout is presented as the source of truth. Historical branches/worktrees remain recoverable and clearly labeled; deleting remote branches or original workspaces is not part of this authorization.
- Deployment revisions/configuration are checked separately from Git synchronization.
- A dated encrypted recovery archive, independent key recovery, current instructions and a recorded isolated restore test are available.
- Local OneDrive copying and remote cloud upload are distinct acceptance checks. The final report states explicitly if remote verification is unavailable.
- No open critical restoration or security blocker is described as 'complete'.

## Constraints and explicit non-goals

Do not force-push, rewrite history, delete backups/worktrees, replace working credentials, change DNS, overwrite production databases, or enable new paid services without separately resolving the exact need and obtaining authorization. Do not email backup artifacts or upload them to a business OneDrive. Do not add unrelated features, promise validated machine learning from branch names, or reactivate learning/ingestion jobs as part of a restore.

The owner approved the overall recovery structure, not a blind merge of every historical implementation. Material conflicts that change user-visible behavior must be surfaced with a recommendation before choosing one.

## Builder decisions and remaining access checks

The builder chooses focused file layout, snapshot tooling, test organization, and conflict-free integration order within these constraints. Verify repository visibility, cloud account access, existing secret-recovery tooling, available local restore runtime and storage capacity during the first stage. Bring only genuinely missing authority, unavailable recovery material, or behavior-changing conflicts back to the owner.

## Execution authorization

The owner approved this written design and explicitly requested the execution plan and preservation of all local work first. Execute the preservation stage now; report its evidence before moving to consolidation. Later stages need their own concrete task plans informed by the preserved inventory, not another approval of the overall architecture.
