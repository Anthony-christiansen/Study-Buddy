"""Independent check of spreadsheet generators and authored spreadsheet/arithmetic items. Node instantiates 40 seeds of every generator that
carries a `sheetsCheck` spec; this script recomputes each answer from the spec with its own Python
implementation of the Google Sheets function semantics (1-based MID, LEFT/RIGHT/LEN on characters,
SUMIFS/COUNTIFS exact match, CONVERT unit factors from the Sheets CONVERT documentation).
Limitation: this checks the documented behaviour, not a live Google Sheets instance.
Run: python3 tools/verify_generators.py"""
import json, subprocess, sys

DUMP = r'''
const g = await import("./courses/d465/generators.js");
const out = [];
for (const gen of g.default) for (let s = 0; s < 40; s++) { const it = g.instantiate(gen, `pyverify-${s}`); if (it.sheetsCheck) out.push({ id: it.id, answer: it.answer, spec: it.sheetsCheck }); }
for (const f of ["practice", "assessment"]) for (const it of (await import(`./courses/d465/${f}.js`)).default) if (it.sheetsCheck) out.push({ id: it.id, answer: it.answer, spec: it.sheetsCheck });
console.log(JSON.stringify(out));
'''
items = json.loads(subprocess.run(["node", "--input-type=module", "-e", DUMP], capture_output=True, text=True, check=True).stdout)

FACTORS = {("kg", "g"): 1000, ("m", "cm"): 100, ("km", "m"): 1000, ("hr", "mn"): 60, ("day", "hr"): 24, ("yd", "ft"): 3, ("ft", "in"): 12, ("lbm", "ozm"): 16}

def compute(spec):
    fn = spec["fn"]
    if fn == "LEFT": return spec["text"][:spec["n"]]
    if fn == "RIGHT": return spec["text"][-spec["n"]:]
    if fn == "MID": return spec["text"][spec["start"] - 1: spec["start"] - 1 + spec["n"]]
    if fn == "LEN": return len(spec["text"])
    if fn in ("SUMIFS", "COUNTIFS"):
        r, p = spec["match"]
        hits = [row for row in spec["rows"] if row[0] == r and (p is None or row[1] == p)]
        return sum(row[2] for row in hits) if fn == "SUMIFS" else len(hits)
    if fn == "CONVERT":
        a, b = spec["from"], spec["to"]
        if (a, b) in FACTORS: return spec["value"] * FACTORS[(a, b)]
        return spec["value"] / FACTORS[(b, a)]
    if fn == "SORT_FIRST":
        rows = sorted(spec["rows"], key=lambda r: r[spec["col"] - 1], reverse=not spec["asc"])
        return rows[0][0]
    if fn == "LEN_TRIM": return len(" ".join(w for w in spec["text"].split(" ") if w))  # Sheets TRIM also collapses inner spaces
    if fn == "MATCH": return spec["list"].index(spec["key"]) + 1
    if fn == "SHARE": return spec["parts"][spec["idx"]] / sum(spec["parts"]) * 100
    if fn == "PCTCHANGE": return (spec["b"] - spec["a"]) / spec["a"] * 100
    if fn == "SUM_VISIBLE": return sum(v for i, v in enumerate(spec["values"]) if i not in spec["hidden"])
    if fn == "SUBSTITUTE": return spec["text"].replace(spec["find"], spec["repl"])
    if fn == "INDEX_MATCH": return spec["vals"][spec["keys"].index(spec["key"])]
    if fn == "COUNTIFS_GT": return sum(1 for r in spec["rows"] if r[0] == spec["key"] and r[1] > spec["gt"])
    if fn == "AVERAGEIFS":
        v = [r[1] for r in spec["rows"] if r[0] == spec["key"]]; return sum(v) / len(v)
    if fn == "RATE_PER": return spec["count"] / spec["base"] * spec["per"]
    raise ValueError(fn)

fails = 0
for it in items:
    got = compute(it["spec"])
    ok = (abs(float(got) - float(it["answer"])) < 1e-9) if isinstance(got, (int, float)) else got == it["answer"]
    if not ok: fails += 1; print("FAIL", it["id"], "python", got, "stored", it["answer"])
print(f"Spreadsheet/arithmetic verification: {len(items) - fails} passed, {fails} failed ({len(items)} variants)")
sys.exit(1 if fails else 0)
