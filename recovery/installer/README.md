# GameChangrs guided recovery

**Snapshot: November 27, 2026.** This bundle is a guided installer, not a completely unattended restore.

It checks and decrypts the three matching backups, recovers a clean fixed-revision source checkout, optionally installs application dependencies, and generates exact next-step paths. **Database/Auth/Storage/Edge restoration is still an operator-guided step.** Nothing pushes to GitHub, publishes, changes DNS, sends mail or writes to production.

## Start here on a Mac

1. Download `GameChangrs-Guided-Installer-20261127.zip` into **Downloads** and double-click it to unzip.
2. Open the new `GameChangrs-Guided-Installer-20261127` folder. Read `PRE-SETUP.md`.
3. Download these three files from your personal OneDrive into **Downloads**. Do not unzip them or change their names:
   - `GameChangrs-Recovery-20261127-1250-PST-INTERIM.tar.age`
   - `GameChangrs-Recovery-20261127-1250-PST-IGNORED-WORK-SUPPLEMENT.tar.age`
   - `GameChangrs-Lovable-Refresh-20261127-1916-PST.tar.age`
4. Have **at least 40 GiB free** before recovery. Allow 60 GiB or more for a later full local stack. The base archive alone is about 8 GB encrypted and 9.3 GB unpacked. Authenticated decrypted transport files and failed attempts are deliberately retained privately.
5. Double-click `Start-Restore.command`. If macOS blocks it, review the file first, then open Mac **Terminal** and paste:

```sh
/bin/bash "$HOME/Downloads/GameChangrs-Guided-Installer-20261127/Start-Restore.command"
```

6. Choose **1** for the service checklist. It opens account pages and records your answers, not passwords. You can mark a service pending; cloud accounts are not required for offline file recovery. Local prerequisites and the independent key are required.
7. Choose **2** to check the downloaded archive checksums. All three must pass.
8. Save the recovery key privately as described below. Choose **3** to recover into a **new** folder. The default is `Downloads/GameChangrs-Restore-20261127`, outside your existing GAME-CHANGRS project. Type `RECOVER` when asked.
9. Choose **4** if you want to download/install dependencies. The tested Node/npm/Python versions must match. This builds a local-placeholder frontend; it is **not** a working or production-deployable app.
10. Open the generated `RESTORE-NEXT-STEPS-*.md` inside the new recovery folder. It lists your exact database, Storage and source files. Follow `LOCAL-RESTORE.md` with your restore operator to finish the application restore and verification.

## Get the key without exposing it

- In your password manager, open **GameChangrs recovery 2026-11-27**. Confirm it also opens on another device.
- Never paste the contents into chat, email, GitHub or OneDrive. The installer asks only for a **file path**.
- Open Terminal and run these commands. They create a new private temporary directory, then print its path and open a new file in TextEdit:

```sh
umask 077
RECOVERY_KEY_DIR=$(mktemp -d /private/tmp/gamechangrs-restore-key.XXXXXX)
touch "$RECOVERY_KEY_DIR/recovery-key.txt"
chmod 600 "$RECOVERY_KEY_DIR/recovery-key.txt"
printf '%s\n' "$RECOVERY_KEY_DIR/recovery-key.txt"
open -a TextEdit "$RECOVERY_KEY_DIR/recovery-key.txt"
```

- In TextEdit choose **Format → Make Plain Text** if offered. Paste the saved key contents exactly and save. Keep the `.txt` name.
- Copy the **path printed by Terminal** into the installer when it asks for the key-file path. Do not copy the key itself.
- When recovery and your independent key check are complete, decide whether to delete only that temporary key file. This installer never removes it automatically. Temporary files may disappear after a restart, so your password manager remains the durable copy.

## OneDrive location

[Open personal OneDrive](https://onedrive.live.com/), then:

```text
Game-Changrs-Backup
  20261127
    recovery-1250-PST-INTERIM-DbYH3A
      GameChangrs-Recovery-20261127-1250-PST-INTERIM.tar.age
      GameChangrs-Recovery-20261127-1250-PST-IGNORED-WORK-SUPPLEMENT.tar.age
      Lovable-refresh-20261127-1916-PST
        GameChangrs-Lovable-Refresh-20261127-1916-PST.tar.age
```

The installer ZIP is a separate local deliverable unless an upload receipt explicitly says otherwise. This guide does not claim it has been uploaded to OneDrive.

## What appears in your new recovery folder

| Folder/file | Purpose |
| --- | --- |
| `archives/base/` | Original full recovery payload, including analytics, files and history |
| `archives/supplement/` | Preserved ignored/local work, not automatically overlaid |
| `archives/lovable/gamechangrs_261128.backup` | **Preferred refreshed main/Auth database**; filename is UTC November 28, capture was November 27 PST |
| `application/` | Standalone source checkout at the pinned revision |
| `attempts/` | Private decrypted transport files and failed attempts, retained |
| `quarantined-environments/` | Recovered production environment files moved out of the fresh checkout before installing dependencies |
| `dependency-run-*/` | Private package caches, Python environment, logs and local-only build |
| `RESTORE-NEXT-STEPS-*.md` | Exact paths and remaining protected restore steps |
| `restore-state.private.json` | Recorded progress, not proof of a working app |

Everything decrypted is sensitive. Keep the recovery folder local and private. Do not upload it unencrypted, serve it with a web server or commit it. Never use the old archived scripts unchanged: they contain paths and identifiers specific to the original Mac.

The public recovery command accepts only a direct child of your real local Downloads folder, on the same filesystem as your Mac account. Desktop/Documents, symlinked folders, nested project folders and mounted destinations are refused. Confirm that **you have not configured Downloads to sync or back up unencrypted elsewhere**. This check cannot detect every third-party sync tool or protect against a compromised Mac/process running as you.

## If interrupted

- For archive recovery, reopen the launcher, choose **3**, enter the same paths and type `RESUME`. Completed payloads are rechecked; an incomplete attempt is preserved and a new one is made. Additional space may be needed.
- A resume calculates space for remaining work, not another full 40 GiB. It also rechecks the actual tracked source contents, not just the recorded commit number.
- Do not resume a copied/renamed workspace. Its recorded identity will not match.
- A failed/interrupted **dependency installation** stops for log review rather than blindly modifying a partial checkout. Use a fresh recovery destination or ask the operator to inspect it. This version does not resume package installation mid-step.
- Choose **5** to see recorded progress. It never claims the application is restored just because files or dependencies are present.
- Wrong hash, wrong key, low space, changed files or a different runtime means **stop and resolve that item**. Do not bypass the check.

## Installer verification

This ZIP has an explicit file allowlist and a `BUNDLE-SHA256.json`. The checksums detect accidental changes; they are not a digital signature. Obtain the ZIP and its external SHA-256 from the trusted delivery, not from an unknown sender. The `.age` archive hashes and inner manifests are pinned in `snapshot.json`.

For a developer to run the included safety tests:

```sh
cd "$HOME/Downloads/GameChangrs-Guided-Installer-20261127"
python3 -m unittest discover -s tests -v
```

Automated tests are not a substitute for a complete restore drill with the actual data on a sufficiently sized isolated machine. See [VERIFICATION.md](VERIFICATION.md) for actual checks, remaining gates and minor follow-ups.
