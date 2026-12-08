"""Independent check of spreadsheet generators. Node instantiates 40 seeds of every generator that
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
console.log(JSON.stringify(out));
'''
items = json.loads(subprocess.run(["node", "--input-type=module", "-e", DUMP], capture_output=True, text=True, check=True).stdout)

FACTORS = {("kg", "g"): 1000, ("m", "cm"): 100, ("km", "m"): 1000, ("hr", "mn"): 60, ("day", "hr"): 24, ("yd", "ft"): 3, ("ft", "in"): 12}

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
    raise ValueError(fn)

fails = 0
for it in items:
    got = compute(it["spec"])
    ok = (abs(float(got) - float(it["answer"])) < 1e-9) if isinstance(got, (int, float)) else got == it["answer"]
    if not ok: fails += 1; print("FAIL", it["id"], "python", got, "stored", it["answer"])
print(f"Spreadsheet generator verification: {len(items) - fails} passed, {fails} failed ({len(items)} variants)")
sys.exit(1 if fails else 0)
