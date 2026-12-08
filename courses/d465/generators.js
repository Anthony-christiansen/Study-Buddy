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

  // ---- v2.2.0: generators for thinner concepts. Spreadsheet answers carry a `sheetsCheck` spec
  // that tools/verify_generators.py recomputes independently in Python; SQL carries `sqlCheck`
  // (SQLite, in the content tests); R is run in real R by tools/verify-r.mjs.
  { id: "gen.sql-join-rows", concept: "sql-joins", format: "output-prediction", difficulty: 3, source: "bq-syntax",
    make(rand) {
      const custs = [1, 2, 3, 4].map(id => [id, pick(rand, NAMES)]);
      const orders = Array.from({ length: randInt(rand, 4, 7) }, (_, i) => [500 + i, randInt(rand, 1, 6)]);
      const kind = pick(rand, ["INNER", "LEFT"]);
      const matches = c => orders.filter(o => o[1] === c[0]).length;
      const answer = kind === "INNER" ? custs.reduce((n, c) => n + matches(c), 0) : custs.reduce((n, c) => n + Math.max(1, matches(c)), 0);
      const q = `SELECT c.id, o.order_id FROM customers c ${kind} JOIN orders o ON o.customer_id = c.id`;
      return { type: "numeric", lang: "sql", stem: "How many rows does this query return?",
        code: `-- customers(id, name): ${custs.map(c => `(${c[0]}, '${c[1]}')`).join(" ")}\n-- orders(order_id, customer_id): ${orders.map(o => `(${o[0]}, ${o[1]})`).join(" ")}\n${q.replace(" FROM", "\nFROM").replace(` ${kind}`, `\n${kind}`)};`,
        answer, explanation: kind === "INNER"
          ? `An INNER JOIN keeps one row per matching pair. Orders per customer: ${custs.map(c => `${c[0]}→${matches(c)}`).join(", ")}; orders for customer ids not in customers are dropped. Total ${answer}.`
          : `A LEFT JOIN keeps every customer: one row per matching order, or one row with NULLs when there is none. ${custs.map(c => `${c[0]}→${Math.max(1, matches(c))}`).join(", ")}. Total ${answer}.`,
        sqlCheck: { create: "CREATE TABLE customers(id INTEGER, name TEXT); CREATE TABLE orders(order_id INTEGER, customer_id INTEGER)", insert: `INSERT INTO customers VALUES ${sqlRows(custs)}; INSERT INTO orders VALUES ${sqlRows(orders)}`, query: `SELECT COUNT(*) FROM (${q})` } };
    } },
  { id: "gen.sql-clean-distinct", concept: "sql-clean-convert", format: "output-prediction", difficulty: 2, source: "bq-syntax",
    make(rand) {
      const base = shuffle(["Denver", "Boise", "Tempe", "Provo", "Ogden"], rand).slice(0, randInt(rand, 2, 4));
      const messy = c => pick(rand, [c, c.toUpperCase(), ` ${c}`, `${c} `, c.toLowerCase()]);
      const rows = Array.from({ length: 7 }, () => [messy(pick(rand, base))]);
      const fn = pick(rand, ["raw", "trim", "both"]);
      const expr = fn === "raw" ? "city" : fn === "trim" ? "TRIM(city)" : "UPPER(TRIM(city))";
      const norm = v => fn === "raw" ? v : fn === "trim" ? v.trim() : v.trim().toUpperCase();
      const answer = new Set(rows.map(r => norm(r[0]))).size;
      const shown = rows.map(r => `'${r[0]}'`).join(", ");
      return { type: "numeric", lang: "sql", stem: "How many distinct values does this query count?",
        code: `-- stores(city) values: ${shown}\nSELECT COUNT(DISTINCT ${expr}) FROM stores;`, answer,
        explanation: `${fn === "raw" ? "Without cleaning, case and stray spaces make values differ" : fn === "trim" ? "TRIM removes outer spaces, but case differences still count as different values" : "TRIM then UPPER removes both space and case differences"}: ${answer} distinct value(s).`,
        sqlCheck: { create: "CREATE TABLE stores(city TEXT)", insert: `INSERT INTO stores VALUES ${sqlRows(rows)}`, query: `SELECT COUNT(DISTINCT ${expr}) FROM stores` } };
    } },
  { id: "gen.sql-subquery-avg", concept: "sql-subqueries-calcs", format: "output-prediction", difficulty: 3, source: "bq-syntax",
    make(rand) {
      const rows = Array.from({ length: 7 }, (_, i) => [i + 1, randInt(rand, 2, 30) * 10]);
      const avg = rows.reduce((s, r) => s + r[1], 0) / rows.length;
      const op = pick(rand, [">", "<"]);
      const answer = rows.filter(r => (op === ">" ? r[1] > avg : r[1] < avg)).length;
      const q = `SELECT id FROM sales WHERE amount ${op} (SELECT AVG(amount) FROM sales)`;
      return { type: "numeric", lang: "sql", stem: "How many rows does this query return?",
        code: `-- sales(id, amount): ${rows.map(r => `(${r[0]}, ${r[1]})`).join(" ")}\n${q.replace(" WHERE", "\nWHERE")};`, answer,
        explanation: `The subquery runs first: the average amount is ${Math.round(avg * 100) / 100}. ${answer} row(s) are ${op === ">" ? "above" : "below"} it.`,
        sqlCheck: { create: "CREATE TABLE sales(id INTEGER, amount INTEGER)", insert: `INSERT INTO sales VALUES ${sqlRows(rows)}`, query: `SELECT COUNT(*) FROM (${q})` } };
    } },
  { id: "gen.sheets-text", concept: "sheets-text-format", format: "output-prediction", difficulty: 2, source: "gs-funcs",
    make(rand) {
      const code = `${pick(rand, ["WH", "ST", "DC", "RX"])}-${randInt(rand, 1000, 9999)}-${pick(rand, ["A", "B", "C", "Q"])}${randInt(rand, 1, 9)}`;
      const fn = pick(rand, ["LEFT", "RIGHT", "MID", "LEN"]);
      let formula, answer, spec;
      if (fn === "LEFT") { const n = randInt(rand, 2, 7); formula = `=LEFT(A2, ${n})`; answer = code.slice(0, n); spec = { fn, text: code, n }; }
      else if (fn === "RIGHT") { const n = randInt(rand, 1, 4); formula = `=RIGHT(A2, ${n})`; answer = code.slice(-n); spec = { fn, text: code, n }; }
      else if (fn === "MID") { const st = randInt(rand, 2, 6), n = randInt(rand, 2, 4); formula = `=MID(A2, ${st}, ${n})`; answer = code.slice(st - 1, st - 1 + n); spec = { fn, text: code, start: st, n }; }
      else { formula = "=LEN(A2)"; answer = code.length; spec = { fn, text: code }; }
      return { type: fn === "LEN" ? "numeric" : "text", stem: `A2 contains ${code}. What does ${formula} return? (Type the result exactly.)`, answer,
        explanation: fn === "MID" ? `MID starts at character ${spec.start} (counting from 1) and takes ${spec.n}: ${answer}.` : fn === "LEN" ? `LEN counts every character, hyphens included: ${answer}.` : `${fn} takes ${spec.n} character(s) from the ${fn === "LEFT" ? "start" : "end"}: ${answer}.`,
        sheetsCheck: spec };
    } },
  { id: "gen.sheets-pivot", concept: "sheets-pivot", format: "output-prediction", difficulty: 2, source: "gs-pivot",
    make(rand) {
      const rows = Array.from({ length: 8 }, () => [pick(rand, REGIONS.slice(0, 3)), pick(rand, ["Tea", "Coffee"]), randInt(rand, 1, 12) * 5]);
      const [r, p] = pick(rand, rows);
      const agg = pick(rand, ["SUM", "COUNTA", "SUM_REGION"]);
      let answer, ask, spec;
      if (agg === "SUM") { answer = rows.filter(x => x[0] === r && x[1] === p).reduce((s, x) => s + x[2], 0); ask = `Rows = Region, Columns = Product, Values = SUM of Amount. What value appears where ${r} meets ${p}?`; spec = { fn: "SUMIFS", rows, match: [r, p] }; }
      else if (agg === "COUNTA") { answer = rows.filter(x => x[0] === r && x[1] === p).length; ask = `Rows = Region, Columns = Product, Values = COUNTA of Amount. What value appears where ${r} meets ${p}?`; spec = { fn: "COUNTIFS", rows, match: [r, p] }; }
      else { answer = rows.filter(x => x[0] === r).reduce((s, x) => s + x[2], 0); ask = `Rows = Region, Values = SUM of Amount (no Columns). What is the ${r} row's value?`; spec = { fn: "SUMIFS", rows, match: [r, null] }; }
      return { type: "numeric", stem: `Data (Region, Product, Amount): ${rows.map(x => x.join(" / ")).join("; ")}. A pivot table uses ${ask}`, answer,
        explanation: `The pivot groups the matching rows and aggregates them: ${answer}. A pivot table summarizes; it never changes the source data.`, sheetsCheck: spec };
    } },
  { id: "gen.sheets-convert", concept: "sheets-validation", format: "output-prediction", difficulty: 2, source: "gs-convert",
    make(rand) {
      const pairs = [["kg", "g", 1000], ["m", "cm", 100], ["km", "m", 1000], ["hr", "mn", 60], ["day", "hr", 24], ["yd", "ft", 3], ["ft", "in", 12]];
      const [from, to, f] = pick(rand, pairs);
      const v = randInt(rand, 2, 40) / (rand() < 0.3 ? 2 : 1);
      const reverse = rand() < 0.35;
      const formula = reverse ? `=CONVERT(${v * f}, "${to}", "${from}")` : `=CONVERT(${v}, "${from}", "${to}")`;
      const answer = reverse ? v : v * f;
      return { type: "numeric", stem: `What does ${formula} return?`, answer,
        explanation: `CONVERT(value, from_unit, to_unit) rescales between units of the same kind: 1 ${from} = ${f} ${to}, so the result is ${answer}.`,
        sheetsCheck: { fn: "CONVERT", value: reverse ? v * f : v, from: reverse ? to : from, to: reverse ? from : to } };
    } },
  { id: "gen.r-na-handling", concept: "r-tidy-clean", format: "output-prediction", difficulty: 2, source: "r4ds",
    make(rand) {
      const n = randInt(rand, 5, 8);
      const x = Array.from({ length: n }, () => (rand() < 0.3 ? "NA" : String(randInt(rand, 1, 20))));
      if (!x.includes("NA")) x[randInt(rand, 0, n - 1)] = "NA";
      const vals = x.filter(v => v !== "NA").map(Number);
      const fn = pick(rand, ["sum_na", "mean_rm", "length_drop", "sum_rm"]);
      let code, answer, why;
      if (fn === "sum_na") { code = `x <- c(${x.join(", ")})\nsum(is.na(x))`; answer = n - vals.length; why = "is.na() gives TRUE for each missing value; sum() counts the TRUEs."; }
      else if (fn === "mean_rm") { code = `x <- c(${x.join(", ")})\nmean(x, na.rm = TRUE)`; answer = Math.round(vals.reduce((s, v) => s + v, 0) / vals.length * 100) / 100; why = "na.rm = TRUE drops the NAs before averaging (rounded to 2 decimals here)."; }
      else if (fn === "length_drop") { code = `df <- tibble(x = c(${x.join(", ")}))\nnrow(drop_na(df))`; answer = vals.length; why = "drop_na() removes rows with any NA."; }
      else { code = `x <- c(${x.join(", ")})\nsum(x, na.rm = TRUE)`; answer = vals.reduce((s, v) => s + v, 0); why = "Without na.rm = TRUE the sum would be NA."; }
      return { type: "numeric", lang: "r", code, stem: "What does the last line return? (Round to 2 decimals if needed.)", answer, tolerance: 0.01, explanation: `${why} Result: ${answer}.` };
    } },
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
