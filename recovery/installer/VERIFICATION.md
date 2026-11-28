# Installer verification and remaining work

November 27, 2026, America/Los_Angeles. This record describes the guided **preparation** bundle, not a complete application restore certificate.

## Passed

- 28 installer tests, including real age encryption/decryption, wrong-key failure, hostile archive paths/links/case collisions, source revision/content verification, ignored-work preservation, private permissions, resume behavior, low space, isolated Python startup and deterministic ZIP contents.
- Existing recovery suite: 53 tests passed against a newly created local PostgreSQL test cluster with synthetic data. The cluster was stopped afterward and its files preserved. Initial runs without the required test DB and under restrictive shared-memory sandboxing failed safely; the authorized isolated rerun passed.
- All three actual encrypted backup SHA-256 values matched the pinned catalog.
- Actual ignored-work supplement and newer Lovable refresh decrypted and extracted successfully with complete inner-manifest verification.
- Existing full base plaintext payload was rehashed against its pinned manifest: 4,409 files. This is not a new full-base extraction.
- Actual fixed-revision Git bundle checkout completed and passed hardened source validation.
- Fresh frontend/backend npm installation, Python 3.12.14 virtual environment and locked Python dependencies, migration audit, TypeScript check and isolated frontend build passed. The build used local placeholder configuration, not real local credentials.
- Bash syntax checks and a live Terminal menu open/exit check passed. Tests ran with Python 3.12.14 and 3.14.6. The human service wizard was not run end-to-end because it opens account pages and requests owner confirmations.
- One independent fresh-context review identified eight Important issues. All were addressed with regressions observed failing before the fixes and passing afterward. No production access was used for this review.

## Not tested or not automated

- Full new-machine extraction of the 8 GB base archive and a complete mixed-snapshot Supabase/Auth/Storage/Edge/application restore. The development Mac had about 21 GiB free; the initial recovery gate requires 40 GiB. The gate was tested against the actual free-space condition and created no destination.
- A blank Mac's dependency bootstrap, Finder/Gatekeeper approval or notarization. The launcher is a reviewed shell script, not a signed/notarized Mac app.
- Current provider ownership/credential validity, Google OAuth, real email delivery, paid AI/scraping, server-generated PDF operation or hosted deployments.
- Any new OneDrive upload/download verification for **this installer ZIP**. The existing encrypted backup set was not modified.
- Protection against a compromised Mac or an attacker running as the same user. Use a trusted machine and verify Downloads is not configured for third-party unencrypted syncing.

## Deliberate decisions

- Reused the approved recovery design and existing isolated worktree; no repeated architecture approval. No permission for production writes was inferred.
- Kept database/Auth/Storage/Edge writes operator-guided. Cost: an additional technical step remains before the app works, rather than unsafe replay of old machine-specific scripts.
- Required additional disk space for a full restore. Cost: full end-to-end proof remains outstanding on a sufficiently sized isolated target.
- Preserved all backup inputs, prior local work and task evidence. Cost: retained failed attempts/test directories consume some space; nothing is automatically removed.
- Preserved the known historical `gamechangrs` Git link as an empty/inert reference, without fetching it. Cost: this old nested repository is not initialized as an active app. Its historical work remains in the recovery archives.
- Review exclusions remain NOT TESTED, including full-base performance, blank-Mac behavior, hosted operation and application recovery. Parent-run tests are recorded above, not attributed to the reviewer.

## Minor follow-ups retained

- Failed age output remains private and is never extracted, but its temporary filename is still `authenticated.tar.gz`. Do not infer successful decryption from the filename.
- Use the documented default recovery folder name. Names containing `#` or `%` can fail the late Node local-build import step.
- Each service-checklist run creates a separate private temporary answer record. The shared wizard banner's generic wording about remembered answers does not apply across those runs.

No merge into main, remote push, production publication or cloud configuration change is part of this delivery. The installer changes are committed locally on the recovery worktree. Integration/release is a separate owner decision.
