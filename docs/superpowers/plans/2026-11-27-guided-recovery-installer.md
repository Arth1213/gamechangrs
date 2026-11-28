# Guided recovery installer implementation plan

**Goal:** Package a repeatable Mac recovery launcher and service pre-setup checklist for the November 27, 2026 backup set. Recover verified files and a clean source checkout, install locked application dependencies on request, and provide explicit guided database/service gates without modifying production.

**Architecture:** Python standard-library recovery engine, unchanged Bash wizard helper library plus project-specific stages, a Mac `.command` launcher, a pinned public snapshot catalog and a deterministic ZIP packager. Credentials and plaintext backups never enter the distribution. The launcher records actual evidence, not self-declared restore success.

**Tech stack:** Python 3.12+, age, Git, Node/npm; existing repository recovery checks and isolated-restore runbook.

**Spec:** `docs/superpowers/specs/2026-11-26-single-source-recovery-design.md`, extended by the owner's November 27 approval to build the guided installer with pre-setup checklist. Reuse the existing isolated worktree and execute natively.

## Global constraints

- Preserve all local work and every existing backup. Never clean, reset, merge, push, deploy, change DNS, rotate credentials or overwrite a restore destination.
- Base, ignored-work supplement and latest Lovable refresh must all verify against pinned outer and inner checksums. Prefer the refresh database; do not replay obsolete repair SQL.
- Only a newly created private local destination is writable. Reject symlink paths, known live workspaces, cloud-sync directories, malformed archives, missing files and insufficient disk space.
- Recovering source/files is not a running application. Database/Auth/Storage/Edge restoration and external-provider operation require explicit recorded verification. A general-purpose guided installer must not invent new-machine container/cluster identities or execute the archived Mac-specific drill scripts.
- No production secrets are requested by chat or included in logs/distribution. Service checklist confirmations mean owner access confirmed, not operational verification.
- No app build using tracked production `.env`. No app runtime, ingestion, mail or paid API calls automatically.
- Commit only task-owned files locally after testing. No remote publication authorized in this turn.

## Review focus

Inspect archive traversal/link/case-collision attacks, unauthenticated age plaintext after a failed decrypt, unsafe retries, destination aliases, secret inheritance, malicious environment files/hooks, source selection, partial install state, disk exhaustion and misleading PASS statuses. Test fixtures do not establish a full fresh-machine restore or current cloud credentials. Review the manual database handoff for any silent production-target assumption.

### Task 1: Verified recovery engine

**Files:** `recovery/installer/restore.py`, `recovery/installer/snapshot.json`, `recovery/installer/tests/test_restore.py`.

**Interfaces:** CLI `check`, `recover`, `status`; private destination owns a versioned state file; verified extracted directories are `archives/base`, `archives/supplement`, `archives/lovable`. No caller-supplied catalog in the public CLI.

1. Write tests for hash failures, malicious tar entries, manifest mismatches, private fresh targets, insufficient disk space and interrupted retries. Run `python3 -m unittest discover -s recovery/installer/tests -v`. Expected: missing implementation fails.
2. Implement pinned checksum verification, private state, authenticated decryption, safe extraction and full manifest verification. Add fresh Git bundle checkout with exact commit and disabled hooks/global Git configuration. Expected: tests pass, no input mutation.
3. Run read-only checksum checks against the actual three archives. Full duplicate extraction is conditional on adequate disk space. Expected: three hashes match or explicit failure, never assumed cloud verification.

### Task 2: Application preparation and honest status

**Files:** engine and tests; `recovery/installer/LOCAL-RESTORE.md`.

**Interfaces:** `install --allow-downloads` consumes the verified fresh checkout. No service credentials. Logs private, subprocess environment allowlisted. `status` produces a readable report with separate file/source/dependency/application/service statuses.

1. Test production secret/env inheritance rejection, incomplete install state and explicit network consent. Expected: RED.
2. Implement opt-in dependency installation, environment quarantine, local-only placeholder config, existing migration audit/typecheck and a database handoff generated from exact recovered paths. Do not automatically execute copied historical drill scripts. Expected: GREEN.
3. Document exactly which database/storage/Auth/Edge steps still require the existing guarded operator procedure. No claim of complete unattended install.

### Task 3: Pre-setup wizard and Mac distribution

**Files:** `recovery/installer/Start-Restore.command`, `pre-setup.sh`, `README.md`, `PRE-SETUP.md`, `package.py`, packager tests; link from `docs/recovery/INSTALL.md`.

**Interfaces:** wizard captures only yes/no access confirmations in a fresh private workspace, not provider secret values. Launcher supports new restore or resume by exact path. Archive inputs may be placed together in Downloads. Package includes only reviewed files on an explicit allowlist, never a recursive checkout copy.

1. Test deterministic ZIP allowlist and checksums, run RED.
2. Implement launcher, wizard, clear Mac/Downloads steps and official service setup links. Write handoff paths with shell-safe quoting. Run GREEN and `bash -n`.
3. Package to a new dated local delivery directory. Reopen and verify every packaged file/checksum and executable mode. Existing recovery archives remain unchanged.

### Task 4: Verification and independent review

**Interfaces:** existing recovery test suite plus new Python tests, actual archive read-only checks, distribution integrity report.

1. Run all new tests and existing recovery tests. Expected: passing; separately report any baseline failures.
2. Request one fresh-context whole-change review required by the execution skill; fix important findings with RED/GREEN regression tests.
3. Record actual capabilities and limitations; retain scratch/evidence because the owner requested preservation. Commit only installer-owned files locally. Deliver the ZIP, launcher and checklist. Main, production and OneDrive backups remain untouched.
