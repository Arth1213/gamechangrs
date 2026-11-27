# GameChangrs recovery

Status: **The consolidated application is merged to main and published on November 27, 2026. Stage 4's isolated core restore passed. The final encrypted off-device recovery package is not yet complete.**

Canonical source: [Arth1213/gamechangrs](https://github.com/Arth1213/gamechangrs), branch `main`. The consolidation worktree, original local files, earlier branches and rollback reference remain preserved. Use the exact completed release receipt, not an older worktree, when selecting source for recovery.

**Stage 5, November 27:** [Release evidence and limits](docs/verification/2026-11-27-stage-5-release.md). Fresh validation: 463 tests plus TypeScript/build passed. The reviewed role/contact-schema repair and scoped onboarding function are on the live main-app backend. The frontend is published; signed-in analytics, player/match reports and all three playoff plans load. Native print preview retains the report design. The API parser security update is on main at `0d5b842fa3a4950b0864eb1884c28eed1f67f7db`; consult the release record for its Render deployment receipt. Real email/paid AI/scrape operations and fresh Google OAuth are not certified. Stage 6 remains outstanding.

1. Read [installation and recovery gates](docs/recovery/INSTALL.md).
2. Check [service connections and missing access](docs/recovery/SERVICES.md).
3. Give a new Codex session the [recovery prompt](docs/recovery/CODEX_RECOVERY_PROMPT.md).
4. See [current restore evidence](docs/verification/2026-11-26-stage-4-restore.md), [service audit](docs/verification/2026-11-26-stage-3-recovery.md) and [preserved source dispositions](docs/recovery/source-disposition-20261126.md).

## Live service mapping and remaining recovery gap

The signed-in audit confirmed the live main-app backend `snlutvotzeijzqdwlank` is managed through Lovable's Game Changer Hub. Render uses that same project for Auth and `azgebbtasywunltdhdby` for analytics data. Google OAuth's production client and callback match the live backend. The separate CLI target `tpiegapsjeetvwsybjiu` is not the live frontend target, and its intended future role is unresolved. **Do not substitute one project for another.** Stage 4 captured the actual live databases and uploaded video and exercised a separate local restore. Google sign-in, external AI/email/Firecrawl operations, secret recovery and off-device recovery are not certified by that drill.

## Where is the recovery archive?

There is **no new complete encrypted recovery archive yet**. `recovery/manifest.example.json` is deliberately incomplete, not an archive receipt.

Preserved original local work is under `/Users/artharun/Downloads/GAME-CHANGRS/backups/20261126/local-preservation-170149-PST`. It predates the consolidation commits and is not a substitute for fresh cloud data/object backups. Keep it private and intact.

Fresh live captures, source bundles, isolated runtime and test receipts are under `/Users/artharun/Downloads/GAME-CHANGRS/backups/20261126/live-restore-191834-PST`. This is an **unencrypted owner-only local directory**, not the final ZIP. Never upload it unencrypted. Its `reinstall` checkout is independent of the original worktrees. The historical application reinstall used `8dd04c6c93495d4d5377e510c4fddc27085e1859`; the corrected restore guard and full 440-test rerun used `8fa57a496728d28a6fe939028496b900e9716ba1`. Later documentation commits must be captured in the final release manifest.

The Stage 4 closing checkpoint is `stage4-manifest-final-20261127.private.json` with `source-stage4-final-20261127.bundle` in that private directory. It identifies the exact candidate documentation commit and separate tested code commit. All drill containers and previews were stopped; files and volumes remain preserved. The later Storage comparison does not make the original multi-service capture atomic or prove internal object-version UUID equality.

Stage 5 release checks, additional original-file preservation and final source checkpoint are under `/Users/artharun/Downloads/GAME-CHANGRS/backups/20261127/stage5-release-RZPdcA`. The `remediation-x9sRUR/main-integration-MzSCIF` directory preserves all 42 original untracked file contents, verified against main, plus pre-merge Git history. The closing release receipt identifies the exact final source bundle. These are **private local safety copies**, not an encrypted cloud archive. Stage 6 must capture the post-release live schema, including the new contact table and role-policy/RPC changes, and verify an independent decryption key and remote personal OneDrive upload.

The approved eventual cloud destination is **personal** OneDrive, `Game-Changrs-Backup/<dated release>/`. Its local folder exists at `/Users/artharun/Library/CloudStorage/OneDrive-Personal/Game-Changrs-Backup`. No new final encrypted archive or remote upload was verified through Stage 5. Do not use the connected business SharePoint/OneDrive account.

## Historical documents

`docs/RESTORE_PACK_CURRENT`, `docs/LATEST_RESTORE_GUIDE*`, and older dated restore bundles are retained historical records. Despite their names, they are **not** the current recovery authority. Start here; never copy their production environment defaults into a restore drill.
