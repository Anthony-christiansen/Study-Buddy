import { test } from "node:test";
import assert from "node:assert/strict";
import { deriveXp, totalXp, levelFor } from "../../src/engine/xp.js";
import { buildSession, rankConcepts, buildBossForm, interleave } from "../../src/engine/selector.js";
import { allConceptStates, STATUS } from "../../src/engine/model.js";
import { checkAnswer, scoreAssessment } from "../../src/engine/scoring.js";
import { readiness } from "../../src/engine/readiness.js";
import { streak, stats, unlocked } from "../../src/engine/achievements.js";
import { rng, shuffle } from "../../src/engine/rng.js";
import { mergeConfig, DEFAULT_CONFIG } from "../../src/engine/config.js";
import { cfg, att } from "./helpers.js";

test("XP: no farming the same item repeatedly", () => {
  const a = [];
  for (let d = 1; d <= 10; d++) for (let k = 0; k < 5; k++) a.push(att({ itemId: "same", day: `2026-12-${String(d).padStart(2, "0")}`, sessionId: `s${d}-${k}` }));
  const xp = totalXp(deriveXp(a, [], cfg));
  // one new-variant award + at most one due-review award per counting day
  assert.ok(xp <= 10 + 15 * 9, `xp ${xp}`);
  assert.ok(xp > 0);
});

test("XP: one award per family per session and session cap", () => {
  const a = [];
  for (let i = 0; i < 100; i++) a.push(att({ itemId: `i${i}`, family: `f${i}`, sessionId: "big" }));
  assert.equal(totalXp(deriveXp(a, [], cfg)), cfg.xp.maxPerSession);
  const b = [att({ itemId: "x1", family: "F", sessionId: "s" }), att({ itemId: "x2", family: "F", sessionId: "s" })];
  assert.equal(totalXp(deriveXp(b, [], cfg)), 10);
});

test("XP: wrong and assisted answers earn nothing; recovery earns small credit", () => {
  assert.equal(totalXp(deriveXp([att({ correct: false }), att({ assisted: true })], [], cfg)), 0);
  const r = [att({ itemId: "p", family: "F", correct: false, sessionId: "s1" }), att({ itemId: "q", family: "F", sessionId: "s2", day: "2026-12-02" })];
  const l = deriveXp(r, [], cfg);
  assert.ok(l.some(e => e.reason === "Misconception corrected"));
});

test("XP never affects mastery: mastery derived without ledger", () => {
  const s = allConceptStates([{ id: "c1" }], [att({})], cfg, "2026-12-01");
  assert.equal(s.c1.status, STATUS.DEVELOPING);
});

test("levels", () => {
  assert.equal(levelFor(0).level, 1);
  assert.equal(levelFor(99).level, 1);
  assert.equal(levelFor(100).level, 2);
  assert.equal(levelFor(300).level, 3);
});

const concepts = [
  { id: "weak", competency: "A", order: 1, title: "Weak" },
  { id: "strongdue", competency: "B", order: 2, title: "Strong due" },
  { id: "untested", competency: "A", order: 3, title: "Untested" }
];
function poolFor(ids, per = 6) {
  const p = [];
  for (const c of ids) for (let i = 0; i < per; i++) p.push({ id: `${c}.${i}`, variantKey: `${c}.${i}`, family: `${c}.f${i}`, concept: c, role: i === per - 1 ? "transfer" : "practice" });
  return p;
}

test("weak, due and untested concepts all appear in a quest", () => {
  const a = [
    att({ concept: "weak", itemId: "weak.0", correct: false, day: "2026-12-01" }), att({ concept: "weak", itemId: "weak.1", correct: false, day: "2026-12-01" }),
    att({ concept: "strongdue", itemId: "strongdue.0", day: "2026-12-01" }), att({ concept: "strongdue", itemId: "strongdue.1", day: "2026-12-01" })
  ];
  const states = allConceptStates(concepts, a, cfg, "2026-12-03");
  assert.equal(states.strongdue.isDue, true);
  const s = buildSession({ concepts, states, baseline: {}, pool: poolFor(concepts.map(c => c.id)), attempts: a, config: cfg, seed: "x", count: 10, today: "2026-12-03" });
  const cs = new Set(s.map(x => x.item.concept));
  assert.ok(cs.has("weak") && cs.has("strongdue") && cs.has("untested"), [...cs].join());
  assert.equal(new Set(s.map(x => x.item.family)).size, s.length, "no family twice in one session");
});

test("baseline weak competency ranks above strong", () => {
  const states = allConceptStates(concepts, [], cfg, "2026-12-01");
  const r = rankConcepts(concepts, states, { A: "strong", B: "weak" }, cfg);
  assert.equal(r[0].concept.id, "strongdue");
});

test("session building is deterministic per seed", () => {
  const states = allConceptStates(concepts, [], cfg, "2026-12-01");
  const args = { concepts, states, baseline: {}, pool: poolFor(concepts.map(c => c.id)), attempts: [], config: cfg, count: 8, today: "2026-12-01" };
  const a = buildSession({ ...args, seed: 42 }).map(x => x.item.id);
  const b = buildSession({ ...args, seed: 42 }).map(x => x.item.id);
  assert.deepEqual(a, b);
});

test("interleave avoids back-to-back concepts when possible", () => {
  const list = ["a", "a", "a", "b", "b", "b"].map((c, i) => ({ item: { concept: c, id: i } }));
  const out = interleave(list, rng(1));
  for (let i = 1; i < out.length; i++) assert.notEqual(out[i].item.concept, out[i - 1].item.concept);
});

test("boss form is stratified and prefers unseen held-out items", () => {
  const bank = poolFor(["x", "y", "z"], 8).map(i => ({ ...i, id: `h.${i.id}` }));
  const f1 = buildBossForm(bank, [], 12, "s1");
  assert.equal(f1.items.length, 12);
  assert.equal(new Set(f1.items.map(i => i.concept)).size, 3);
  const seen = f1.items.map(i => att({ itemId: i.id, mode: "boss", role: "assessment", concept: i.concept }));
  const f2 = buildBossForm(bank, seen, 12, "s2");
  assert.equal(f2.reused, 0);
  assert.equal(f2.items.filter(i => f1.items.some(j => j.id === i.id)).length, 0);
});

test("boss form uses every unseen item before reusing any, even when concepts are uneven", () => {
  // concept x has 2 items, y has 6: after a form that used both x items, unseen y items must fill first.
  const bank = [...poolFor(["x"], 2), ...poolFor(["y"], 6)].map(i => ({ ...i, id: `h.${i.concept}.${i.id}` }));
  const seen = bank.filter(i => i.concept === "x").map(i => att({ itemId: i.id, mode: "boss", role: "assessment", concept: i.concept }));
  const f = buildBossForm(bank, seen, 6, "s3");
  assert.equal(f.reused, 0);
  const g = buildBossForm(bank, seen, 8, "s4");
  assert.equal(g.reused, 2);
});

test("scoring: mc, multi, numeric, text", () => {
  const mc = { type: "mc", options: [{ id: "a" }, { id: "b", correct: true }] };
  assert.equal(checkAnswer(mc, "b"), true); assert.equal(checkAnswer(mc, "a"), false); assert.equal(checkAnswer(mc, undefined), false);
  const multi = { type: "multi", options: [{ id: "a", correct: true }, { id: "b" }, { id: "c", correct: true }] };
  assert.equal(checkAnswer(multi, ["c", "a"]), true); assert.equal(checkAnswer(multi, ["a"]), false); assert.equal(checkAnswer(multi, ["a", "b", "c"]), false);
  const num = { type: "numeric", answer: 12.5, tolerance: 0.01 };
  assert.equal(checkAnswer(num, "12.5"), true); assert.equal(checkAnswer(num, "$12.50"), true); assert.equal(checkAnswer(num, "12"), false); assert.equal(checkAnswer(num, "abc"), false); assert.equal(checkAnswer(num, ""), false);
  const txt = { type: "text", answer: "group_by", accept: ["group_by", "group_by()"] };
  assert.equal(checkAnswer(txt, "  GROUP_BY() "), true); assert.equal(checkAnswer(txt, "summarize"), false);
});

test("assessment scoring: unanswered counts wrong; per-concept breakdown", () => {
  const items = [{ id: "1", concept: "a", type: "numeric", answer: 1 }, { id: "2", concept: "a", type: "numeric", answer: 2 }, { id: "3", concept: "b", type: "numeric", answer: 3 }];
  const r = scoreAssessment(items, { 1: "1", 3: "4" });
  assert.equal(r.correct, 1); assert.equal(r.total, 3); assert.equal(r.byConcept.a.correct, 1); assert.equal(r.byConcept.b.total, 1);
});

test("readiness requires two passes on separate days and full coverage", () => {
  const comps = [{ id: "A" }, { id: "B" }];
  const states = allConceptStates(concepts, [], cfg, "2026-12-01");
  const form = (sid, day, prefix) => Array.from({ length: 20 }, (_, k) => att({ itemId: `${prefix}${k}`, family: `${prefix}${k}`, mode: "boss", role: "assessment", sessionId: sid, day }));
  const attempts = [...form("b1", "2026-12-01", "x"), ...form("b2", "2026-12-01", "y")];
  const r = readiness({ concepts, competencies: comps, states, bossSessions: [{ id: "b1", kind: "boss", completedAt: 1, score: 0.9, day: "2026-12-01" }, { id: "b2", kind: "boss", completedAt: 2, score: 0.95, day: "2026-12-01" }], attempts, config: cfg, contentProvisional: true });
  assert.equal(r.ready, false);
  assert.equal(r.passes, 1, "second pass on the same day does not count");
  assert.ok(r.limitations.length >= 2);
});

test("streak with grace day and optional nature", () => {
  const a = ["2026-12-01", "2026-12-02", "2026-12-04", "2026-12-05"].map(day => att({ day }));
  assert.equal(streak(a, "2026-12-05", 1).current, 4);
  assert.equal(streak(a, "2026-12-05", 0).current, 2);
  assert.equal(streak([], "2026-12-05").current, 0);
});

test("achievements unlock from evidence, not clicks", () => {
  const s = stats({ attempts: [], sessions: [], states: allConceptStates(concepts, [], cfg, "2026-12-01"), concepts, competencies: [{ id: "A" }], baseline: { levels: {} }, readinessResult: null, ledger: [] });
  assert.deepEqual(unlocked(s), []);
});

test("seeded shuffle is reproducible and a permutation", () => {
  const a = shuffle([1, 2, 3, 4, 5, 6], rng("k")), b = shuffle([1, 2, 3, 4, 5, 6], rng("k"));
  assert.deepEqual(a, b); assert.deepEqual([...a].sort(), [1, 2, 3, 4, 5, 6]);
});

test("config merge ignores unknown keys and invalid values", () => {
  const m = mergeConfig(DEFAULT_CONFIG, { readiness: { targetScore: 0.9 }, bogus: 1, reviewIntervalsDays: [1, -2], mastery: { minAccuracy: "x" } });
  assert.equal(m.readiness.targetScore, 0.9);
  assert.equal(m.bogus, undefined);
  assert.deepEqual(m.reviewIntervalsDays, DEFAULT_CONFIG.reviewIntervalsDays);
  assert.equal(m.mastery.minAccuracy, 0.8);
});
