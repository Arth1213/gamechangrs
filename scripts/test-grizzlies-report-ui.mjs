import assert from "node:assert/strict";
import { access, mkdtemp, readFile } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createServer } from "vite";
import react from "@vitejs/plugin-react-swc";
import { exportReport } from "./export-grizzlies-report.mjs";

// Browser plugin not available; approved local harness uses existing Playwright.
const root = fileURLToPath(new URL("../", import.meta.url));
const require = createRequire(path.join(root, "bay-area-u15/package.json"));
const { chromium } = require("playwright");
const harness = path.join(root, "tests/report-ui");
await access(path.join(harness, "index.html"));
const evidence = await mkdtemp(path.join(os.tmpdir(), "grizzlies-report-ui-"));
const server = await createServer({
  configFile: false, root: harness, publicDir: false, mode: "test",
  cacheDir: path.join(evidence, "vite-cache"),
  plugins: [react()], resolve: { alias: { "@": path.join(root, "src") }, dedupe: ["react", "react-dom"] },
  server: { host: "127.0.0.1", port: 0, fs: { allow: [root, path.resolve(root, "node_modules")] } },
});
let browser;
try {
  await server.listen();
  const url = server.resolvedUrls.local[0];
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
  await page.goto(url);
  assert.equal(await page.title(), "Grizzlies report test");
  await page.getByRole("heading", { name: "Match Summary", exact: true }).waitFor();
  assert.equal(await page.locator("vite-error-overlay").count(), 0);
  await page.getByRole("radio", { name: "Against East Bay Blazers", exact: true }).click();
  await page.getByText("East Bay-specific action", { exact: true }).waitFor();
  await page.getByRole("radio", { name: "Against Silicon Valley Strikers", exact: true }).click();
  assert.equal(await page.getByText("East Bay-specific action", { exact: true }).count(), 0);
  await page.getByText("Silicon Valley-specific action", { exact: true }).waitFor();
  await page.getByText("Grizzlies recovery option", { exact: true }).waitFor();
  const details = page.getByText("Evidence and alternatives", { exact: true }).first();
  await details.focus(); await page.keyboard.press("Tab"); await page.keyboard.press("Shift+Tab");
  assert.equal(await details.evaluate(el => el === document.activeElement), true);
  assert.notEqual(await details.evaluate(el => getComputedStyle(el).outlineStyle), "none");
  await page.keyboard.press("Enter");
  assert.equal(await page.locator("details[open]").count(), 1);
  const toggle = page.getByRole("radio", { name: "Against East Bay Blazers", exact: true });
  await toggle.focus();
  assert.notEqual(await toggle.evaluate(el => getComputedStyle(el).boxShadow), "none");
  await page.keyboard.press("Enter");
  assert.equal(await toggle.getAttribute("aria-checked"), "true");
  for (const heading of ["Critical Moments", "Turning Points", "Grizzlies Watch-out", "Grizzlies Game Plan", "Who bowls, when, and why", "Strike bowlers: threats and pressure points", "Phase-specific batting threats and counters", "Dot-ball pressure: where to maintain control", "Named partnership decisions", "Batting order by situation", "Scoring changes", "Opposition bowling", "Field-setting trials—not inferred shot maps"]) {
    assert.ok(await page.getByRole("heading", { name: heading, exact: true }).count(), heading);
  }
  for (const score of ["166/7", "167/4"]) assert.ok(await page.getByText(score, { exact: true }).count());
  assert.equal(await page.locator("script:not([src])").filter({ hasText: "alert(1)" }).count(), 0);
  for (const width of [1440, 375]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.evaluate(() => scrollTo(0, 0));
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `overflow at ${width}`);
    for (const card of await page.locator("[data-report-card]").all()) {
      assert.equal(await card.evaluate(el => getComputedStyle(el).backgroundImage), "none");
      assert.equal(await card.evaluate(el => getComputedStyle(el).boxShadow), "none");
    }
    await page.screenshot({ path: path.join(evidence, `report-${width}.png`), fullPage: false });
  }
  assert.deepEqual(errors, []);
  await page.goto(`${url}?crossLeague=1`);
  await page.getByRole("heading", { name: "Match Summary", exact: true }).waitFor();
  assert.equal(await page.getByText("Cross-league coverage · 2 Grizzlies players", { exact: true }).count(), 1);
  await page.getByText("Cross-league coverage · 2 Grizzlies players", { exact: true }).click();
  await page.getByRole("cell", { name: "Sahil Garg", exact: true }).waitFor();
  const sahil = page.getByRole("row").filter({ has: page.getByRole("cell", { name: "Sahil Garg", exact: true }) });
  assert.match(await sahil.innerText(), /Sahil Garg\s+NCCA\s+4\s+2/);
  for (const width of [1440, 375]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.getByText("Cross-league coverage · 2 Grizzlies players", { exact: true }).scrollIntoViewIfNeeded();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `coverage overflow at ${width}`);
    const coverageTable = page.getByRole("table", { name: "Grizzlies cross-league source coverage" });
    assert.ok(await coverageTable.evaluate(el => el.getBoundingClientRect().width >= 600), `readable coverage columns at ${width}`);
    await page.screenshot({ path: path.join(evidence, `coverage-${width}.png`), fullPage: false });
  }
  assert.deepEqual(errors, []);
  await page.goto(`${url}?learning=promoted`);
  await page.getByRole("heading", { name: "Match Summary", exact: true }).waitFor();
  assert.equal(await page.getByText("Next over · runs: 7.2",{exact:false}).count(),1);
  assert.equal(await page.getByText("Next over · wicket probability:",{exact:false}).count(),0);
  await page.goto(`${url}?learning=invalidated`);
  await page.getByRole("heading", { name: "Match Summary", exact: true }).waitFor();
  assert.equal(await page.getByText("Next over · runs:",{exact:false}).count(),0);
  const output = path.join(evidence, "report.html");
  await exportReport({ input: path.join(harness, "fixture.json"), output });
  const offline = await browser.newPage();
  const network = [];
  await offline.route(/^https?:/, route => { network.push(route.request().url()); return route.abort(); });
  await offline.goto(pathToFileURL(output).href);
  for (const team of ["East Bay Blazers", "Silicon Valley Strikers"]) await offline.getByRole("heading", { name: `Against ${team}`, exact: true }).waitFor();
  assert.equal(await offline.getByText("Grizzlies recovery option", { exact: true }).count(), 1);
  await offline.getByText("Evidence and alternatives", { exact: true }).first().click();
  assert.equal(await offline.locator("details[open]").count(), 1);
  assert.deepEqual(network, []);
  const reportArg = process.argv.indexOf("--report");
  if (reportArg >= 0) {
    const actualOutput = path.join(evidence, "actual-report.html");
    await exportReport({ input: process.argv[reportArg + 1], output: actualOutput });
    await offline.goto(pathToFileURL(actualOutput).href);
    await offline.getByRole("heading", { name: "Match Summary", exact: true }).waitFor();
    for (const width of [1440, 375]) {
      await offline.setViewportSize({ width, height: 1000 });
      await offline.evaluate(() => scrollTo(0, 0));
      assert.equal(await offline.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      await offline.screenshot({ path: path.join(evidence, `actual-${width}.png`), fullPage: false });
    }
    await offline.setViewportSize({ width: 1440, height: 1000 });
    await offline.getByRole("heading", { name: "Grizzlies: decisions for the next game", exact: true }).scrollIntoViewIfNeeded();
    await offline.screenshot({ path: path.join(evidence, "actual-tactics.png"), fullPage: false });
    const actual = JSON.parse(await readFile(process.argv[reportArg + 1], "utf8"));
    const history = actual.analysis?.tacticalGamePlan?.crossLeagueEvidence;
    if (history) {
      const coverage = offline.getByText(`Cross-league coverage · ${history.playerCount} Grizzlies players`, { exact: true });
      await coverage.click();
      for (const name of ["Manav Nayak", "Ayan Desai", "Sahil Garg"]) {
        if (history.strata.some(row => row.name === name)) await offline.getByRole("cell", { name, exact: true }).waitFor();
      }
      for (const width of [1440, 375]) {
        await offline.setViewportSize({ width, height: 1000 });
        await coverage.scrollIntoViewIfNeeded();
        assert.equal(await offline.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
        assert.ok(await offline.getByRole("table", { name: "Grizzlies cross-league source coverage" }).evaluate(el => el.getBoundingClientRect().width >= 600), `readable offline coverage columns at ${width}`);
        await offline.screenshot({ path: path.join(evidence, `actual-coverage-${width}.png`), fullPage: false });
      }
      await coverage.click();
      await offline.setViewportSize({ width: 1440, height: 1000 });
      const batting = offline.getByRole("heading", { name: "Manav Nayak · Starting tempo", exact: true });
      if (await batting.count()) {
        await batting.scrollIntoViewIfNeeded();
        await offline.screenshot({ path: path.join(evidence, "actual-starting-tempo.png"), fullPage: false });
      }
    }
    assert.deepEqual(network, []);
  }
  console.log(JSON.stringify({ result: "PASS", url, viewports: [1440, 375], errors, evidence, checks: ["identity", "nonblank", "no overlay", "opposition isolation", "keyboard details", "focus", "sections", "scores", "no overflow", "neutral cards", "offline export"] }));
} finally { await browser?.close(); await server.close(); }
