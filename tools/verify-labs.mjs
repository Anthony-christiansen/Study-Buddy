// Verifies each R Lab: setup + solution must pass its check; setup + starter must fail it.
// Usage: node tools/verify-labs.mjs   (requires Rscript with dplyr, tidyr, ggplot2)
import { execFileSync } from "node:child_process";
import { writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const labs = (await import("../courses/d465/labs.js")).default;
const dir = mkdtempSync(join(tmpdir(), "sbl-"));
const run = (lab, code) => {
  const f = join(dir, lab.id + Math.random() + ".R");
  writeFileSync(f, `pdf(NULL)\nsuppressMessages({\n${lab.setup}\n})\nres <- tryCatch({\n${code}\nisTRUE(${lab.check})}, error = function(e) FALSE)\ncat(res)\n`);
  try { return execFileSync("Rscript", [f], { encoding: "utf8" }).trim().split("\n").pop(); } catch { return "ERR"; }
};
let fails = 0;
for (const lab of labs) {
  const sol = run(lab, lab.solution), start = run(lab, lab.starter.replace(/<- *$/m, "<- NULL").replace(/\|>\s*$/m, ""));
  const ok = sol.endsWith("TRUE") && !start.endsWith("TRUE");
  if (!ok) fails++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${lab.id}  solution=${sol} starter=${start}`);
}
console.log(`Labs: ${labs.length - fails} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
