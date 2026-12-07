import { test } from "node:test";
import assert from "node:assert/strict";
import { conceptState, annotate, STATUS, allConceptStates } from "../../src/engine/model.js";
import { cfg, att } from "./helpers.js";

const st = (atts, today = "2026-12-20") => conceptState("c1", annotate(atts), cfg, today);

test("untested concept has no evidence", () => {
  assert.equal(st([]).status, STATUS.UNTESTED);
});

test("first correct attempt schedules review after 1 day", () => {
  const s = st([att({ day: "2026-12-01" })], "2026-12-01");
  assert.equal(s.dueDay, "2026-12-02");
  assert.equal(s.isDue, false);
  assert.equal(st([att({ day: "2026-12-01" })], "2026-12-02").isDue, true);
});

test("successful due reviews walk the 1,3,7,14,30 ladder", () => {
  const a = [att({ day: "2026-12-01" }), att({ day: "2026-12-02" }), att({ day: "2026-12-05" }), att({ day: "2026-12-12" })];
  const s = st(a, "2026-12-12");
  assert.equal(s.step, 3);
  assert.equal(s.dueDay, "2026-12-26");
  assert.equal(s.delayedRetrieval, true);
});

test("early (not due) correct practice does not lengthen the interval", () => {
  const s = st([att({ day: "2026-12-01" }), att({ day: "2026-12-01", sessionId: "x2" })], "2026-12-01");
  assert.equal(s.step, 0);
  assert.equal(s.dueDay, "2026-12-02");
  assert.equal(s.delayedRetrieval, false);
});

test("incorrect answer shortens interval to 1 day and steps back", () => {
  const a = [att({ day: "2026-12-01" }), att({ day: "2026-12-02" }), att({ day: "2026-12-05", correct: false })];
  const s = st(a, "2026-12-05");
  assert.equal(s.step, 0);
  assert.equal(s.dueDay, "2026-12-06");
});

test("assisted (hint) correct answer shortens interval and is not mastery evidence", () => {
  const a = [att({ day: "2026-12-01" }), att({ day: "2026-12-02", assisted: true })];
  const s = st(a, "2026-12-02");
  assert.equal(s.step, 0);
  assert.equal(s.distinctVariants, 1);
  assert.equal(s.delayedRetrieval, false);
});

test("same-session retries do not count (duplicate protection)", () => {
  const a = [att({ itemId: "q1", correct: false }), att({ itemId: "q1", correct: true }), att({ itemId: "q1", correct: true })];
  const ann = annotate(a);
  assert.deepEqual(ann.map(x => x.counting), [true, false, false]);
  assert.equal(st(a).accuracy, 0);
});

test("memorizing one question across many days never produces mastery", () => {
  const a = [];
  for (let d = 1; d <= 28; d++) a.push(att({ itemId: "same", day: `2026-12-${String(d).padStart(2, "0")}`, role: d % 2 ? "transfer" : "practice" }));
  const s = st(a, "2026-12-28");
  assert.equal(s.distinctVariants, 1);
  assert.notEqual(s.status, STATUS.MASTERED);
  assert.ok(s.missing.some(m => m.includes("new variant")));
});

function masteryRun() {
  return [
    att({ itemId: "a", day: "2026-12-01" }), att({ itemId: "b", day: "2026-12-01" }), att({ itemId: "c", day: "2026-12-01" }),
    att({ itemId: "d", day: "2026-12-02" }), att({ itemId: "e", day: "2026-12-02", role: "transfer" })
  ];
}

test("mastery gate: 5 variants, 2 days, >=80%, delayed retrieval, transfer", () => {
  const s = st(masteryRun(), "2026-12-02");
  assert.equal(s.status, STATUS.MASTERED, JSON.stringify(s.missing));
});

test("gate fails without a transfer item", () => {
  const a = masteryRun(); a[4].role = "practice";
  assert.notEqual(st(a, "2026-12-02").status, STATUS.MASTERED);
});

test("gate fails if all evidence is on one day", () => {
  const a = masteryRun().map(x => ({ ...x, day: "2026-12-01", sessionId: "s1" }));
  const s = st(a, "2026-12-01");
  assert.notEqual(s.status, STATUS.MASTERED);
  assert.ok(s.missing.some(m => m.includes("delayed")));
});

test("gate fails below 80% accuracy", () => {
  const a = masteryRun(); a.push(att({ itemId: "f", day: "2026-12-02", correct: false })); a.push(att({ itemId: "g", day: "2026-12-02", correct: false }));
  assert.notEqual(st(a, "2026-12-02").status, STATUS.MASTERED);
});

test("mastered concept becomes review-due, then lapses on a failed review", () => {
  const a = masteryRun();
  assert.equal(st(a, "2026-12-10").status, STATUS.REVIEW_DUE);
  a.push(att({ itemId: "h", day: "2026-12-10", correct: false }));
  const s = st(a, "2026-12-10");
  assert.equal(s.lapsed, true);
  assert.notEqual(s.status, STATUS.MASTERED);
});

test("boss (held-out) attempts never count toward practice mastery", () => {
  const a = masteryRun().map(x => ({ ...x, mode: "boss", role: "assessment" }));
  assert.equal(st(a, "2026-12-02").status, STATUS.UNTESTED);
});

test("clock moved backwards does not crash and keeps state", () => {
  const a = [att({ day: "2026-12-05" }), att({ day: "2026-12-01" })];
  const s = st(a, "2026-11-01");
  assert.ok(s.dueDay);
  assert.equal(s.isDue, false);
});

test("allConceptStates isolates concepts", () => {
  const a = [att({ concept: "c1" }), att({ concept: "c2", correct: false })];
  const s = allConceptStates([{ id: "c1" }, { id: "c2" }, { id: "c3" }], a, cfg, "2026-12-01");
  assert.equal(s.c1.accuracy, 1); assert.equal(s.c2.accuracy, 0); assert.equal(s.c3.status, STATUS.UNTESTED);
});
