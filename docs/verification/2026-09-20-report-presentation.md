# Professional report presentation — local verification

Status: implemented and locally verified; not a publication receipt or proof of a trained model.

## Checks

- `node --test src/lib/grizzlies*Presentation.test.js scripts/export-grizzlies-report.test.mjs`: passed, including the numeric-forecast disclosure boundary, shared server rendering, nested credential allowlist, escaping, offline export and no-overwrite safety.
- `npx tsc --noEmit` and `npx tsc -p tsconfig.app.json --noEmit`: passed.
- `npm run build`: passed. Existing large-bundle and outdated Browserslist notices remain.
- `node scripts/test-grizzlies-report-ui.mjs --report <private-api-response.json>`: passed at 1440px and 375px, no console errors or horizontal overflow. Checked opponent isolation, keyboard focus/details, headings, scores, neutral surfaces, and offline export. The harness uses synthetic data and is not in the application route table.
- Visually inspected both sizes and the tactical section using the existing published East Bay–Silicon Valley report returned by the real API serializer. This was a read-only database transaction; no report was regenerated or published.

## Private evidence (not committed)

Final screenshots and offline HTML: `/var/folders/dp/g7w78dlj5dvbvw003799hm8c0000gn/T/grizzlies-report-ui-NzDXVh` (`report-1440.png`, `report-375.png`, `actual-1440.png`, `actual-375.png`, `actual-tactics.png`, `actual-report.html`). Rechecked after the final ML safety fixes; all browser checks pass.

Read-only source response: `/Users/artharun/.codex/visualizations/2026/09/07/01a079c5-457f-79f2-981f-74c75b543fa4/grizzlies-east-bay/report-api-qa.json`; match 2376; evidence checksum `18c5adce7aa1c35ee076977bdc2f829e011ae5376de226f4a527f1b25e89d918`.

Local export retains both opponents and expandable full evidence. Tactical recommendations remain labeled **Rule-based option** until independently evaluated, explicitly promoted ML metadata is available. Auth, role checks, routes, report generation and production data were not changed for this presentation work.
