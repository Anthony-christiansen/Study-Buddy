// Parameterized item generators: each call with a different seed yields an independent variant
// (new data, new answer). Answers are computed here and cross-checked by tests against SQLite
// (node:sqlite) and real R (tools/verify-r.mjs). All generated items are practice-only.
import { rng, randInt, pick, shuffle } from "../../src/engine/rng.js";

const STATES = ["CO", "UT", "AZ", "NM", "WY"];
const REGIONS = ["North", "South", "East", "West"];
const NAMES = ["Atlas", "Birch", "Cobalt", "Delta", "Ember", "Flint", "Garnet"];
const rVec = v => `c(${v.join(", ")})`;
const rStr = v => `c(${v.map(x => `"${x}"`).join(", ")})`;
const sqlRows = rows => rows.map(r => `(${r.map(x => typeof x === "string" ? `'${x}'` : x).join(", ")})`).join(",\n       ");

export default [
  { id: "gen.sql-where-count", concept: "sql-filter-sort", format: "output-prediction", difficulty: 2, source: "bq-syntax",
    make(rand) {
      const rows = Array.from({ length: 8 }, (_, i) => [100 + i, pick(rand, STATES), randInt(rand, 2, 40) * 5]);
      const [s1, s2] = shuffle(STATES, rand);
      const t = randInt(rand, 6, 24) * 5;
      const useOr = rand() < 0.5;
      const where = useOr ? `state = '${s1}' OR state = '${s2}' AND total > ${t}` : `state IN ('${s1}', '${s2}') AND total > ${t}`;
      const pred = r => useOr ? (r[1] === s1 || (r[1] === s2 && r[2] > t)) : ((r[1] === s1 || r[1] === s2) && r[2] > t);
      const answer = rows.filter(pred).length;
      const sql = `-- orders(order_id, state, total)\n-- rows: ${rows.map(r => `(${r[0]}, '${r[1]}', ${r[2]})`).join(" ")}\nSELECT COUNT(*) FROM orders\nWHERE ${where};`;
      return { type: "numeric", lang: "sql", code: sql, stem: "How many does the query count?", answer,
        explanation: useOr ? `AND binds tighter than OR, so this keeps every ${s1} row plus ${s2} rows with total > ${t}: ${answer}.` : `Rows must be in ${s1} or ${s2} AND have total > ${t}: ${answer}.`,
        sqlCheck: { create: "CREATE TABLE orders(order_id INTEGER, state TEXT, total INTEGER)", insert: `INSERT INTO orders VALUES ${sqlRows(rows)}`, query: `SELECT COUNT(*) FROM orders WHERE ${where}` } };
    } },
  { id: "gen.sql-group-having", concept: "sql-aggregate", format: "output-prediction", difficulty: 2, source: "bq-syntax",
    make(rand) {
      const rows = Array.from({ length: 9 }, () => [pick(rand, REGIONS), randInt(rand, 1, 20) * 10]);
      const sums = {}; for (const [r, a] of rows) sums[r] = (sums[r] || 0) + a;
      const vals = Object.values(sums).sort((a, b) => a - b);
      const t = vals.length > 1 ? vals[Math.floor(vals.length / 2)] - 5 : vals[0] - 5;
      const answer = vals.filter(v => v > t).length;
      const q = `SELECT region, SUM(amount) AS total FROM sales GROUP BY region HAVING SUM(amount) > ${t}`;
      return { type: "numeric", lang: "sql", code: `-- sales(region, amount)\n-- rows: ${rows.map(r => `('${r[0]}', ${r[1]})`).join(" ")}\n${q.replace(" FROM", "\nFROM").replace(" GROUP", "\nGROUP").replace(" HAVING", "\nHAVING")};`,
        stem: "How many rows does this query return?", answer,
        explanation: `Group totals: ${Object.entries(sums).map(([k, v]) => `${k} ${v}`).join(", ")}. ${answer} exceed ${t}.`,
        sqlCheck: { create: "CREATE TABLE sales(region TEXT, amount INTEGER)", insert: `INSERT INTO sales VALUES ${sqlRows(rows)}`, query: `SELECT COUNT(*) FROM (${q})` } };
    } },
  { id: "gen.sheets-sumif", concept: "sheets-conditional-agg", format: "output-prediction", difficulty: 2, source: "gs-funcs",
    make(rand) {
      const A = Array.from({ length: 6 }, () => pick(rand, ["Web", "Store", "Phone"]));
      const B = Array.from({ length: 6 }, () => randInt(rand, 1, 30) * 5);
      const key = pick(rand, A);
      const fn = pick(rand, ["SUMIF", "COUNTIF", "SUMIF_GT"]);
      let formula, answer, why;
      if (fn === "SUMIF") { formula = `=SUMIF(A2:A7, "${key}", B2:B7)`; answer = B.filter((_, i) => A[i] === key).reduce((s, x) => s + x, 0); why = `Add B where A is ${key}.`; }
      else if (fn === "COUNTIF") { formula = `=COUNTIF(A2:A7, "${key}")`; answer = A.filter(x => x === key).length; why = `Count cells in A equal to ${key}.`; }
      else { const t = randInt(rand, 5, 25) * 5; formula = `=SUMIF(B2:B7, ">${t}")`; answer = B.filter(x => x > t).reduce((s, x) => s + x, 0); why = `With no sum_range, SUMIF adds the cells in B that are greater than ${t}.`; }
      return { type: "numeric", stem: `A2:A7 = ${A.join(", ")}; B2:B7 = ${B.join(", ")}. What does ${formula} return?`, answer, explanation: `${why} Result: ${answer}.` };
    } },
  { id: "gen.sheets-vlookup", concept: "sheets-lookup", format: "output-prediction", difficulty: 2, source: "gs-funcs",
    make(rand) {
      const names = shuffle(NAMES, rand).slice(0, 5);
      const rows = names.map((n, i) => [100 + i * randInt(rand, 1, 3), n, randInt(rand, 2, 40)]);
      const row = pick(rand, rows), qty = randInt(rand, 2, 6);
      const col = pick(rand, [3, 3, 1]);
      const val = col === 3 ? row[2] : row[0];
      const answer = val * qty;
      return { type: "numeric", stem: `F2:H6 holds (id, name, price): ${rows.map(r => `(${r[0]}, ${r[1]}, ${r[2]})`).join(", ")}. A product's id is in B2 = ${row[0]}. What does =VLOOKUP(B2, $F$2:$H$6, ${col}, FALSE) * ${qty} return?`, answer,
        explanation: `Exact match finds the row for id ${row[0]}; column ${col} of the range is ${col === 3 ? "price" : "id"} (${val}). ${val} × ${qty} = ${answer}.` };
    } },
  { id: "gen.r-vector", concept: "r-basics", format: "output-prediction", difficulty: 1, source: "r-intro",
    make(rand) {
      const x = Array.from({ length: 6 }, () => randInt(rand, 1, 20));
      const k = randInt(rand, 5, 15);
      const kind = pick(rand, ["count", "sumsel", "sumvec"]);
      let code, answer, why;
      if (kind === "count") { code = `x <- ${rVec(x)}\nsum(x > ${k})`; answer = x.filter(v => v > k).length; why = `x > ${k} is a logical vector; sum() counts the TRUEs.`; }
      else if (kind === "sumsel") { code = `x <- ${rVec(x)}\nsum(x[x <= ${k}])`; answer = x.filter(v => v <= k).reduce((s, v) => s + v, 0); why = `x[x <= ${k}] keeps elements at most ${k}; then they are summed.`; }
      else { const y = [1, 2]; code = `x <- ${rVec(x)}\nsum(x * ${rVec(y)})`; answer = x.reduce((s, v, i) => s + v * y[i % 2], 0); why = "The shorter vector c(1, 2) recycles across x."; }
      return { type: "numeric", lang: "r", code, stem: "What does R print?", answer, explanation: `${why} Result: ${answer}.` };
    } },
  { id: "gen.r-df-index", concept: "r-dataframes", format: "output-prediction", difficulty: 2, source: "r-intro",
    make(rand) {
      const a = Array.from({ length: 4 }, () => randInt(rand, 1, 9)), b = Array.from({ length: 4 }, () => randInt(rand, 10, 60));
      const i = randInt(rand, 1, 4), j = randInt(rand, 1, 4);
      const answer = b[i - 1] + a[j - 1];
      return { type: "numeric", lang: "r", code: `df <- data.frame(a = ${rVec(a)}, b = ${rVec(b)})\ndf[${i}, "b"] + df$a[${j}]`, stem: "What does R print?", answer,
        explanation: `df[${i}, "b"] is ${b[i - 1]} and df$a[${j}] is ${a[j - 1]}: ${answer}.` };
    } },
  { id: "gen.r-dplyr-pipeline", concept: "r-dplyr-verbs", format: "output-prediction", difficulty: 2, source: "dplyr",
    make(rand) {
      const p = Array.from({ length: 5 }, () => randInt(rand, 2, 20)), q = Array.from({ length: 5 }, () => randInt(rand, 1, 6));
      const rev = p.map((v, i) => v * q[i]);
      const t = [...rev].sort((x, y) => x - y)[2];
      const op = pick(rand, [">=", ">"]);
      const keep = rev.filter(v => op === ">=" ? v >= t : v > t);
      const answer = keep.reduce((s, v) => s + v, 0);
      return { type: "numeric", lang: "r", code: `t <- tibble(p = ${rVec(p)}, q = ${rVec(q)})\nt |>\n  mutate(rev = p * q) |>\n  filter(rev ${op} ${t}) |>\n  summarize(total = sum(rev)) |>\n  pull(total)`,
        stem: "What value is returned?", answer, explanation: `rev = ${rev.join(", ")}. Keeping rev ${op} ${t} leaves ${keep.join(", ") || "nothing"}; the sum is ${answer}.` };
    } },
  { id: "gen.r-group-mean", concept: "r-grouped-summaries", format: "output-prediction", difficulty: 2, source: "dplyr",
    make(rand) {
      const g = shuffle(["a", "a", "a", "b", "b", "b"], rand), v = g.map(() => randInt(rand, 1, 12) * 2);
      const target = pick(rand, ["a", "b"]);
      const fn = pick(rand, ["sum", "max", "mean"]);
      const vals = v.filter((_, i) => g[i] === target);
      const answer = fn === "sum" ? vals.reduce((s, x) => s + x, 0) : fn === "max" ? Math.max(...vals) : vals.reduce((s, x) => s + x, 0) / vals.length;
      return { type: "numeric", tolerance: 0.01, lang: "r", code: `d <- tibble(g = ${rStr(g)}, v = ${rVec(v)})\nd |>\n  group_by(g) |>\n  summarize(s = ${fn}(v)) |>\n  filter(g == "${target}") |>\n  pull(s)`,
        stem: "What value is returned? (Round to 2 decimals if needed.)", answer: Math.round(answer * 100) / 100,
        explanation: `Group ${target} has v = ${vals.join(", ")}; ${fn} is ${Math.round(answer * 100) / 100}.` };
    } },
  { id: "gen.interpret-rate", concept: "interpret-results", format: "scenario", difficulty: 2, source: "stats-interp",
    make(rand) {
      const n1 = randInt(rand, 20, 60) * 100, n2 = randInt(rand, 5, 15) * 100;
      const r1 = randInt(rand, 1, 4), r2 = r1 + randInt(rand, 1, 4);
      const e1 = n1 * r1 / 100, e2 = n2 * r2 / 100;
      return { type: "mc", stem: `Site A had ${e1} defects in ${n1.toLocaleString("en-US")} units; Site B had ${e2} defects in ${n2.toLocaleString("en-US")} units. Which statement is best supported?`,
        options: [
          [`Site B has the higher defect rate (${r2}% vs ${r1}%)`, true, "Rates normalize for very different volumes."],
          [`Site A has the bigger quality problem because it had ${e1} defects`, false, "Raw counts ignore that A produced far more units."],
          ["The sites cannot be compared because volumes differ", false, "They can be compared using rates."],
          [`Both sites perform the same, since defects were under 5% at each`, false, "A threshold does not make the rates equal."]],
        explanation: `A: ${e1}/${n1} = ${r1}%. B: ${e2}/${n2} = ${r2}%. Compare rates, not counts.` };
    } }
];

// Produce a concrete practice item from a generator and a seed.
export function instantiate(gen, seed) {
  const body = gen.make(rng(`${gen.id}#${seed}`));
  return {
    id: `${gen.id}#${seed}`, variantKey: `${gen.id}#${seed}`, family: gen.id, generator: gen.id, seed,
    concept: gen.concept, role: "practice", difficulty: gen.difficulty, format: gen.format, source: gen.source, ...body
  };
}
