# GameChangrs recovery

Status: **Stage 3 candidate, November 26, 2026 (Los Angeles). Not a certified restore point.**

Canonical source: [Arth1213/gamechangrs](https://github.com/Arth1213/gamechangrs). This work is on `codex/consolidate-recovery-20261126`; production `main` has not been changed, pushed or deployed by this stage.

1. Read [installation and recovery gates](docs/recovery/INSTALL.md).
2. Check [service connections and missing access](docs/recovery/SERVICES.md).
3. Give a new Codex session the [recovery prompt](docs/recovery/CODEX_RECOVERY_PROMPT.md).
4. See [verification evidence](docs/verification/2026-11-26-stage-3-recovery.md) and [preserved source dispositions](docs/recovery/source-disposition-20261126.md).

## Live service mapping and remaining recovery gap

The signed-in audit confirmed the live main-app backend `snlutvotzeijzqdwlank` is managed through Lovable's Game Changer Hub. Render uses that same project for Auth and `azgebbtasywunltdhdby` for analytics data. Google OAuth's production client and callback match the live backend. The separate CLI target `tpiegapsjeetvwsybjiu` is not the live frontend target, and its intended future role is unresolved. **Do not substitute one project for another.** Core hosting access and listed backups are now verified, but portable Auth/data/Storage capture and isolated restoration are not.

## Where is the recovery archive?

There is **no new complete encrypted recovery archive yet**. `recovery/manifest.example.json` is deliberately incomplete, not an archive receipt.

Preserved original local work is under `/Users/artharun/Downloads/GAME-CHANGRS/backups/20261126/local-preservation-170149-PST`. It predates the consolidation commits and is not a substitute for fresh cloud data/object backups. Keep it private and intact.

The approved eventual cloud destination is **personal** OneDrive, `Game-Changrs-Backup/<dated release>/`. Its local folder exists at `/Users/artharun/Library/CloudStorage/OneDrive-Personal/Game-Changrs-Backup`. No November 26 final archive or remote upload was verified in this stage. Do not use the connected business SharePoint/OneDrive account.

## Historical documents

`docs/RESTORE_PACK_CURRENT`, `docs/LATEST_RESTORE_GUIDE*`, and older dated restore bundles are retained historical records. Despite their names, they are **not** the current recovery authority. Start here; never copy their production environment defaults into a restore drill.
