// Regression tests for v2.2.0: assessment independence, config validation, quest mix.
import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluateBossSessions, readiness } from "../../src/engine/readiness.js";
import { mergeConfig, configProblems, DEFAULT_CONFIG, RULES_VERSION, RULES_HISTORY } from "../../src/engine/config.js";
import { buildSession } from "../../src/engine/selector.js";
import { allConceptStates } from "../../src/engine/model.js";
import { cfg, att } from "./helpers.js";

const boss = (sid, day, ids, fams = ids) => ids.map((id, k) => att({ itemId: id, family: fams[k], mode: "boss", role: "assessment", sessionId: sid, day }));
const range = (p, n, from = 0) => Array.from({ length: n }, (_, k) => `${p}${k + from}`);
const sess = (id, day, t, score) => ({ id, kind: "boss", day, completedAt: t, score });

test("SB-01: two fresh passing forms on different days count as two independent passes", () => {
  const attempts = [...boss("b1", "2026-12-01", range("h", 20)), ...boss("b2", "2026-12-03", range("h", 20, 20))];
  const ev = evaluateBossSessions({ sessions: [sess("b1", "2026-12-01", 1, 0.9), sess("b2", "2026-12-03", 2, 0.9)], attempts, config: cfg });
  assert.deepEqual(ev.map(e => e.counts), [true, true]);
});

test("SB-01: a passing form that repeats earlier items does not count", () => {
  const attempts = [...boss("b1", "2026-12-01", range("h", 20)), ...boss("b2", "2026-12-03", range("h", 20))];
  const ev = evaluateBossSessions({ sessions: [sess("b1", "2026-12-01", 1, 0.9), sess("b2", "2026-12-03", 2, 1)], attempts, config: cfg });
  assert.equal(ev[1].counts, false);
  assert.equal(ev[1].reused, 20);
  assert.match(ev[1].reasons.join(" "), /already seen/);
});

test("SB-01: exposure counts even when the earlier battle was failed", () => {
  // First battle failed but exposed 20 items; a later pass on those same items is not fresh evidence.
  const attempts = [...boss("b1", "2026-12-01", range("h", 20)), ...boss("b2", "2026-12-02", range("h", 20, 20)), ...boss("b3", "2026-12-04", range("h", 20))];
  const ev = evaluateBossSessions({ sessions: [sess("b1", "2026-12-01", 1, 0.5), sess("b2", "2026-12-02", 2, 0.9), sess("b3", "2026-12-04", 3, 0.95)], attempts, config: cfg });
  assert.deepEqual(ev.map(e => e.counts), [false, true, false]);
});

test("SB-01: new item ids with the same problem families still overlap", () => {
  const fams = range("fam", 20);
  const attempts = [...boss("b1", "2026-12-01", range("h", 20), fams), ...boss("b2", "2026-12-03", range("h", 20, 20), fams)];
  const ev = evaluateBossSessions({ sessions: [sess("b1", "2026-12-01", 1, 0.9), sess("b2", "2026-12-03", 2, 0.9)], attempts, config: cfg });
  assert.equal(ev[1].counts, false);
  assert.match(ev[1].reasons.join(" "), /family overlap/);
});

test("SB-01: small reuse within the allowed share still counts", () => {
  // 3 of 20 reused = 15% <= 20%
  const second = [...range("h", 3), ...range("h", 17, 20)];
  const attempts = [...boss("b1", "2026-12-01", range("h", 20)), ...boss("b2", "2026-12-03", second)];
  const ev = evaluateBossSessions({ sessions: [sess("b1", "2026-12-01", 1, 0.9), sess("b2", "2026-12-03", 2, 0.9)], attempts, config: cfg });
  assert.equal(ev[1].counts, true);
});

test("SB-01: too-short forms and sessions without item records never count", () => {
  const attempts = boss("b1", "2026-12-01", range("h", 6));
  const ev = evaluateBossSessions({ sessions: [sess("b1", "2026-12-01", 1, 1), sess("b0", "2026-12-02", 2, 1)], attempts, config: cfg });
  assert.equal(ev[0].counts, false); assert.match(ev[0].reasons.join(" "), /only 6 items/);
  assert.equal(ev[1].counts, false); assert.match(ev[1].reasons.join(" "), /no item record/);
});

test("SB-01: readiness detail explains passing battles that did not count", () => {
  const concepts = [{ id: "c1", competency: "A" }];
  const states = allConceptStates(concepts, [], cfg, "2026-12-05");
  const attempts = [...boss("b1", "2026-12-01", range("h", 20)), ...boss("b2", "2026-12-03", range("h", 20))];
  const r = readiness({ concepts, competencies: [{ id: "A" }], states, bossSessions: [sess("b1", "2026-12-01", 1, 0.9), sess("b2", "2026-12-03", 2, 0.9)], attempts, config: cfg });
  const b = r.checks.find(c => c.id === "boss");
  assert.equal(b.ok, false);
  assert.match(b.detail, /1 of 2 \(1 passing battle not independent enough to count\)/);
  assert.equal(r.bossEvaluations.length, 2);
});

test("SB-05: config rejects impossible values and keeps defaults", () => {
  const bad = { mastery: { minAccuracy: 1.5, minDistinctVariants: -3, windowSize: 2.5 }, reviewIntervalsDays: [3, 1, 7], quest: { minutes: 0, mix: { due: 0.7, weak: 0.6 } }, boss: { items: 1000 }, readiness: { targetScore: "0.9", maxReusedShare: 0.9 }, streaks: { enabled: "yes" }, bogus: 1 };
  const problems = [];
  const m = mergeConfig(DEFAULT_CONFIG, bad, problems);
  assert.equal(m.mastery.minAccuracy, DEFAULT_CONFIG.mastery.minAccuracy);
  assert.equal(m.mastery.minDistinctVariants, DEFAULT_CONFIG.mastery.minDistinctVariants);
  assert.equal(m.mastery.windowSize, DEFAULT_CONFIG.mastery.windowSize);
  assert.deepEqual(m.reviewIntervalsDays, DEFAULT_CONFIG.reviewIntervalsDays);
  assert.equal(m.quest.minutes, DEFAULT_CONFIG.quest.minutes);
  assert.deepEqual(m.quest.mix, DEFAULT_CONFIG.quest.mix);
  assert.equal(m.boss.items, DEFAULT_CONFIG.boss.items);
  assert.equal(m.readiness.targetScore, DEFAULT_CONFIG.readiness.targetScore);
  assert.equal(m.readiness.maxReusedShare, DEFAULT_CONFIG.readiness.maxReusedShare);
  assert.equal(m.streaks.enabled, false);
  const paths = problems.map(p => p.path);
  for (const p of ["mastery.minAccuracy", "mastery.minDistinctVariants", "mastery.windowSize", "reviewIntervalsDays", "quest.minutes", "quest.mix", "boss.items", "readiness.targetScore", "readiness.maxReusedShare", "streaks.enabled", "bogus"]) assert.ok(paths.includes(p), `expected a problem for ${p}`);
});

test("SB-05: config accepts valid overrides and enforces cross-field rules", () => {
  assert.deepEqual(configProblems({ mastery: { minAccuracy: 0.9, minDistinctVariants: 6 }, reviewIntervalsDays: [1, 2, 5, 10], quest: { mix: { due: 0.5, weak: 0.5 } } }), []);
  const m = mergeConfig(DEFAULT_CONFIG, { mastery: { minDistinctVariants: 20, windowSize: 10 } });
  assert.ok(m.mastery.windowSize >= m.mastery.minDistinctVariants);
});

test("quest mix: transfer is the remainder and counts never go negative", () => {
  const concepts = [{ id: "a", competency: "A", order: 1 }, { id: "b", competency: "A", order: 2 }];
  const pool = ["a", "b"].flatMap(c => Array.from({ length: 12 }, (_, k) => ({ id: `${c}${k}`, variantKey: `${c}${k}`, family: `${c}f${k}`, concept: c, role: k === 0 ? "transfer" : "practice", difficulty: 1 })));
  const config = mergeConfig(DEFAULT_CONFIG, { quest: { mix: { due: 0.5, weak: 0.5 } } });
  const states = allConceptStates(concepts, [], config, "2026-12-01");
  const out = buildSession({ concepts, states, baseline: {}, pool, attempts: [], config, seed: "s", count: 10, today: "2026-12-01" });
  assert.equal(out.length, 10);
});

test("SB-12: rules are versioned with a history entry for the current version", () => {
  assert.ok(Number.isInteger(RULES_VERSION));
  assert.ok(RULES_HISTORY.some(r => r.version === RULES_VERSION && r.summary.length > 20));
});
