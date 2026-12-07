// Content verification: run every R item's code in a real R installation and compare
// the result with the stored answer. Usage: node tools/verify-r.mjs   (requires Rscript + dplyr, tidyr, tibble)
import { execFileSync } from "node:child_process";
import { writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const banks = [(await import("../courses/d465/practice.js")).default, (await import("../courses/d465/assessment.js")).default].flat();
const dir = mkdtempSync(join(tmpdir(), "sbr-"));
let pass = 0, fail = 0, skipped = 0;
for (const it of banks) {
  if (it.lang !== "r" || !it.code) continue;
  const expect = it.rExpect ?? (it.type === "numeric" || it.type === "text" ? String(it.answer) : null);
  if (expect == null) { skipped++; continue; }
  const file = join(dir, it.id + ".R");
  writeFileSync(file, `suppressMessages({library(dplyr); library(tidyr); library(tibble)})\n.v <- withVisible({\n${it.code}\n})$value\ncat(paste(format(.v), collapse = " "))\n`);
  let out;
  try { out = execFileSync("Rscript", [file], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim(); }
  catch (e) { out = "ERROR: " + (e.stderr || e.message).trim().split("\n").pop(); }
  const norm = s => String(s).replace(/^"|"$/g, "").trim();
  const ok = norm(out) === norm(expect) || (Number.isFinite(+out) && Math.abs(+out - +expect) <= (it.tolerance || 1e-9));
  ok ? pass++ : fail++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${it.id}  expected=${expect}  R=${out}`);
}
console.log(`\nR verification: ${pass} passed, ${fail} failed, ${skipped} skipped (mc items without rExpect)`);
if (fail) process.exit(1);

// ---- generated variants: run 15 seeds of every R generator through R ----
const gens = (await import("../courses/d465/generators.js"));
let gpass = 0, gfail = 0;
for (const g of gens.default) {
  for (let s = 0; s < 15; s++) {
    const it = gens.instantiate(g, `verify-${s}`);
    if (it.lang !== "r") continue;
    const file = join(dir, `${g.id}-${s}.R`);
    writeFileSync(file, `suppressMessages({library(dplyr); library(tidyr); library(tibble)})\ncat(format(round({\n${it.code}\n}, 2)))\n`);
    let out; try { out = execFileSync("Rscript", [file], { encoding: "utf8" }).trim(); } catch (e) { out = "ERR"; }
    const ok = Math.abs(+out - +it.answer) <= (it.tolerance || 1e-9);
    ok ? gpass++ : (gfail++, console.log(`FAIL ${it.id} expected=${it.answer} R=${out}`));
  }
}
console.log(`Generated R variants: ${gpass} passed, ${gfail} failed`);
if (gfail) process.exit(1);
