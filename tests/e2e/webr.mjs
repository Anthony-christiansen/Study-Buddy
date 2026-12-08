// Runs every WebR lab in Chromium (through the isolated lab-runner.html frame): the model solution must pass and the starter must fail.
// Needs network access to webr.r-wasm.org and repo.r-wasm.org. Usage: node tests/e2e/webr.mjs [baseUrl]
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const BASE = process.argv[2] || "http://localhost:8765/";
const { default: labs } = await import("../../courses/d465/labs.js");
const browser = await chromium.launch();
const page = await browser.newPage();
const errors = [];
page.on("pageerror", e => errors.push(String(e)));
page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
let fail = 0;
for (const lab of labs) {
  for (const [label, code, want] of [["solution", lab.solution, true], ["starter", lab.starter, false]]) {
    await page.goto(BASE + "#/"); await page.goto(BASE + `#/c/d465/lab/${lab.id}`);
    await page.waitForSelector("#labCode");
    await page.fill("#labCode", code);
    const t0 = Date.now();
    await page.click("button:has-text('Submit for grading')");
    const res = await page.waitForSelector("main .feedback, main .banner.error", { timeout: 240000 }).then(e => e.innerText()).catch(e => "TIMEOUT " + e.message);
    const passed = /^Passed/m.test(res) || res.startsWith("Passed");
    const ok = passed === want;
    if (label === "solution" && lab.id === "d465.lab.rgg.01") {
      const plotted = await page.locator("canvas.lab-plot").count();
      if (!plotted) { fail++; console.log("FAIL  ggplot lab drew no plot (image transfer from the runner frame)"); }
      else console.log(`PASS  ggplot lab plot rendered (${plotted} canvas) from the isolated runner`);
    }
    if (!ok) fail++;
    console.log(`${ok ? "PASS" : "FAIL"}  ${lab.id} ${label} → ${passed ? "passed" : "not passed"} (${((Date.now() - t0) / 1000).toFixed(1)}s)${ok ? "" : "\n      " + res.slice(0, 300)}`);
  }
}
const recorded = await page.evaluate(() => window.__studyBuddy.data("d465").attempts.filter(a => a.mode === "lab").length);
console.log(`lab attempts recorded: ${recorded}`);
console.log(errors.length ? "console errors:\n  " + errors.join("\n  ") : "no console errors");
await browser.close();
console.log(`\nWebR: ${labs.length * 2 - fail} passed, ${fail} failed`);
process.exit(fail || errors.length ? 1 : 0);
