// Automated accessibility scan (axe-core, WCAG 2.1 A/AA rules) of the main pages, desktop and
// iPhone-sized. Fails on serious or critical violations. Not a substitute for a screen-reader pass.
// Needs axe-core installed globally (npm i -g axe-core). Usage: node tests/e2e/a11y.mjs [baseUrl]
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
const require = createRequire(import.meta.url);
const playwright = require("playwright");
const axeSrc = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const BROWSER = process.env.BROWSER || "chromium";
const BASE = process.argv[2] || "http://localhost:8765/";
const PAGES = ["#/", "#/c/d465/lectures", "#/c/d465/lecture/d465.lec.sql-joins", "#/c/d465/quest", "#/c/d465/progress", "#/settings", "#/c/d465/session/lecture/d465.lec.sql-joins", "#/c/d465/boss"]; // 2.6.0 adds the lecture check and the boss page
(async () => {
  const browser = await playwright[BROWSER].launch();
  const dev = playwright.devices["iPhone 13"];
  let fail = 0, n = 0;
  for (const [label, opts] of [["desktop", { viewport: { width: 1280, height: 900 } }], ["iPhone 13", BROWSER === "firefox" ? { viewport: dev.viewport, userAgent: dev.userAgent } : { ...dev }]]) {
    const ctx = await browser.newContext({ ...opts, bypassCSP: true }); // the page's CSP would block the injected scanner
    const page = await ctx.newPage();
    for (const path of PAGES) {
      await page.goto(BASE + path); await page.waitForSelector("main h1", { timeout: 20000 }).catch(() => {});
      await page.waitForTimeout(600);
      await page.evaluate(axeSrc);
      const r = await page.evaluate(() => window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } }));
      const bad = r.violations.filter(v => v.impact === "serious" || v.impact === "critical");
      n++;
      if (bad.length) fail++;
      console.log(`${bad.length ? "FAIL" : "PASS"}  ${label} ${path}  — ${r.passes.length} rules pass${r.violations.length ? `; ${r.violations.map(v => `${v.id} (${v.impact}, ${v.nodes.length})`).join(", ")}` : ""}`);
      for (const v of bad) for (const node of v.nodes.slice(0, 3)) console.log(`      ${v.id}: ${node.target.join(" ")} — ${node.failureSummary.split("\n").slice(0, 2).join(" ")}`);
    }
    await ctx.close();
  }
  await browser.close();
  console.log(`\n${n - fail}/${n} pages without serious or critical violations`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
