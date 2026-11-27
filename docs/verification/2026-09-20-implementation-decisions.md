# Implementation decisions and costs

These are the complete rulings from the two inline-execution ledgers, in execution order. All four Important findings from the independent final review were fixed; no minors were deferred. This record survives removal of the temporary plan workspaces.

| # | Decision and reason | Cost or risk |
| --- | --- | --- |
| 1 | Use scoped semantic CSS tokens rather than raw component color overrides, preserving the approved neutral palette. | CSS isolation mistakes could affect other surfaces; rendered browser checks cover the report. |
| 2 | Assert rendered behavior rather than source-string styling. | Style regressions require the separate browser gate; source assertions alone will not catch them. |
| 3 | Reuse existing same-lock dependency installations through symlinks; do not reinstall or mutate dependencies. | A dependency mutation through those links would affect the shared install; none was made. |
| 4 | Use existing Playwright for the local harness because the referenced browser skill is unavailable and the frontend-testing skill permits this fallback. | This verifies a local harness, not the live authenticated production session. |
| 5 | Use a writable temporary npm cache rather than change global cache ownership. | The temporary cache can be discarded and need rebuilding; global permissions remain unchanged. |
| 6 | Gate numeric presentation on complete model/cutoff/target/scope metadata, initially including calibration. | Conservative hiding of valid estimates; ruling 12 refines calibration to probability targets only. |
| 7 | Disable Vite dependency discovery in SSR tests to avoid unrelated HTML scans/shutdown errors. | SSR does not verify browser optimization; the separate browser harness does. |
| 8 | Derive opponents from all tactical sections and filter every section consistently. | Generic valid cards repeat per interactive opponent selection, but appear once in export. |
| 9 | Add nested Zod rendering allowlists and an offline CSP to prevent credential/resource leakage. | New display fields need explicit schema additions instead of appearing automatically. |
| 10 | Test the installed Radix single ToggleGroup as radio/aria-checked rather than button/aria-pressed. | Accessibility depends on the installed primitive's semantics; dependency upgrades need renewed tests. |
| 11 | Interpret evaluated scope as phases and validate the target separately, matching evaluator/serving/UI contracts. | Missing or mismatched metadata hides numeric predictions rather than guessing compatibility. |
| 12 | Require probability calibration for classification, not regression; require validated target/phase/version for both. | Incorrect target classification could expose unsupported probabilities; target-specific tests guard this. |
| 13 | Without explicit allocation evidence, require an observed 120-ball first innings. | Otherwise valid early-all-out T20 games can be excluded. |
| 14 | Freeze entry at the earliest explicit appearance at either crease end, never backfill from eventual participation. | Missing historical non-striker context reduces usable entry evidence. |
| 15 | Reject conflicting wicket/identity fields even where legacy scouting repairs commentary. | Current 2026 data is unusable for learned outcomes until separately reviewed source repairs. |
| 16 | Build checksum-verified PostgreSQL 18.3 in this plan's temporary workspace because only client binaries were installed. | Own temporary server must be stopped and scratch removed; no production database substitute is allowed. |
| 17 | Include referenced identity metadata in source fingerprints and retain first-observed availability timestamps. | Conservative invalidations and additional shadow fits, never automatic promotion. |
| 18 | Track persistent-consumer heartbeat separately from fitting-job leases. | Incorrect status could misrepresent continuity; idle and one-shot cases have database tests. |
| 19 | Use a 512 MiB scratch admission budget and exact completed-attempt cleanup, not a claimed filesystem quota. | A hard instantaneous ceiling requires separately approved deployment-level quota controls. |
| 20 | Leave production activation/health/publication/backup to separate rollout approvals. | Local completion does not make the feature live. |
| 21 | Leave excluded 2026 source repairs to a separate parser/source investigation. | Reduced training coverage and delayed promotion rather than unreliable labels. |
| 22 | Do not claim prospective or causal coaching benefit from historical observational replay. | No demonstrated win-probability gain or proof that an unused player choice would have worked. |

Strict outcome-state matching also deliberately leaves legacy decisions without an observable-state snapshot unobserved. Identical reservation renewal preserves prior exposure; it never turns a changed candidate or reused holdout into fresh promotion evidence. These enforce the approved evidence boundary rather than relaxing it.
