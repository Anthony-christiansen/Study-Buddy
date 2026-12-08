// v2.2.0 audit: mastery and scheduling edge cases (SB-02/SB-03 follow-up).
import test from "node:test";
import assert from "node:assert/strict";
import { annotate, conceptState, STATUS } from "../../src/engine/model.js";
import { att, cfg } from "./helpers.js";

const state = (attempts, today = "2026-12-20", config = cfg) => conceptState("c1", annotate(attempts), config, today);
// A complete, legitimate path to mastery: 5 new variants over 2 days incl. a transfer and a delayed review.
const masteryPath = () => [
  att({ itemId: "p1", day: "2026-12-01" }), att({ itemId: "p2", day: "2026-12-01" }), att({ itemId: "p3", day: "2026-12-01" }),
  att({ itemId: "t1", role: "transfer", day: "2026-12-01" }),
  att({ itemId: "p4", day: "2026-12-02" }), att({ itemId: "p5", day: "2026-12-02" })
];

test("legitimate path reaches mastery", () => {
  const s = state(masteryPath(), "2026-12-02");
  assert.equal(s.status, STATUS.MASTERED, s.missing.join("; "));
  assert.ok(s.delayedRetrieval && s.transferPassed);
});

test("sparse evidence: one correct answer is developing, not mastered", () => {
  const s = state([att({ itemId: "p1" })]);
  assert.equal(s.status, STATUS.DEVELOPING);
  assert.ok(s.missing.length >= 3);
});

test("sparse evidence: a single miss is weak, an untouched concept is untested", () => {
  assert.equal(state([att({ itemId: "p1", correct: false })]).status, STATUS.WEAK);
  assert.equal(state([]).status, STATUS.UNTESTED);
});

test("assisted answers never count as evidence, however many", () => {
  const a = Array.from({ length: 30 }, (_, i) => att({ itemId: `x${i}`, assisted: true, role: i % 5 ? "practice" : "transfer", day: `2026-12-${String(1 + (i % 9)).padStart(2, "0")}` }));
  const s = state(a);
  assert.equal(s.distinctVariants, 0);
  assert.notEqual(s.status, STATUS.MASTERED);
  assert.equal(s.transferPassed, false);
});

test("repeated variant across sessions and days counts once", () => {
  const a = ["2026-12-01", "2026-12-02", "2026-12-04", "2026-12-08", "2026-12-15"].flatMap(day =>
    [att({ itemId: "same", day, sessionId: `${day}-a` }), att({ itemId: "same", day, sessionId: `${day}-b` })]);
  const s = state(a);
  assert.equal(s.distinctVariants, 1);
  assert.equal(s.distinctDays, 1);
  assert.notEqual(s.status, STATUS.MASTERED);
});

test("same-session retry after a miss does not repair evidence", () => {
  const a = [att({ itemId: "p1", correct: false, sessionId: "s1" }), att({ itemId: "p1", correct: true, sessionId: "s1" })];
  const s = state(a);
  assert.equal(s.counting, 1);
  assert.equal(s.accuracy, 0);
});

test("boss and assessment attempts never feed practice mastery", () => {
  const a = Array.from({ length: 12 }, (_, i) => att({ itemId: `h${i}`, mode: "boss", role: "assessment", day: `2026-12-0${1 + (i % 3)}` }));
  assert.equal(state(a).status, STATUS.UNTESTED);
});

test("all five gate conditions are each necessary", () => {
  const noTransfer = masteryPath().map(a => ({ ...a, role: "practice" }));
  assert.match(state(noTransfer, "2026-12-02").missing.join(), /transfer/);
  const oneDay = masteryPath().map(a => ({ ...a, day: "2026-12-01", sessionId: "s" }));
  const s1 = state(oneDay, "2026-12-01");
  assert.match(s1.missing.join(), /study day/); assert.match(s1.missing.join(), /delayed review/);
  const fourVariants = masteryPath().filter(a => !["p3", "p5"].includes(a.itemId));
  assert.match(state(fourVariants, "2026-12-02").missing.join(), /new variant/);
  const lowAcc = masteryPath().concat([att({ itemId: "m1", correct: false, day: "2026-12-02" }), att({ itemId: "m2", correct: false, day: "2026-12-02" })]);
  assert.match(state(lowAcc, "2026-12-02").missing.join(), /accuracy/);
});

test("a correct answer before the review is due does not advance the schedule", () => {
  const a = masteryPath().concat(att({ itemId: "p6", day: "2026-12-03" }));
  const s = state(a, "2026-12-03");
  // after the day-2 review the next interval is 3 days, so day 3 is early practice
  assert.equal(s.dueDay, "2026-12-05");
});

test("failed scheduled review after mastery is a lapse until a later review succeeds", () => {
  const a = masteryPath().concat(att({ itemId: "r1", correct: false, day: "2026-12-05" }));
  const s = state(a, "2026-12-05");
  assert.equal(s.lapsed, true);
  assert.equal(s.lapses, 1);
  assert.notEqual(s.status, STATUS.MASTERED);
  assert.equal(s.dueDay, "2026-12-06");
  const fixed = state(a.concat(att({ itemId: "r2", day: "2026-12-06" })), "2026-12-06");
  assert.equal(fixed.lapsed, false);
  assert.equal(fixed.status, STATUS.MASTERED);
});

test("conflicting order: attempts imported out of order are replayed by timestamp", () => {
  const a = masteryPath();
  const shuffled = [a[5], a[2], a[0], a[4], a[1], a[3]];
  assert.deepEqual(state(shuffled, "2026-12-02").status, state(a, "2026-12-02").status);
  assert.equal(state(shuffled, "2026-12-02").dueDay, state(a, "2026-12-02").dueDay);
});

test("hint after mastery steps the interval back instead of advancing it", () => {
  const a = masteryPath().concat(att({ itemId: "p7", assisted: true, day: "2026-12-05" }));
  const s = state(a, "2026-12-05");
  assert.equal(s.dueDay, "2026-12-06"); // stepped from interval 3 back to 1
});

test("review intervals cap at the last configured interval", () => {
  let day = 1; const a = [att({ itemId: "q0", day: "2026-01-01" })];
  const intervals = cfg.reviewIntervalsDays;
  for (let i = 0; i < intervals.length + 3; i++) {
    day += intervals[Math.min(i, intervals.length - 1)];
    const d = new Date(Date.UTC(2026, 0, day));
    a.push(att({ itemId: `q${i + 1}`, day: d.toISOString().slice(0, 10) }));
  }
  const s = state(a, "2027-12-31");
  assert.equal(s.step, intervals.length - 1);
});

test("confident error counts as a misconception and is cleared by a confident correct new variant", () => {
  const a = [att({ itemId: "p1", correct: false, confidence: 3 })];
  assert.equal(state(a).misconceptions, 1);
  assert.equal(state(a.concat(att({ itemId: "p2", confidence: 3, day: "2026-12-02" }))).misconceptions, 0);
  assert.equal(state(a.concat(att({ itemId: "p1", confidence: 3, day: "2026-12-02" }))).misconceptions, 1, "repeating the same item does not clear it");
});
