// Regression tests for the Study Buddy v2.4.0 independent audit (findings SB24-01 … SB24-12) and the
// narrator change to Lily. Model-level: the player and UI use these functions; browser behaviour is
// covered by tests/e2e/lectures-ux.mjs and tests/e2e/audit.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import course from "../../courses/d465/course.js";
import collection from "../../courses/d465/lectures/index.js";
import { chapterHash, listenChapters, narratorOf, DEFAULT_NARRATOR, secondsFor } from "../../src/lecture/text.js";
import { catalog, progress, courseStats, remainingSeconds, lectureElapsed, lectureSeconds, chapterDurations, audioChapter,
  covNew, covMark, covShare, covEncode, covDecode, covHeard, heardSinceComplete, sanitizeListening, mergeListening,
  mapTime, migratePlaces, needsPlaceMigration, emptyListening } from "../../src/lecture/model.js";
import { DEFAULT_CONFIG } from "../../src/engine/config.js";
import { createStore, courseKey } from "../../src/core/storage.js";

const memLs = (quota = Infinity) => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { if (String(v).length > quota) { const e = new Error("full"); e.name = "QuotaExceededError"; throw e; } m.set(k, String(v)); }, removeItem: k => m.delete(k), key: i => [...m.keys()][i] ?? null, get length() { return m.size; } }; };
// A catalog with a synthetic manifest: every chapter "recorded" by `voice`, 2 segments per chapter.
function withAudio(voice = "bf_lily", durOf = () => 100) {
  const cat = catalog(collection, course);
  cat.collection = collection;
  const lectures = {};
  for (const l of cat.lectures) lectures[l.id] = { chapters: listenChapters(l).map((_, i) => ({ index: i, hash: chapterHash(l, i), file: `${l.id}/${i}-${voice}.mp3`, voice, duration: durOf(l, i), segments: [{ start: 0, end: durOf(l, i) / 2 - 1 }, { start: durOf(l, i) / 2, end: durOf(l, i) - 0.5 }] })) };
  cat.audio = { voice, lectures };
  return cat;
}
const L0 = () => catalog(collection, course).lectures[0];

// ---------- SB24-01 / SB24-02: listening credit ----------
test("SB24-01: half a chapter, a reload, then the other half counts as the whole chapter heard", () => {
  const cov = covNew(); covMark(cov, 0, 0.5);
  assert.equal(covHeard(cov, DEFAULT_CONFIG), false, "50% is below the 60% rule");
  // stored with the saved place and read back after closing the app
  const stored = sanitizeListening({ events: [], pos: null, perLecture: { x: { ch: 0, t: 50, ts: 1, v: "bf_lily", cov: { 0: covEncode(cov) } } } });
  const back = covDecode(stored.perLecture.x.cov["0"]);
  assert.equal(covShare(back), 0.5, "coverage survives a reload");
  covMark(back, 0.5, 1);
  assert.equal(covShare(back), 1);
  assert.equal(covHeard(back, DEFAULT_CONFIG), true);
});
test("SB24-02: replaying the same part never adds credit", () => {
  const cov = covNew();
  for (let i = 0; i < 5; i++) covMark(cov, 0, 0.3); // the first 30% five times (150% of "time played")
  assert.equal(covShare(cov), 0.3);
  assert.equal(covHeard(cov, DEFAULT_CONFIG), false);
  covMark(cov, 0.25, 0.35); // overlapping replay adds only the new slices
  assert.equal(Math.round(covShare(cov) * 100), 35);
});
test("SB24-02: coverage edges: empty or reversed ranges mark nothing; the last slice is reachable", () => {
  const c = covNew(); covMark(c, 0.4, 0.4); assert.equal(covShare(c), 0);
  covMark(c, 0.6, 0.5); assert.equal(Math.round(covShare(c) * 100), 10, "reversed range is the same range");
  const d = covNew(); covMark(d, 0.985, 1); assert.equal(d[99], 1);
  assert.equal(covEncode(covDecode("zz")), "0".repeat(25), "malformed stored coverage reads as nothing heard");
});
test("SB24-01/02: a chapter counts once per pass; a completed lecture starts a fresh pass", () => {
  const lec = L0();
  const n = listenChapters(lec).length;
  const evs = [];
  for (let ch = 0; ch < n; ch++) evs.push({ id: `c${ch}`, kind: "chapter", lecId: lec.id, ch, ts: ch + 1, day: "2026-12-09" });
  assert.equal(heardSinceComplete(lec.id, { events: evs }).size, n);
  evs.push({ id: "done", kind: "complete", lecId: lec.id, ts: 99, day: "2026-12-09" });
  assert.equal(heardSinceComplete(lec.id, { events: evs }).size, 0);
});

// ---------- SB24-07: one rule for remaining time ----------
test("SB24-07: lecture, module and course time left agree and follow the saved place", () => {
  const cat = withAudio("bf_lily", () => 100);
  const lec = cat.lectures[3];
  const n = listenChapters(lec).length;
  const L = emptyListening();
  L.perLecture[lec.id] = { ch: 1, t: 40, ts: 1, v: "bf_lily" };
  const prog = progress(cat, L);
  assert.equal(lectureSeconds(cat, lec), n * 100);
  assert.equal(lectureElapsed(cat, lec, L.perLecture[lec.id]), 140);
  assert.equal(remainingSeconds(lec, prog, 1, cat), n * 100 - 140);
  assert.equal(remainingSeconds(lec, prog, 1.5, cat), (n * 100 - 140) / 1.5, "speed divides listening time");
  const stats = courseStats(cat, prog, 1);
  const total = cat.lectures.reduce((s, l) => s + lectureSeconds(cat, l), 0);
  assert.equal(stats.total, total);
  assert.equal(stats.remaining, total - 140, "course time left subtracts exactly the saved place");
  const mod = stats.modules.find(m => m.id === lec.module);
  assert.equal(mod.seconds - mod.remaining, 140);
  const live = courseStats(cat, prog, 1, { lecId: lec.id, ch: 1, t: 70 });
  assert.equal(live.remaining, total - 170, "the live place of the loaded lecture wins over its saved place");
});
test("SB24-07: completed lectures have nothing left; a place past the chapter end is capped", () => {
  const cat = withAudio("bf_lily", () => 100);
  const lec = cat.lectures[0];
  const L = { events: [{ id: "c", kind: "complete", lecId: lec.id, ts: 1, day: "2026-12-09" }], pos: null, perLecture: {} };
  assert.equal(remainingSeconds(lec, progress(cat, L), 1, cat), 0);
  assert.equal(lectureElapsed(cat, lec, { ch: 0, t: 5000 }), 100);
});

// ---------- SB24-08: data integrity ----------
test("SB24-08: a 2.4.0 listening record loads unchanged (no new fields required)", () => {
  const old = { events: [{ id: "a", kind: "chapter", lecId: "l1", ch: 0, ts: 5, day: "2026-12-08" }], pos: { lecId: "l1", ch: 1, t: 12.3, seg: 2, ts: 9, playlist: { mode: "course", key: "", ids: ["l1"] } }, perLecture: { l1: { ch: 1, t: 12.3, seg: 2, ts: 9 } } };
  const s = sanitizeListening(old);
  assert.deepEqual(s.perLecture.l1, { ch: 1, t: 12.3, seg: 2, ts: 9 });
  assert.equal(s.pos.t, 12.3);
  assert.equal(s.events.length, 1);
});
test("SB24-08: coverage and narrator survive load; malformed values are dropped, not trusted", () => {
  const s = sanitizeListening({ events: [], perLecture: { l1: { ch: 0, t: 1, ts: 1, v: "bf_lily", cov: { 0: "f".repeat(25), 1: "nothex", x: "f".repeat(25), 2: 7 } }, l2: { ch: 0, t: 1, ts: 1, v: "<script>" } } });
  assert.deepEqual(s.perLecture.l1.cov, { 0: "f".repeat(25) });
  assert.equal(s.perLecture.l1.v, "bf_lily");
  assert.equal(s.perLecture.l2.v, undefined);
});
test("SB24-08: importing from another device combines coverage instead of overwriting it", () => {
  const a = covNew(); covMark(a, 0, 0.4);
  const b = covNew(); covMark(b, 0.4, 0.8);
  const m = mergeListening({ events: [], perLecture: { l: { ch: 0, t: 40, ts: 1, cov: { 0: covEncode(a) } } } }, { events: [], perLecture: { l: { ch: 0, t: 80, ts: 2, cov: { 0: covEncode(b) } } } });
  assert.equal(m.perLecture.l.t, 80, "newer place wins");
  assert.equal(covShare(covDecode(m.perLecture.l.cov["0"])), 0.8, "heard on either device counts");
  // and through the storage import path
  const ls = memLs(); const store = createStore(ls);
  const d = store.loadCourse("d465"); d.listening = { events: [], pos: null, perLecture: { l: { ch: 0, t: 40, ts: 1, cov: { 0: covEncode(a) } } } }; store.saveCourse("d465", d);
  store.importAll({ app: "study-buddy", exportSchema: 1, keys: { [courseKey("d465")]: JSON.stringify({ attempts: [], sessions: [], listening: { events: [], perLecture: { l: { ch: 0, t: 80, ts: 2, cov: { 0: covEncode(b) } } } } }) } });
  assert.equal(covShare(covDecode(store.loadCourse("d465").listening.perLecture.l.cov["0"])), 0.8);
});

// ---------- SB24-12: resilience ----------
test("SB24-12: a failed save is reported at once (not on the next page change), and not every few seconds", () => {
  const ls = memLs(50);
  const store = createStore(ls);
  const seen = [];
  store.onNotice = n => seen.push(n.text);
  assert.equal(store.saveCourse("d465", store.loadCourse("d465")), false);
  assert.equal(seen.length, 1);
  assert.match(seen[0], /storage full/);
  store.saveCourse("d465", store.loadCourse("d465"));
  assert.equal(seen.length, 1, "repeat failures within a minute are not re-announced");
  assert.equal(store.failedSaves, 2);
});

// ---------- Narrator (Lily) ----------
test("narrator: Lily (bf_lily, British English) is the default; a collection can choose another voice", () => {
  assert.equal(DEFAULT_NARRATOR.voice, "bf_lily");
  assert.equal(DEFAULT_NARRATOR.lang, "en-gb");
  assert.equal(narratorOf({}).voice, "bf_lily");
  assert.equal(narratorOf({ narrator: { voice: "bf_emma" } }).voice, "bf_emma");
  assert.equal(narratorOf(collection).voice, "bf_lily");
});
test("narrator: audio recorded by a different voice is never used as current (cache validation)", () => {
  const lily = withAudio("bf_lily");
  const heart = withAudio("af_heart");
  const lec = lily.lectures[0];
  assert.ok(audioChapter(lily, lec, 0));
  assert.equal(audioChapter(heart, lec, 0), null);
  assert.equal(chapterDurations(heart, lec)[0], secondsFor(lec.chapterWords[0], 1), "falls back to the 150 WPM estimate");
  const stale = withAudio("bf_lily"); stale.audio.lectures[lec.id].chapters[0].hash = "deadbeef";
  assert.equal(audioChapter(stale, lec, 0), null, "edited text still invalidates audio");
});
test("narrator: a saved place is mapped to the same words in the new recording", () => {
  const from = [[0, 10], [11, 30], [31, 50]], to = [[0, 12], [13, 40], [41, 60]];
  assert.equal(mapTime(5, from, to), 6);          // halfway through segment 0
  assert.equal(mapTime(20.5, from, to), 26.5);    // halfway through segment 1
  assert.equal(mapTime(10.5, from, to), 12.5);    // in the pause before segment 1
  assert.equal(mapTime(99, from, to), 60);        // past the end: the end
  assert.equal(mapTime(5, from, [[0, 1]]), null); // different structure: no guess
});
test("narrator: migration moves every saved place once, keeps chapters, coverage and history", () => {
  const cat = withAudio("bf_lily", () => 100); // new recordings: segments [0,49] and [50,99.5]
  const lec = cat.lectures[2];
  const legacy = { voice: "af_heart", lectures: { [lec.id]: { 1: { hash: chapterHash(lec, 1), seg: [[0, 20], [21, 40]] } } } };
  const cov = covNew(); covMark(cov, 0, 0.5);
  const L = { events: [{ id: "e", kind: "chapter", lecId: lec.id, ch: 0, ts: 1, day: "2026-12-08" }], pos: { lecId: lec.id, ch: 1, t: 30.5, seg: 1, ts: 2, playlist: null }, perLecture: { [lec.id]: { ch: 1, t: 30.5, seg: 1, ts: 2, cov: { 1: covEncode(cov) } } } };
  assert.equal(needsPlaceMigration(L, cat), true);
  assert.equal(migratePlaces(L, cat, legacy), 1);
  assert.equal(L.perLecture[lec.id].ch, 1);
  assert.equal(L.perLecture[lec.id].t, 74.8, "halfway through segment 1 in both recordings");
  assert.equal(L.perLecture[lec.id].v, "bf_lily");
  assert.equal(L.pos.t, 74.8, "the Continue place follows");
  assert.equal(covShare(covDecode(L.perLecture[lec.id].cov["1"])), 0.5, "coverage is a share, so it is unchanged");
  assert.equal(L.events.length, 1, "history untouched");
  assert.equal(needsPlaceMigration(L, cat), false);
  assert.equal(migratePlaces(L, cat, legacy), 0, "runs once");
});
test("narrator: without old timings a place moves to the start of its segment, never past the chapter", () => {
  const cat = withAudio("bf_lily", () => 100);
  const lec = cat.lectures[2];
  const L = { events: [], pos: null, perLecture: { [lec.id]: { ch: 0, t: 999, seg: 1, ts: 2 } } };
  migratePlaces(L, cat, null);
  assert.equal(L.perLecture[lec.id].t, 50);
});
