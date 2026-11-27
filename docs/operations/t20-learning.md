# T20 learning: controlled operation and rollout

## Current release state

As of 2026-09-20 this branch is locally implemented and tested. Production schema, consumer activation, model promotion, report publication, website deployment, Git push and OneDrive restore-point updates are separate release actions. None is implied by a local test passing.

The real historical replay fitted all five targets twice. **None passed promotion policy.** The 61 eligible matches are from 2025; current 2026 inputs failed strict source reconciliation. Existing reports therefore remain observed/rule-based, not falsely labelled as ML. See [verification receipts](../verification/2026-09-20-t20-learning.md). No claim of higher win probability or automatic improvement per match is supported.

## Runtime and secrets

- Locally verified: Node 25.8.0, Python 3.12.14. Use the existing Node lockfile and committed `bay-area-u15/ml/requirements.lock`.
- Build an isolated environment: `python3.12 -m venv bay-area-u15/ml/.venv`, then `bay-area-u15/ml/.venv/bin/python -m pip install -r bay-area-u15/ml/requirements.lock` and `.../bin/python -m pip check`.
- Set `T20_LEARNING_PYTHON` to the absolute Python path on the worker host. `T20_PYTHON_PATH` remains a compatibility alias; the canonical variable wins.
- `T20_LEARNING_ENABLED=false` by default. Enable only after the rollout checks below.
- Existing analytics `DATABASE_URL` and SSL configuration belong to the Node worker. Never change the frontend Supabase auth URL to activate analytics learning. Never put database credentials into Git or logs.
- The Python child receives a restricted environment, not database credentials. BLAS/OpenMP thread counts are fixed to one; fitting is outside database transactions and bounded by a 15-minute timeout. No pickle is served.

## Commands

Run from the repository root, using the deployment's existing secret configuration:

```sh
npm --prefix bay-area-u15 run learning:doctor
npm --prefix bay-area-u15 run learning:worker
npm --prefix bay-area-u15 run learning:once
npm --prefix bay-area-u15 run learning:enqueue -- --series SERIES_CONFIG_KEY
npm --prefix bay-area-u15 run learning:promote -- --runKey RUN_KEY --target TARGET --actor OPERATOR --reason "Reviewed untouched-test receipt"
npm --prefix bay-area-u15 run learning:rollback -- --runKey PRIOR_RUN_KEY --target TARGET --actor OPERATOR --reason "Rollback reason"
```

The persistent `learning:worker` command must be supervised by the existing worker deployment. `learning:once` is a manual smoke run, not a continuously learning service. The doctor is read-only: missing schema/Python is `blocked`; no persistent heartbeat is `inactive`; a heartbeat older than 120 seconds, failed job or invalidated selected target is `degraded`.

Promotion/rollback are privileged operator commands, not browser endpoints. An actor string is an audit label, not authentication; access to the analytics database credentials is the privilege boundary. Each target is independently gated and logged. Automatic ingestion never promotes a model or publishes a report. Rollback only accepts a previously selected, still-valid run. Targets: `over_runs`, `over_wicket`, `over_dot_fraction`, `entry_runs6`, `entry_dismissed6`.

## Queue, storage and recovery

Only validated, completed MiLC 2025/2026 source changes enter the fitting queue. Identical enqueue is deduplicated. At least five new verified matches are needed for automatic refitting; a manual run or correction can bypass cadence, not quality/evaluation gates. Source tracking is separate from training admission: corrections and withdrawn/deleted tracked matches invalidate dependent runs even when validation fails or fitting is disabled. Inventory writes and processed matches invoke this check even if later ingestion work fails. A failed source check is reported as requiring an explicit enqueue retry; it is not a successful invalidation receipt. Outcome observations and report/decision revisions remain append-only.

One family lease allows one fitting job at a time. Heartbeats are every 30 seconds; job leases expire after 120 seconds. A restarted consumer can reclaim an expired job with a new fencing token. Stale attempts cannot commit. Failures have at most three attempts, with bounded retry delays; repeated failure requires operator diagnosis, not unbounded retries.

Evaluation reservations expire after 30 minutes. An exact candidate retry may renew an expired reservation only under the current family job fence, before fitting starts. Renewal increments the attempt audit but preserves reservation identity, exposure and development-only status. It cannot restore a used holdout to untouched status, change the candidate configuration, or revive an invalidated reservation.

Durable queues, JSON artifacts, metrics, decisions and outcomes are in the analytics database. Private scratch lives in `bay-area-u15/storage/learning/jobs/<numeric-job-id>-<numeric-fence>/` with owner-only permissions. Before export the worker checks a 512 MiB budget and reserves four times the source JSON size plus 16 MiB headroom; it checks again after export. This is an admission guard, not an OS filesystem quota. A host-level quota is required if a hard instantaneous disk ceiling is necessary.

After a committed trained/skipped job, cleanup removes only that exact completed attempt. Failed/in-progress attempts are preserved. Unknown paths and symlinks are not followed. If interrupted after commit but before cleanup, an operator can invoke `cleanupCompletedScratch` for the exact known job and fence after inspecting its completed database row; never recursively remove the storage root. Budget exhaustion stops further exports until reviewed scratch is cleared. Do not delete persisted database evidence to free scratch space.

Health logs contain worker/job IDs, hashes and status, not source text, names or secrets. A missing heartbeat is not evidence of training activity. GET report routes never fit models or scan full source history.

## Ordered production rollout — approval required

1. Verify a recoverable analytics backup and record its restore receipt. Capture current application revisions and prior report/model selections.
2. Inspect the analytics-only migration manifest/dry-run. This release adds, in order, `20260921010000_t20_learning_ledger.sql`, `20260921011000_grizzlies_report_revisions.sql`, and `20260921012000_t20_learning_control.sql`. Review policies, grants and the report backfill on a restored database first. Apply only approved migrations to analytics, never to the frontend auth project.
3. Deploy compatible API/worker code with learning disabled. Verify read-only doctor output and existing authorized report success/unauthorized denial. Verify no full-history query was added to page loads.
4. Confirm the existing host supports Python 3.12, the lockfile, private writable scratch and a persistent supervised consumer. If not, stop activation and obtain approval for the exact hosting change and cost; do not create a paid Render service implicitly.
5. Explicitly enable the persistent consumer. Observe a heartbeat within 120 seconds, then enqueue one manually revalidated shadow job. Record job ID, deployed revision, artifact hash, evaluation receipt and success/failure. An installed command or a one-shot success does not prove continuity.
6. Re-enqueue identical source and verify zero duplicate fits. Stop/restart a local/staging attempt to verify cancellation/lease recovery. After a new verified ingestion, observe exactly one enqueue and its outcome. Without a new live match, describe the result as a smoke-tested consumer plus historical replay, not prospective learning.
7. Review each target independently against the unchanged policy and untouched holdout receipts. Keep every failing target in shadow; do not loosen thresholds to get a release through.
8. Separately review and publish a specific immutable report revision and the frontend. Invalidated forecasts must disappear without changing old decision records. Preserve access control and named rule-based guidance.
9. Perform authorized Git integration/push and OneDrive backup/restore-document updates, verifying each receipt separately. Do not describe all of these as “published” because only one succeeded.

## Interpretation limits

Rankings are observational estimates, not proof that a different player would have won a match. Eligibility checks exclude unavailable, already-used or quota-exhausted players; uncertain availability remains conditional. Missing bowling style, pitch map, field-placement and same-player identity evidence must remain unknown. General post-match scouting lacks a precise future match state and remains rule-based. Coaching feedback is a review candidate, not an automatically accepted outcome label.

If a source is corrected, retain the old prediction and append the new outcome revision. Do not train on future or same-day history, retroactively score retrospective recommendations as prospective predictions, or reuse an exposed holdout as fresh promotion evidence.

An observed forecast must match the actual pre-decision state, not merely its match/event/player: score, wickets, target, legal balls, crease identities and experience, candidate workload, previous bowler and dot-ball sequence are compared in a versioned canonical snapshot. Missing or mismatched state—including older decisions without this snapshot—remains unobserved. Full-over inference accepts only an integer six-legal-ball boundary in a nonterminal innings; it does not extrapolate a full-over model from the middle of an over.
