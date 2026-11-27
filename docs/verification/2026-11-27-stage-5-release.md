# Stage 5 release gate

Verified November 27, 2026, America/Los_Angeles. **Gate not passed. No merge, push, publish, production migration, function deployment, credential change or DNS change was performed.**

The owner approved Stage 5, but the plan requires release-critical service checks before main is pushed. This report separates working connections from incomplete or unsafe production dependencies. Existing application behavior is not proof that the consolidation candidate is deployed.

## Preserved source and recovery evidence

- Candidate: `codex/consolidate-recovery-20261126`, inspected source commit `53e2361c77eea64cff32a3fd04296c1c75ca17d4`.
- Original main and remote main: `2d265a3553932288bd634002218d38f0e9d92041`, rechecked after discovery.
- Original main index SHA-256 remains `535c97a5ffd4eba9f47dc171a0f7bc5fce7a8e4f79fe62af7919e41d9a4b370f`; preserved untracked work has not been removed or integrated.
- All 82 Stage 4 closing-manifest artifacts verified. A fresh all-refs source bundle passed Git bundle verification. Fresh recovery safety checks: 16 passed.
- Private Stage 5 receipt directory: `/Users/artharun/Downloads/GAME-CHANGRS/backups/20261127/stage5-release-RZPdcA`. Its source bundle predates this documentation-only checkpoint; it is not a deployed-release archive.
- Full 440-test suite, isolated build, TypeScript and restore checks are the Stage 4 results. They have **not** been represented as a fresh Stage 5 full-suite run. Existing lint debt remains 54 errors and 47 warnings.

A later check accidentally included the database-backed contact-policy regression without the disposable database environment. It failed closed with `LEARNING_TEST_DATABASE_URL required; never falls back to DATABASE_URL`, before connecting or issuing SQL. The database-backed test was not rerun against production or counted as passing; the correct 16 pure safety tests passed on the final rerun. Full database-backed validation still belongs to the gated release suite.

All original worktrees, local captures, failed attempts and backups remain preserved. Stage 6 encryption, independent key recovery and personal OneDrive remote verification remain outstanding.

## Current connection checks

| Service | Observed result | Limit |
| --- | --- | --- |
| GitHub | Signed-in repository Settings access; default `main`; installed Render and Lovable integrations; remote SHA matches original main | No classic protection rules or rulesets listed. No new protection or webhook was created; no write/push performed |
| Render | Correct repo, `main`, `bay-area-u15`, build/start commands; live commit `2d265a3`, deployment `dep-db1dqb6q1p3s73f7kn20`; auto-deploy On Commit; six expected environment names | Values not changed or exported. Health-check path remains blank. A main push could deploy immediately |
| Lovable | Correct project connected to `Arth1213/gamechangrs`, branch `main`, two-way sync; publish panel says website up to date; existing domain present | No exact deployed frontend SHA exposed by the checked panel. History items and hidden DOM build messages were not treated as deployment proof |
| Production portal | Existing signed-in session loads Grizzlies portal, three playoff plan links, 12 completed West fixtures and the Dallas plan with expected cards/print control | This verifies current published behavior, not a new release, fresh OAuth flow, print output or external provider calls |
| Google OAuth | Production client origin and callback match `game-changrs.com` and live `snlut…`; one enabled and one disabled client-secret entry; client recently used | Consent remains External/Testing, no test users listed; publishing disabled pending Branding configuration. No new sign-in round trip or secret recovery test; this does not establish a current login failure |
| Resend | Live Lovable secret name present | Provider dashboard redirects to sign-in; owner access, sender-domain status and key validity remain unverified. No email sent |
| OpenAI | Saved account login succeeded; Personal organization/Default project accessible; `game-changrs-api` and `game-changrs` key metadata show Active; Render secret name present | These key identities were not matched to the deployed secret. Live Lovable custom-secret list does not include `OPENAI_API_KEY`; deployed function source parity is unresolved. No paid request made |
| Firecrawl | Live Lovable secret name present; prior Lovable connection observed in Stage 3 | Provider dashboard redirects to sign-in. Account/credits/key validity not verified; no scrape made |

The live Lovable custom-secret names observed are `FIRECRAWL_API_KEY`, `RESEND_API_KEY` and `LOVABLE_API_KEY`. Presence is configuration evidence, not successful external operation or a recoverable secret backup.

## Release-blocking findings

### Role visibility

Lovable's current security check reports an overly broad authenticated read policy on role records. The captured live schema corroborates the policy overlap. No permission was changed and no broad automated “Fix all” action was taken. Exact policy evidence is kept in the private receipt.

A targeted correction needs a regression proving own-role reads still work, another user's role records are denied, and required server-side role checks remain functional. Review and test the exact migration before applying it to the live main-app backend. Do not alter unrelated public coaching/marketplace visibility in response to generic warnings.

### Live function parity

The live backend has nine listed active functions. Read-only CORS preflight probes returned HTTP 404 with `Requested function was not found` for:

- `request-series-onboarding`
- `analytics-player-report-chat`
- `send-report-pdf`

`analyze-cricket` answered preflight HTTP 200; this proves only that its route exists, not a working AI call. The three absent functions are already in original main as well as the candidate, so this is an existing deployment gap, not a newly introduced candidate diff. Onboarding and report-PDF UI components invoke two of these functions directly; alternative API paths must be reviewed before describing every affected flow as broken.

The separately accessible CLI target `tpieg…` has 12 functions but is **not** the live website's backend. Do not deploy there as a substitute. Before correcting live parity, reconcile the exact function dependencies, secret names and required tables against `snlut…`; `contact_submissions` was not present in its observed public-table inventory. The Stage 4 local reconciliation is not a production migration receipt.

### External provider ownership and recovery

Existing Resend and Firecrawl account access is needed to finish account/configuration verification. Their Google sign-in flows reached confirmation screens; no account creation or final consent was submitted. OpenAI's saved account login succeeded during the follow-up: the two GameChangrs-named active keys show last-used dates May 4 and April 28, 2026 respectively, not evidence of a fresh working application request. This supersedes the earlier sign-in-required status in the initial private receipt. Sign-in is preferable to copying secrets into chat. Do not create replacement accounts, rotate keys, enable Lovable's separate built-in Emails feature or change existing project bindings as a shortcut. Any real mail, billable AI or billable scrape smoke test requires an explicit bounded test decision.

## Next execution gate

1. Obtain existing provider account access and settle the live AI/function configuration differences.
2. Test and review the minimal role-policy and live deployment corrections, including exact production targets and rollback captures. Do not blindly push all migration files.
3. Only after these gates pass, rerun the planned release suites, obtain fresh release review, recheck remote main/local collisions and integrate without force.
4. Verify GitHub, Render and Lovable independently after publication. Refresh recovery receipts and proceed separately to Stage 6.

Stage 5 is **incomplete**, with source and production preserved. No claim is made that all service connections are verified or everything is synchronized and published.
