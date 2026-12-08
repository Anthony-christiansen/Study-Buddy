import test from "node:test";
import assert from "node:assert/strict";
import { annotate, conceptState, allConceptStates } from "../../src/engine/model.js";
import { earliestMasteryDay, studyPlan, dailySummary, misconceptionJournal } from "../../src/engine/plan.js";
import { targetDifficulty, pickItem } from "../../src/engine/selector.js";
import { att, cfg } from "./helpers.js";

const st = (a, today) => conceptState("c1", annotate(a), cfg, today);
const concepts = [{ id: "c1", order: 1, competency: "K" }, { id: "c2", order: 2, competency: "K" }];

test("earliest mastery: untouched concept needs today plus the first review interval", () => {
  assert.equal(earliestMasteryDay(st([], "2026-12-10"), cfg, "2026-12-10"), "2026-12-11");
});

test("earliest mastery: studied today -> review tomorrow at the earliest", () => {
  const a = [att({ itemId: "p1", day: "2026-12-10" })];
  assert.equal(earliestMasteryDay(st(a, "2026-12-10"), cfg, "2026-12-10"), "2026-12-11");
});

test("earliest mastery: a review already due today can finish today", () => {
  const a = ["p1", "p2", "p3"].map(i => att({ itemId: i, day: "2026-12-09" })).concat(att({ itemId: "t1", role: "transfer", day: "2026-12-09" }));
  assert.equal(earliestMasteryDay(st(a, "2026-12-10"), cfg, "2026-12-10"), "2026-12-10");
});

test("plan: an exam date before the earliest ready day is flagged; studying harder can't compress it", () => {
  const states = allConceptStates(concepts, [], cfg, "2026-12-10");
  const p = studyPlan({ concepts, states, config: cfg, today: "2026-12-10", examDate: "2026-12-12" });
  // mastery 12-11, boss 12-12, second boss 12-13
  assert.equal(p.earliestReady, "2026-12-13");
  assert.equal(p.fits, false);
  assert.match(p.warnings.join(" "), /cannot shorten/);
  assert.equal(p.variantsNeeded, 10);
});

test("plan: a distant exam fits and gives a daily item floor", () => {
  const states = allConceptStates(concepts, [], cfg, "2026-12-10");
  const p = studyPlan({ concepts, states, config: cfg, today: "2026-12-10", examDate: "2027-01-09" });
  assert.equal(p.fits, true);
  assert.equal(p.daysLeft, 30);
  assert.ok(p.itemsPerDay >= 1);
});

test("plan: warns when the held-out bank cannot supply enough fresh battles", () => {
  const states = allConceptStates(concepts, [], cfg, "2026-12-10");
  const p = studyPlan({ concepts, states, config: cfg, today: "2026-12-10", freshBossForms: 1 });
  assert.match(p.warnings.join(" "), /unseen held-out items for 1/);
});

test("daily summary counts first attempts today only", () => {
  const a = [att({ itemId: "p1", day: "2026-12-09" }), att({ itemId: "p2", day: "2026-12-10", sessionId: "x" }), att({ itemId: "p2", day: "2026-12-10", sessionId: "x" }), att({ itemId: "p3", day: "2026-12-10", correct: false })];
  const sToday = allConceptStates(concepts, a, cfg, "2026-12-10");
  const sBefore = allConceptStates(concepts, a.filter(x => x.day < "2026-12-10"), cfg, "2026-12-10");
  const d = dailySummary({ concepts, attempts: a, statesToday: sToday, statesBefore: sBefore, today: "2026-12-10" });
  assert.equal(d.answered, 2);
  assert.equal(d.correct, 1);
});

test("journal: misses are open until a later-day success on the same family", () => {
  const miss = att({ itemId: "p1", family: "fA", correct: false, confidence: 3, day: "2026-12-01" });
  let j = misconceptionJournal({ attempts: [miss], notes: [{ attemptId: miss.id, text: "mixed up WHERE/HAVING" }] });
  assert.equal(j.length, 1); assert.equal(j[0].resolved, false); assert.equal(j[0].confident, true); assert.equal(j[0].note, "mixed up WHERE/HAVING");
  const sameDay = att({ itemId: "p2", family: "fA", day: "2026-12-01", sessionId: "other" });
  assert.equal(misconceptionJournal({ attempts: [miss, sameDay] })[0].resolved, false, "same-day fix is not retention");
  const later = att({ itemId: "p2", family: "fA", day: "2026-12-03" });
  j = misconceptionJournal({ attempts: [miss, later] });
  assert.equal(j[0].resolved, true); assert.equal(j[0].resolvedBy, "family");
  const hinted = att({ itemId: "p3", family: "fA", day: "2026-12-03", assisted: true });
  assert.equal(misconceptionJournal({ attempts: [miss, hinted] })[0].resolved, false, "hinted success does not resolve");
  assert.equal(misconceptionJournal({ attempts: [miss], resolvedIds: [miss.id] })[0].resolvedBy, "marked");
});

test("adaptive difficulty: weak concepts get easier items, solid ones harder", () => {
  assert.equal(targetDifficulty({ status: "weak" }), 1);
  assert.equal(targetDifficulty({ status: "mastered" }), 3);
  assert.equal(targetDifficulty({ status: "developing", accuracy: 0.5 }), 2);
  const pool = [1, 2, 3].map(d => ({ concept: "c1", family: `f${d}`, variantKey: `v${d}`, difficulty: d }));
  const ctx = () => ({ usedFamilies: new Set(), seenVariants: new Set(), recentCorrect: new Set() });
  let r = 0; const rand = () => (r = (r + 0.37) % 1);
  for (let i = 0; i < 20; i++) {
    assert.equal(pickItem(pool, "c1", ctx(), rand, { targetDifficulty: 1 }).difficulty, 1);
    assert.equal(pickItem(pool, "c1", ctx(), rand, { targetDifficulty: 3 }).difficulty, 3);
  }
  // freshness still dominates: an unseen hard item beats a seen easy one for a weak concept
  const c = ctx(); c.seenVariants.add("v1");
  assert.notEqual(pickItem(pool, "c1", c, rand, { targetDifficulty: 1 }).variantKey, "v1");
});

test("plan: the estimate respects a realistic daily pace, not just the rules floor", () => {
  const many = Array.from({ length: 20 }, (_, i) => ({ id: `k${i}`, order: i, competency: "K" }));
  const states = allConceptStates(many, [], cfg, "2026-12-10");
  const fast = studyPlan({ concepts: many, states, config: cfg, today: "2026-12-10" });
  const paced = studyPlan({ concepts: many, states, config: cfg, today: "2026-12-10", dailyItems: 10 });
  assert.equal(fast.earliestReady, "2026-12-13");
  // 100 new questions at 10/day = 10 days, then a 1-day review, then two separate-day battles
  assert.equal(paced.paceDays, 10);
  assert.equal(paced.earliestReady, "2026-12-23");
});
