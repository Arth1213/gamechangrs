#!/bin/bash
set -euo pipefail
umask 077
INSTALLER_DIR="$(cd -- "$(dirname -- "$0")" && pwd -P)"
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"
trap 'printf "\nStopped. Existing backups and local work were preserved.\n"' INT TERM
if [[ ! -t 0 ]]; then printf 'Open this file in Mac Terminal.\n'; exit 1; fi
if ! command -v python3 >/dev/null 2>&1; then
  printf 'Python is missing. Open PRE-SETUP.md in this folder, install Python, and reopen this launcher.\n'
  read -r -p 'Press Enter to close. ' _; exit 1
fi
if ! python3 -I -c 'import sys; raise SystemExit(sys.version_info < (3,12))'; then
  printf 'Python 3.12 or newer is required for this launcher. See PRE-SETUP.md.\n'; exit 1
fi

printf '\nGameChangrs Guided Recovery | November 27, 2026 snapshot\n'
printf 'Local preparation only. No production changes. Database restore is a separate guarded step.\n'
printf 'The bundle does not include your private backup archives or encryption key.\n'
while true; do
  printf '\n1. Service pre-setup checklist\n2. Check the three downloaded archives\n3. Recover files and clean source (new folder or resume)\n4. Install application dependencies (downloads packages)\n5. Show recorded recovery status\n6. Open local database/application restore instructions\n0. Exit\n'
  read -r -p 'Choose 0-6: ' CHOICE || exit 0
  case "$CHOICE" in
    1) /bin/bash "$INSTALLER_DIR/pre-setup.sh" || printf 'Checklist stopped; you can reopen it later.\n' ;;
    2)
      read -r -p "Folder containing all three archives [${HOME}/Downloads]: " INPUT_DIR
      INPUT_DIR="${INPUT_DIR:-${HOME}/Downloads}"
      python3 -I "$INSTALLER_DIR/restore.py" check --inputs "$INPUT_DIR" || printf 'Archive check did not pass. Do not restore.\n'
      ;;
    3)
      read -r -p "Archive folder [${HOME}/Downloads]: " INPUT_DIR
      INPUT_DIR="${INPUT_DIR:-${HOME}/Downloads}"
      read -r -p "New recovery folder [${HOME}/Downloads/GameChangrs-Restore-20261127]: " RESTORE_DIR
      RESTORE_DIR="${RESTORE_DIR:-${HOME}/Downloads/GameChangrs-Restore-20261127}"
      read -r -p 'Full path of private recovery key file (not the key itself): ' KEY_PATH
      RESUME_ARGS=()
      if [[ -e "$RESTORE_DIR" ]]; then
        read -r -p 'Resume this installer-owned folder? Type RESUME: ' REPLY
        if [[ "$REPLY" != 'RESUME' ]]; then printf 'No changes made.\n'; continue; fi
        RESUME_ARGS=(--resume)
      else
        read -r -p 'Create this new private folder and decrypt your backups? Type RECOVER: ' REPLY
        if [[ "$REPLY" != 'RECOVER' ]]; then printf 'No changes made.\n'; continue; fi
      fi
      if [[ ${#RESUME_ARGS[@]} -eq 0 ]]; then
        python3 -I "$INSTALLER_DIR/restore.py" recover --inputs "$INPUT_DIR" --destination "$RESTORE_DIR" --key-file "$KEY_PATH" || printf 'Recovery stopped. Read STOP above; nothing existing was deleted.\n'
      else
        python3 -I "$INSTALLER_DIR/restore.py" recover --inputs "$INPUT_DIR" --destination "$RESTORE_DIR" --key-file "$KEY_PATH" --resume || printf 'Recovery stopped. Read STOP above; nothing existing was deleted.\n'
      fi
      ;;
    4)
      read -r -p 'Full path of your recovered folder: ' RESTORE_DIR
      printf 'Requires recorded Node/npm/Python versions. No global tool versions will be changed.\n'
      read -r -p 'Optional absolute Python 3.12.14 path [Enter uses python3.12]: ' PYTHON_PATH
      read -r -p 'Allow public package downloads into this fresh checkout? Type INSTALL: ' REPLY
      if [[ "$REPLY" == 'INSTALL' ]]; then
        if [[ -n "$PYTHON_PATH" ]]; then
          python3 -I "$INSTALLER_DIR/restore.py" install --destination "$RESTORE_DIR" --allow-downloads --python "$PYTHON_PATH" || printf 'Preparation stopped. Preserve the log and follow its STOP message.\n'
        else
          python3 -I "$INSTALLER_DIR/restore.py" install --destination "$RESTORE_DIR" --allow-downloads || printf 'Preparation stopped. Preserve the log and follow its STOP message.\n'
        fi
      fi
      ;;
    5)
      read -r -p 'Full path of your recovered folder: ' RESTORE_DIR
      python3 -I "$INSTALLER_DIR/restore.py" status --destination "$RESTORE_DIR" || true
      ;;
    6) open "$INSTALLER_DIR/LOCAL-RESTORE.md" ;;
    0) exit 0 ;;
    *) printf 'Choose a number from 0 to 6.\n' ;;
  esac
done
