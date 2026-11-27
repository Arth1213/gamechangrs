# GameChangrs recovery

Status: **Stage 4 isolated core restore complete on November 27, 2026, from November 26 captures. Signed-in Storage follow-up matched the captured application bucket/file sets and content. Not a released, external-provider or off-device certified restore point.**

Canonical source: [Arth1213/gamechangrs](https://github.com/Arth1213/gamechangrs). This work is on `codex/consolidate-recovery-20261126`; production `main` has not been changed, pushed or deployed by this stage.

**Stage 5 continuation, November 27:** [Current release gate](docs/verification/2026-11-27-stage-5-release.md). Fresh validation: 455 tests plus TypeScript/build passed. Minimal reviewed role/contact-schema repairs were applied to the live main-app database; source integration and publication are still gated on Render email/PDF runtime configuration and scoped onboarding deployment. All original work and backups remain preserved. This is not a completed release or OneDrive archive receipt.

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

The approved eventual cloud destination is **personal** OneDrive, `Game-Changrs-Backup/<dated release>/`. Its local folder exists at `/Users/artharun/Library/CloudStorage/OneDrive-Personal/Game-Changrs-Backup`. No November 26 final archive or remote upload was verified in this stage. Do not use the connected business SharePoint/OneDrive account.

## Historical documents

`docs/RESTORE_PACK_CURRENT`, `docs/LATEST_RESTORE_GUIDE*`, and older dated restore bundles are retained historical records. Despite their names, they are **not** the current recovery authority. Start here; never copy their production environment defaults into a restore drill.
