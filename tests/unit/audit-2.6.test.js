// Regression tests for the Study Buddy v2.5.0 independent audit (findings SB25-01 … SB25-12).
// Model level; the player and pages are covered by tests/e2e/audit-2.6.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import course from "../../courses/d465/course.js";
import collection from "../../courses/d465/lectures/index.js";
import { chapterHash, listenChapters } from "../../src/lecture/text.js";
import { catalog, progress, covNew, covMark, covEncode, covDecode, covShare, sanitizeListening, mergeListening, lastCompleteTs,
  firstUnheard, incompleteEndPlace, migratePlaces, playlistSeconds, playlistRemaining, lectureSeconds, remainingSeconds } from "../../src/lecture/model.js";
import { createStore, courseKey, validActiveBoss, validActiveSession } from "../../src/core/storage.js";
import { evaluateBossSessions } from "../../src/engine/readiness.js";
import { buildBossForm } from "../../src/engine/selector.js";
import { DEFAULT_CONFIG } from "../../src/engine/config.js";
import { memStorage } from "./helpers.js";

function withAudio(voice = "bf_lily", dur = 100) {
  const cat = catalog(collection, course);
  cat.collection = collection;
  const lectures = {};
  for (const l of cat.lectures) lectures[l.id] = { chapters: listenChapters(l).map((_, i) => ({ index: i, hash: chapterHash(l, i), file: `${l.id}/${i}.mp3`, voice, duration: dur, segments: [{ start: 0, end: 49 }, { start: 50, end: 99.5 }] })) };
  cat.audio = { voice, lectures };
  return cat;
}
const multi = () => catalog(collection, course).lectures.find(l => listenChapters(l).length >= 3);
const ev = (id, kind, lecId, ts, ch) => ({ id, kind, lecId, ts, day: "2026-12-10", ...(kind === "chapter" ? { ch } : {}) });
const half = () => { const c = covNew(); covMark(c, 0, 0.5); return covEncode(c); };

// ---------- SB25-01: finishing an incomplete lecture keeps partial coverage ----------
test("SB25-01: reaching the end with chapters skipped keeps every chapter's coverage and resumes at the first unheard chapter", () => {
  const lec = multi();
  const n = listenChapters(lec).length;
  // chapter 0 heard; chapter 1 half heard; the learner skipped to the last chapter and finished it
  const listening = { events: [ev("e0", "chapter", lec.id, 1, 0), ev("eL", "chapter", lec.id, 3, n - 1)], pos: null, perLecture: {} };
  const prev = { ch: n - 1, t: 90, seg: 1, ts: 3, v: "bf_lily", cov: { 1: half(), [n - 1]: "f".repeat(25) } };
  assert.equal(firstUnheard(lec, listening), 1);
  const place = incompleteEndPlace(lec, listening, prev, 10, "bf_lily");
  assert.equal(place.ch, 1, "resumes at the first chapter still to hear");
  assert.equal(place.t, 0);
  assert.deepEqual(place.cov, prev.cov, "coverage of every chapter is kept");
  assert.equal(covShare(covDecode(place.cov[1])), 0.5);
  // and it survives a save and a reload
  const back = sanitizeListening({ ...listening, perLecture: { [lec.id]: place } });
  assert.equal(covShare(covDecode(back.perLecture[lec.id].cov["1"])), 0.5);
});
test("SB25-01: when every chapter is heard there is nothing left to resume (firstUnheard is -1)", () => {
  const lec = multi();
  const evs = listenChapters(lec).map((_, i) => ev(`c${i}`, "chapter", lec.id, i + 1, i));
  assert.equal(firstUnheard(lec, { events: evs }), -1);
});

// ---------- SB25-02: an older backup cannot resurrect a completed pass ----------
test("SB25-02: importing a backup made before a lecture was completed does not bring back that pass's coverage or place", () => {
  const lec = "d465.lec.x";
  // backup: half way through the lecture, coverage in two chapters
  const backup = { events: [ev("c0", "chapter", lec, 100, 0)], pos: { lecId: lec, ch: 1, t: 40, ts: 150 }, perLecture: { [lec]: { ch: 1, t: 40, ts: 150, v: "bf_lily", cov: { 0: "f".repeat(25), 1: half() } } } };
  // since then, on this device: the lecture was completed (place and coverage cleared), and a new pass has not started
  const local = { events: [ev("c0", "chapter", lec, 100, 0), ev("c1", "chapter", lec, 200, 1), ev("done", "complete", lec, 210)], pos: { lecId: "d465.lec.next", ch: 0, t: 0, ts: 211 }, perLecture: {} };
  for (const [a, b] of [[local, backup], [backup, local]]) {
    const m = mergeListening(a, b);
    assert.equal(m.perLecture[lec], undefined, "the finished pass's place and coverage are not resurrected");
    assert.equal(m.pos.lecId, "d465.lec.next", "Continue listening still points past the completed lecture");
    assert.equal(lastCompleteTs(lec, m.events), 210);
  }
});
test("SB25-02: coverage from a new pass after the completion is kept and combined across devices", () => {
  const lec = "d465.lec.x";
  const done = ev("done", "complete", lec, 210);
  const a = { events: [done], pos: null, perLecture: { [lec]: { ch: 0, t: 30, ts: 300, cov: { 0: half() } } } };
  const c2 = covNew(); covMark(c2, 0.5, 1);
  const b = { events: [done], pos: null, perLecture: { [lec]: { ch: 0, t: 90, ts: 320, cov: { 0: covEncode(c2) } } } };
  const m = mergeListening(a, b);
  assert.equal(covShare(covDecode(m.perLecture[lec].cov["0"])), 1, "both halves of the new pass count");
  assert.equal(m.perLecture[lec].t, 90, "newer place wins");
});
test("SB25-02: a lecture never completed merges exactly as in 2.5.0", () => {
  const a = { events: [], pos: null, perLecture: { L: { ch: 2, t: 5, ts: 10, cov: { 2: half() } } } };
  const b = { events: [], pos: null, perLecture: { L: { ch: 1, t: 9, ts: 5, cov: { 1: half() } } } };
  const m = mergeListening(a, b);
  assert.equal(m.perLecture.L.ch, 2);
  assert.deepEqual(Object.keys(m.perLecture.L.cov).sort(), ["1", "2"]);
});

// ---------- SB25-05: narrator migration edge cases ----------
test("SB25-05: places from two earlier narrators are each mapped with their own timings", () => {
  const cat = withAudio("bf_lily");
  const [l1, l2] = cat.lectures;
  const h1 = chapterHash(l1, 0), h2 = chapterHash(l2, 0);
  const listening = { events: [], pos: null, perLecture: {
    [l1.id]: { ch: 0, t: 30, seg: 0, ts: 1 },                 // no voice = before 2.5.0 = af_heart
    [l2.id]: { ch: 0, t: 30, seg: 0, ts: 2, v: "am_adam" }   // some other earlier narrator
  } };
  const legacy = {
    af_heart: { voice: "af_heart", lectures: { [l1.id]: { 0: { hash: h1, seg: [[0, 60], [61, 120]] } } } },
    am_adam: { voice: "am_adam", lectures: { [l2.id]: { 0: { hash: h2, seg: [[0, 40], [41, 80]] } } } }
  };
  assert.equal(migratePlaces(listening, cat, legacy, { declared: ["af_heart", "am_adam"] }), 2);
  assert.equal(listening.perLecture[l1.id].t, 24.5, "half way through heart's first segment → half way through Lily's");
  assert.equal(listening.perLecture[l2.id].t, 36.8, "three quarters through adam's first segment → three quarters through Lily's");
  assert.equal(listening.perLecture[l1.id].v, "bf_lily");
});
test("SB25-05: if an earlier narrator's timings fail to load, its places are left for a later load (not stamped)", () => {
  const cat = withAudio("bf_lily");
  const l1 = cat.lectures[0];
  const listening = { events: [], pos: { lecId: l1.id, ch: 0, t: 30, seg: 0, ts: 1 }, perLecture: { [l1.id]: { ch: 0, t: 30, seg: 0, ts: 1 } } };
  assert.equal(migratePlaces(listening, cat, {}, { declared: ["af_heart"] }), 0);
  assert.equal(listening.perLecture[l1.id].v, undefined, "still marked as the old voice, so the next load maps it exactly");
  assert.equal(listening.perLecture[l1.id].t, 30);
});
test("SB25-05: a single legacy timings object (2.5.0 call style) still works", () => {
  const cat = withAudio("bf_lily");
  const l1 = cat.lectures[0];
  const listening = { events: [], pos: null, perLecture: { [l1.id]: { ch: 0, t: 30, seg: 0, ts: 1 } } };
  const legacy = { voice: "af_heart", lectures: { [l1.id]: { 0: { hash: chapterHash(l1, 0), seg: [[0, 60], [61, 120]] } } } };
  assert.equal(migratePlaces(listening, cat, legacy), 1);
  assert.equal(listening.perLecture[l1.id].t, 24.5);
});

// ---------- SB25-07: one rule for every duration ----------
test("SB25-07: playlist length and time left use recorded lengths and saved places, like the course totals", () => {
  const cat = withAudio("bf_lily", 100);
  const ids = cat.lectures.slice(0, 3).map(l => l.id);
  const sum = ids.reduce((s, id) => s + lectureSeconds(cat, cat.byId.get(id), 1), 0);
  assert.equal(playlistSeconds(cat, ids, 1), sum);
  assert.ok(Math.abs(playlistSeconds(cat, ids, 1.5) - sum / 1.5) < 1e-6);
  const listening = { events: [], pos: null, perLecture: { [ids[0]]: { ch: 0, t: 40, ts: 1 } } };
  const prog = progress(cat, listening);
  const left = ids.reduce((s, id) => s + remainingSeconds(cat.byId.get(id), prog, 1, cat), 0);
  assert.equal(playlistRemaining(cat, ids, prog, 1), left);
  assert.equal(playlistRemaining(cat, ids, prog, 1), sum - 40);
});

// ---------- SB25-08: saved-data validation ----------
test("SB25-08: malformed stored fields are set aside instead of trusted", () => {
  const ls = memStorage();
  const store = createStore(ls);
  ls.setItem(courseKey("d465"), JSON.stringify({
    attempts: [], sessions: [{ id: "s", kind: "boss", startedAt: 1, shown: [1, 2] }, { id: "ok", kind: "boss", startedAt: 1, shown: ["a"] }],
    baseline: { levels: { M1: "strong", M2: "excellent", M3: 4 }, overall: { x: 1 }, takenOn: "yesterday", notes: 5, updatedAt: "x" },
    activeBoss: { id: "b", items: ["i1"], responses: {}, index: 5, startedAt: 1 },
    activeSession: { id: "q", kind: "quest", items: "i1,i2", index: 0 },
    notes: [{ attemptId: "a", text: "fine", ts: 1 }, { attemptId: 3 }], labs: { lab1: { done: true }, lab2: "x" }
  }));
  const d = store.loadCourse("d465");
  assert.deepEqual(d.baseline.levels, { M1: "strong" });
  assert.equal(d.baseline.overall, "");
  assert.equal(d.baseline.takenOn, "");
  assert.equal(d.baseline.updatedAt, 0);
  assert.equal(d.activeBoss, null, "an index past the end would break the battle page");
  assert.equal(d.activeSession, null);
  assert.deepEqual(d.sessions.map(s => s.id), ["ok"]);
  assert.equal(d.notes.length, 1);
  assert.deepEqual(Object.keys(d.labs), ["lab1"]);
});
test("SB25-08: well-formed active battles and sessions load unchanged", () => {
  assert.equal(validActiveBoss({ id: "b", items: ["i1", "i2"], responses: {}, flags: {}, index: 1, startedAt: 5, shown: ["i1"] }), true);
  assert.equal(validActiveSession({ id: "q", kind: "quest", items: ["v1"], slots: ["due"], index: 0 }), true);
});

// ---------- SB25-09: abandoned battles count as exposure ----------
const bossAttempts = (sid, items, day, correct = true) => items.map((it, k) => ({ id: `${sid}-${k}`, itemId: it, family: it, mode: "boss", sessionId: sid, correct, day }));
test("SB25-09: items shown in an abandoned battle count as already seen for a later battle", () => {
  const cfg = { ...DEFAULT_CONFIG, readiness: { ...DEFAULT_CONFIG.readiness, minFormItems: 4, maxReusedShare: 0.25, minDaysBetweenPasses: 1 } };
  const sessions = [
    { id: "ab", kind: "boss", startedAt: 100, day: "2026-12-10", shown: ["i1", "i2", "i3"], abandonedAt: 120 },
    { id: "b1", kind: "boss", startedAt: 200, completedAt: 300, day: "2026-12-11", score: 1 }
  ];
  const attempts = bossAttempts("b1", ["i1", "i2", "i3", "i4"], "2026-12-11");
  const [e] = evaluateBossSessions({ sessions, attempts, config: cfg });
  assert.equal(e.reused, 3, "three of its items were seen in the abandoned battle");
  assert.equal(e.counts, false);
  // without the abandoned battle's record the same pass would have counted (2.5.0 behaviour)
  const [e0] = evaluateBossSessions({ sessions: sessions.slice(1), attempts, config: cfg });
  assert.equal(e0.counts, true);
});
test("SB25-09: a new form draws unseen items before items shown in an abandoned battle", () => {
  const bank = ["a1", "a2", "b1", "b2"].map(id => ({ id, concept: id[0] }));
  const sessions = [{ id: "ab", kind: "boss", startedAt: 1, shown: ["a1", "b1"] }];
  const form = buildBossForm(bank, [], 2, "seed", sessions);
  assert.deepEqual(form.items.map(i => i.id).sort(), ["a2", "b2"]);
  assert.equal(form.reused, 0);
  const form2 = buildBossForm(bank, [], 4, "seed", sessions);
  assert.equal(form2.reused, 2, "reuse is reported when the unseen pool runs out");
});
