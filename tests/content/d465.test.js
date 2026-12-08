// Content-quality and integrity checks for the D465 module.
import { test } from "node:test";
import assert from "node:assert/strict";
import course from "../../courses/d465/course.js";
import practice from "../../courses/d465/practice.js";
import heldout from "../../courses/d465/assessment.js";
import gens, { instantiate } from "../../courses/d465/generators.js";
import labs from "../../courses/d465/labs.js";
import { normalizeItem } from "../../src/core/content.js";
import { checkAnswer } from "../../src/engine/scoring.js";

const conceptIds = new Set(course.concepts.map(c => c.id));
const compIds = new Set(course.competencies.map(c => c.id));
const all = [...practice, ...heldout];
const FORMATS = new Set(["concept-check", "scenario", "code-interpretation", "debugging", "output-prediction", "applied", "free-recall", "code-writing"]);

test("manifest integrity", () => {
  assert.equal(course.provisional, true, "D465 must stay flagged provisional while official weights and passing score are unknown");
  for (const c of course.concepts) {
    assert.ok(compIds.has(c.competency), c.id);
    assert.ok(c.summary && c.keyPoints.length >= 3 && c.worked?.steps?.length && c.pitfalls?.length, `study card incomplete: ${c.id}`);
  }
  assert.equal(new Set(course.concepts.map(c => c.id)).size, course.concepts.length);
});

test("every item: unique id, valid concept, difficulty, format, source, explanation", () => {
  const ids = new Set();
  for (const it of all) {
    assert.ok(!ids.has(it.id), `duplicate id ${it.id}`); ids.add(it.id);
    assert.ok(conceptIds.has(it.concept), `${it.id} concept`);
    assert.ok([1, 2, 3].includes(it.difficulty), `${it.id} difficulty`);
    assert.ok(FORMATS.has(it.format), `${it.id} format ${it.format}`);
    assert.ok(course.sources[it.source], `${it.id} source ${it.source}`);
    assert.ok(it.explanation && it.explanation.length > 15, `${it.id} explanation`);
    assert.ok(it.family, `${it.id} family`);
    assert.ok(["mc", "multi", "numeric", "text"].includes(it.type), `${it.id} type`);
  }
});

test("choice items: every option explained; mc exactly one key; multi 2+ keys; no all/none-of-the-above", () => {
  for (const it of all.filter(i => i.type === "mc" || i.type === "multi")) {
    const keys = it.options.filter(o => o[1]).length;
    if (it.type === "mc") assert.equal(keys, 1, it.id); else assert.ok(keys >= 2 && keys < it.options.length, it.id);
    assert.ok(it.options.length >= 4, `${it.id} needs 4+ options`);
    for (const o of it.options) {
      assert.ok(o[2] && o[2].length > 5, `${it.id} option rationale missing: ${o[0]}`);
      assert.ok(!/^(all|none) of the above/i.test(o[0]), `${it.id} uses all/none of the above`);
    }
    assert.equal(new Set(it.options.map(o => o[0])).size, it.options.length, `${it.id} duplicate options`);
  }
});

test("answer keys are not predictable by length", () => {
  const mcs = all.filter(i => i.type === "mc" && !i.options.every(o => /^[\d.\s"']+$/.test(o[0])));
  const keyLen = i => i.options.find(o => o[1])[0].length;
  const maxDistractor = i => Math.max(...i.options.filter(o => !o[1]).map(o => o[0].length));
  // (1) the key must not stand out: >= 25% longer than every distractor
  const standout = mcs.filter(i => keyLen(i) >= 1.25 * maxDistractor(i));
  assert.ok(standout.length / mcs.length <= 0.05, `key stands out by length in: ${standout.map(i => i.id).join(", ")}`);
  // (2) the key should not be the longest option much more often than chance (~25% for 4 options)
  const longest = mcs.filter(i => keyLen(i) > maxDistractor(i));
  assert.ok(longest.length / mcs.length <= 0.35, `key is the longest option in ${(100 * longest.length / mcs.length).toFixed(0)}% of MC items`);
  // (3) the key should also be the shortest option in a meaningful share of items
  const shortest = mcs.filter(i => keyLen(i) < Math.min(...i.options.filter(o => !o[1]).map(o => o[0].length)));
  assert.ok(shortest.length >= 3, `key is never the shortest option (${shortest.length})`);
});

test("answer position is not predictable: display order shuffles deterministically per seed", () => {
  const counts = [0, 0, 0, 0];
  for (const it of all.filter(i => i.type === "mc" && i.options.length === 4)) {
    for (let s = 0; s < 5; s++) counts[normalizeItem(it, course, `seed${s}`).display.findIndex(o => o.correct)]++;
  }
  const total = counts.reduce((a, b) => a + b, 0);
  for (const c of counts) assert.ok(c / total > 0.15 && c / total < 0.35, `position distribution skewed: ${counts}`);
  const a = normalizeItem(practice[0], course, "x").display.map(o => o.id), b = normalizeItem(practice[0], course, "x").display.map(o => o.id);
  assert.deepEqual(a, b);
});

test("held-out bank is disjoint from practice (ids, families, stems)", () => {
  const pIds = new Set(practice.map(i => i.id)), pFam = new Set(practice.map(i => i.family)), pStem = new Set(practice.map(i => i.stem + "|" + (i.code || "")));
  for (const h of heldout) {
    assert.ok(!pIds.has(h.id) && !pFam.has(h.family) && !pStem.has(h.stem + "|" + (h.code || "")), h.id);
    assert.equal(h.role, "assessment");
  }
  assert.ok(practice.every(p => p.role !== "assessment"));
});

test("coverage: every concept has >=5 practice items or generator support, a transfer item, and held-out items", () => {
  for (const c of course.concepts) {
    const p = practice.filter(i => i.concept === c.id), g = gens.filter(x => x.concept === c.id), h = heldout.filter(i => i.concept === c.id);
    assert.ok(p.length + (g.length ? 10 : 0) >= 5, `${c.id}: ${p.length} practice`);
    assert.ok(p.some(i => i.role === "transfer") || labs.some(l => l.concept === c.id), `${c.id}: no transfer item`);
    assert.ok(h.length >= 2, `${c.id}: ${h.length} held-out`);
  }
  assert.ok(heldout.length >= 40, `held-out bank only ${heldout.length}`);
});

test("stored keys pass their own checker (numeric/text)", () => {
  for (const it of all) {
    if (it.type === "numeric") assert.ok(checkAnswer(it, String(it.answer)), it.id);
    if (it.type === "text") assert.ok(checkAnswer(it, it.answer), it.id);
  }
});

test("generators: deterministic, independent variants, valid keys", () => {
  for (const g of gens) {
    const a = instantiate(g, "s1"), b = instantiate(g, "s1");
    assert.deepEqual(a, b, `${g.id} not deterministic`);
    const answers = new Set();
    for (let s = 0; s < 30; s++) {
      const it = instantiate(g, `k${s}`);
      assert.ok(conceptIds.has(it.concept) && course.sources[it.source], g.id);
      if (it.type === "numeric") { assert.ok(Number.isFinite(it.answer), `${it.id} answer`); assert.ok(checkAnswer(it, String(it.answer))); }
      if (it.type === "mc") assert.equal(it.options.filter(o => o[1]).length, 1);
      answers.add(JSON.stringify([it.stem, it.code, it.answer]));
    }
    assert.ok(answers.size >= 20, `${g.id} produced only ${answers.size} distinct variants in 30 seeds`);
  }
});

test("SQL generators and authored SQL items agree with a real SQL engine (SQLite)", async () => {
  const sqlite = await import("node:sqlite");
  const cases = [];
  for (const g of gens) for (let s = 0; s < 25; s++) cases.push(instantiate(g, `sql${s}`));
  cases.push(...all);
  let n = 0;
  for (const it of cases) {
    if (!it.sqlCheck) continue;
    const db = new sqlite.DatabaseSync(":memory:");
    db.exec(it.sqlCheck.create); db.exec(it.sqlCheck.insert);
    const v = Object.values(db.prepare(it.sqlCheck.query).get())[0];
    const key = it.sqlCheck.expect ?? it.answer;
    assert.equal(String(v), String(key), `${it.id}: sqlite=${v} key=${key}`);
    db.close(); n++;
  }
  assert.ok(n >= 130, `only ${n} SQL checks ran`);
});

test("code-writing and free-recall items are text items with accepted answers", () => {
  for (const it of all.filter(i => i.format === "code-writing" || i.format === "free-recall")) {
    assert.equal(it.type, "text", it.id);
    for (const a of it.accept || [it.answer]) assert.ok(checkAnswer(it, a), `${it.id} rejects its own accepted answer ${a}`);
  }
});

test("labs are well-formed", () => {
  for (const l of labs) {
    assert.ok(conceptIds.has(l.concept) && l.prompt && l.setup && l.starter && l.solution && l.check && l.hint, l.id);
    assert.ok(!/system\(|file\.remove|unlink|download\.file/.test(l.check + l.setup), `${l.id} unsafe R`);
  }
});
