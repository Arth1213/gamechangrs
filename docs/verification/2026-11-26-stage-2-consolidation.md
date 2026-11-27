# Stage 2 consolidation verification

Date: November 26, 2026, America/Los_Angeles. Scope: local source reconciliation only.

Candidate: `codex/consolidate-recovery-20261126`, based on main `2d265a3553932288bd634002218d38f0e9d92041`, incorporating T20 parent `a69d7a49a84798860d2aa74196b8669eac4d9324` and reviewed preserved local changes. See [source disposition](../recovery/source-disposition-20261126.md).

## Observed checks

| Check | Result |
| --- | --- |
| Base main worker/API suites | 149 passed |
| Base main frontend/scripts | 61 passed |
| Candidate worker suite, including PostgreSQL-backed migrations and historical lifecycle | 207 passed; zero failed/skipped |
| Candidate API suite | 55 passed; zero failed/skipped |
| Candidate components, libraries, export/print scripts, cross-league adapters, recovery utilities | 114 passed; zero failed/skipped |
| Python model suite | 27 passed in the isolated locked virtual environment |
| Application TypeScript (`tsconfig.app.json`) | Passed |
| Production Vite build | Passed; existing large-chunk and old Browserslist notices remain |
| Desktop/mobile browser checks | Passed at 1440px and 375px, including actual cached private report, source coverage, opponent isolation, keyboard focus/details, offline export and no page overflow |
| Coach-plan print/export checks | Included in the passing frontend/scripts suite; browser-generated print layouts and evidence omission tested |
| Diff whitespace checks | Passed |
| Full lint, both baseline and candidate | **Fails: 54 errors, 47 warnings, unchanged count. Not lint-clean.** |

The actual desktop/mobile screenshots were inspected. The cross-league table originally squeezed player names into letter fragments on narrow screens even though the page did not overflow. A new browser assertion failed at 375px before a minimum table width inside its scroll container fixed it. The fixed actual-data screenshot shows readable names.

## Reconciliation regressions

Observed failing tests before fixes, then passing:

1. Shared report rendering preserves the existing `view=game-plan` coach plan, including print controls.
2. A missing coach plan stays explicitly unavailable rather than falling through to historical analysis.
3. A historical report whose model also carries next-game coaching uses its reviewed historical summary.
4. Offline export preserves that historical summary without leaking nested sessions or unrelated coach payloads.
5. Mobile coverage columns remain readable, with horizontal scrolling inside the table rather than character-by-character names or page overflow.

## Test isolation and reproducibility

Both npm lockfiles were installed using `npm ci --ignore-scripts --no-audit --no-fund`; neither lockfile was upgraded. Runtime used: Node 25.8.0, npm 11.11.0, Python 3.12.14. Python requirements came from `bay-area-u15/ml/requirements.lock` in an ignored local `.venv`.

The database suite used a disposable PostgreSQL 18.4 instance bound to `127.0.0.1:54876`, database `learning_test`. No Supabase connection was used. The official Homebrew bottle was extracted and relocated under a private temporary directory, not installed as a global service. This version proves these migrations/tests locally; it is not a full Supabase restore or production-version compatibility certification.

Worker tests ran with production database/Auth/AI environment variables removed. Each database fixture used its own disposable database. The historical lifecycle trained two local test candidates on hash-checked cached data, verified duplicate suppression, retained the original decision across a synthetic correction, invalidated the affected receipt, rejected an unsafe candidate and checked Python/JavaScript parity (maximum error `3.552713678800501e-15`). The replay is **not prospective evaluation**; its exposed holdout cannot justify promotion. Production training, inference promotion, ingestion and report publication remain off.

Re-run from repository root unless indicated:

```sh
node --test src/components/*.test.js src/lib/*.test.js scripts/*.test.mjs docs/data/*.test.cjs scripts/recovery/*.test.mjs
node --test bay-area-u15/apps/api/test/*.test.js
npx tsc --noEmit -p tsconfig.app.json
npm run build
npm run lint
node scripts/test-grizzlies-report-ui.mjs --report /absolute/private/report.json
```

From `bay-area-u15/ml`: `.venv/bin/python -m pytest -p no:cacheprovider tests -q`.

From `bay-area-u15`, use **only** a dedicated localhost `LEARNING_TEST_DATABASE_URL` whose database name is `learning_test`, with `T20_TEST_SNAPSHOT` and `T20_TEST_METADATA` pointing to the preserved historical inputs; then `node --test apps/worker/test/*.test.js`. Never substitute `DATABASE_URL`. The fixture rejects non-loopback targets and other database names.

## Local evidence locations

- Test/build/lint logs: `/private/tmp/gamechangrs-stage2-*.log`.
- Historical acceptance receipt: `/var/folders/dp/g7w78dlj5dvbvw003799hm8c0000gn/T/t20-real-acceptance-2A1JzO/receipt.json`.
- Final browser screenshots and private HTML: `/var/folders/dp/g7w78dlj5dvbvw003799hm8c0000gn/T/grizzlies-report-ui-Sj6JIO`.
- Source inventory and execution ledger: candidate `.superpowers/sdd/2026-11-26-source-consolidation-stage-2/` (ignored, retained through acceptance).
- New tests and permanent source disposition are versioned. Raw private reports, datasets, database files and generated model artifacts are not Git additions.

These temporary paths are evidence from this machine, not portable recovery instructions. The later encrypted recovery package must bind the final source commit and required private artifacts to durable hashes and restore instructions.

## Not certified by Stage 2

- No main merge, push, deployment, production migration or fresh cloud backup.
- No live OAuth/Google, email, AI, payment, marketplace or Technique AI end-to-end operation was triggered. Existing code is retained; those service integrations require the isolated restore checks in later stages.
- No claim that all lint debt is resolved, every historical dataset is complete, or ML is calibrated/promotion-ready.
- Migration ownership (including the previously missing threat-score entry), environment templates, cloud connection inventory, runtime alignment, private Storage/database export and personal OneDrive verification remain later-stage work.
- A new source candidate does not update the Stage 1 archive. Stage 1 remains the verified pre-change safety copy, not a backup of this candidate.
