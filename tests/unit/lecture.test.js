// Lecture Mode engine: durations, playlists, completion, XP safeguards, separation from mastery,
// storage validation and cross-device merge.
import { test } from "node:test";
import assert from "node:assert/strict";
import course from "../../courses/d465/course.js";
import collection from "../../courses/d465/lectures/index.js";
import { SPEEDS, secondsFor, wordsIn, lectureWords, chapterSegments, listenChapters, speakable, compileLexicon, hashText, fmtClock } from "../../src/lecture/text.js";
import { catalog, progress, completesNow, lectureXp, playlist, playlistSeconds, courseStats, exposure, sanitizeListening, mergeListening, heardEnough, remainingSeconds, lectureStatus } from "../../src/lecture/model.js";
import { DEFAULT_CONFIG, mergeConfig, configProblems } from "../../src/engine/config.js";
import { deriveXp, totalXp } from "../../src/engine/xp.js";
import { allConceptStates } from "../../src/engine/model.js";
import { readiness } from "../../src/engine/readiness.js";
import { createStore, courseKey } from "../../src/core/storage.js";

const cfg = DEFAULT_CONFIG;
const cat = catalog(collection, course);
let n = 0;
const ev = (lecId, kind, day, ch) => ({ id: `e${++n}`, kind, lecId, ts: Date.parse(day + "T12:00:00Z") + n, day, ...(kind === "chapter" ? { ch } : {}) });
const memLs = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), key: i => [...m.keys()][i] ?? null, get length() { return m.size; } }; };

test("speaking rates are 150, 187.5 and 225 WPM", () => {
  assert.deepEqual(SPEEDS.map(s => [s.rate, s.wpm]), [[1, 150], [1.25, 187.5], [1.5, 225]]);
  for (const s of SPEEDS) assert.equal(s.wpm, 150 * s.rate);
});

test("duration is computed from the transcript word count and rate", () => {
  assert.equal(secondsFor(150, 1), 60);
  assert.equal(secondsFor(1500, 1.25), 480);
  assert.equal(secondsFor(2250, 1.5), 600);
  const l = cat.byId.get("d465.lec.sql-joins");
  assert.equal(l.words, lectureWords(l));
  assert.equal(l.words, l.chapterWords.reduce((a, b) => a + b, 0));
  assert.ok(Math.abs(secondsFor(l.words, 1.5) * 1.5 - secondsFor(l.words, 1)) < 1e-9);
});

test("word counting and segments: code blocks are never spoken; prompts become question + answer", () => {
  assert.equal(wordsIn("SELECT COUNT(*) FROM orders, 3.5 times"), 6);
  const lec = cat.byId.get("d465.lec.sql-filter-sort");
  const segs = listenChapters(lec).flatMap((_, i) => chapterSegments(lec, i));
  assert.ok(!segs.some(s => s.text.includes("SELECT order_id")), "code block text is display-only");
  assert.ok(segs.some(s => s.kind === "prompt") && segs.some(s => s.kind === "answer"));
  assert.equal(listenChapters(lec).at(-1).title, "Summary");
});

test("speakable form handles symbols without changing the transcript", () => {
  const lex = compileLexicon(collection.pronounce);
  assert.equal(speakable("Use dplyr and VLOOKUP", lex), "Use dee plier and V lookup");
  assert.match(speakable("x <- 5 |> f", lex), /assignment arrow 5 pipe f/);
  assert.equal(speakable("group_by(df)", lex), "group by(df)");
  assert.equal(hashText("abc"), hashText("abc"));
  assert.notEqual(hashText("abc"), hashText("abd"));
  assert.equal(fmtClock(3725), "1:02:05");
});

test("course order: orientation first, modules in course order, review after each module's concepts", () => {
  const ids = playlist(cat, "course");
  assert.equal(ids[0], "d465.lec.orientation");
  const mods = ids.map(id => cat.byId.get(id).module);
  const order = course.competencies.map(c => c.id);
  for (let i = 1; i < mods.length; i++) assert.ok(order.indexOf(mods[i]) >= order.indexOf(mods[i - 1]), `module order at ${ids[i]}`);
  assert.ok(ids.indexOf("d465.lec.review.m1") > ids.indexOf("d465.lec.sql-filter-sort"));
  assert.ok(ids.indexOf("d465.lec.review.m1") < ids.indexOf("d465.lec.sheets-text-format"));
});

test("playlists: review, module, concepts, personalized, misconceptions", () => {
  assert.ok(playlist(cat, "review").every(id => cat.byId.get(id).kind === "review"));
  assert.ok(playlist(cat, "module", { module: "M3" }).every(id => cat.byId.get(id).module === "M3"));
  assert.deepEqual(playlist(cat, "module", { concepts: ["r-ggplot"] }), ["d465.lec.r-ggplot"]);
  const c = id => course.concepts.find(x => x.id === id);
  const ranked = [{ concept: c("sql-joins"), state: { status: "mastered" } }, { concept: c("r-ggplot"), state: { status: "weak" } }, { concept: c("sheets-pivot"), state: { status: "untested" } }];
  const prog = progress(cat, { events: [ev("d465.lec.r-ggplot", "complete", "2026-12-01")], pos: null, perLecture: {} });
  assert.deepEqual(playlist(cat, "personal", { ranked, progress: prog }), ["d465.lec.sheets-pivot", "d465.lec.r-ggplot"], "mastered skipped; unheard first");
  const journal = [{ concept: "sql-joins", confident: false, resolved: false }, { concept: "r-markdown", confident: true, resolved: false }, { concept: "r-ggplot", confident: true, resolved: true }];
  assert.deepEqual(playlist(cat, "misconceptions", { journal }), ["d465.lec.r-markdown", "d465.lec.sql-joins"]);
  const ids = playlist(cat, "review");
  assert.ok(Math.abs(playlistSeconds(cat, ids, 1.25) - ids.reduce((s, id) => s + secondsFor(cat.byId.get(id).words, 1.25), 0)) < 1e-9);
});

test("completion needs every chapter; a re-listen must cover all chapters again", () => {
  const lec = cat.byId.get("d465.lec.review.m1"); // 2 chapters incl. summary
  assert.equal(lec.chapterCount, 2);
  const L = { events: [ev(lec.id, "chapter", "2026-12-01", 0)], pos: null, perLecture: {} };
  assert.equal(completesNow(lec, L), false);
  L.events.push(ev(lec.id, "chapter", "2026-12-01", 1));
  assert.equal(completesNow(lec, L), true);
  L.events.push(ev(lec.id, "complete", "2026-12-01"));
  assert.equal(completesNow(lec, L), false, "after completing, chapters must be heard again");
  L.events.push(ev(lec.id, "chapter", "2026-12-05", 1));
  assert.equal(completesNow(lec, L), false);
  const p = progress(cat, L).get(lec.id);
  assert.equal(p.complete, true);
  assert.equal(remainingSeconds(lec, progress(cat, L)), 0);
});

test("a chapter counts as heard only when enough of it was actually played", () => {
  assert.equal(heardEnough(30, 100, cfg), false);
  assert.equal(heardEnough(60, 100, cfg), true);
  assert.equal(heardEnough(10, 0, cfg), false);
});

test("lecture XP: first completion, spaced repeats only, repeat cap, daily cap", () => {
  const a = "d465.lec.sql-joins", b = "d465.lec.r-ggplot";
  // first completion 10; same-day repeat 0; repeat after 1 day 0; repeat after 3 days 3; two more spaced repeats: only one more counts (max 2)
  const evs = [ev(a, "complete", "2026-12-01"), ev(a, "complete", "2026-12-01"), ev(a, "complete", "2026-12-02"), ev(a, "complete", "2026-12-04"), ev(a, "complete", "2026-12-08"), ev(a, "complete", "2026-12-20")];
  const l = lectureXp(evs, cfg);
  assert.deepEqual(l.map(x => x.amount), [10, 3, 3]);
  // farming: replaying many lectures in one day is capped
  const many = cat.lectures.slice(0, 10).map(x => ev(x.id, "complete", "2026-12-10"));
  assert.equal(totalXp(lectureXp(many, cfg)), cfg.lecture.dailyXpCap);
  // chapter events alone never earn XP
  assert.equal(lectureXp([ev(b, "chapter", "2026-12-01", 0)], cfg).length, 0);
});

test("listening never changes mastery, readiness or the attempt-derived XP", () => {
  const listening = { events: cat.lectures.flatMap(l => [ev(l.id, "complete", "2026-12-01")]), pos: null, perLecture: {} };
  const states0 = allConceptStates(course.concepts, [], cfg, "2026-12-08");
  const r0 = readiness({ concepts: course.concepts, competencies: course.competencies, states: states0, bossSessions: [], attempts: [], config: cfg, contentProvisional: true });
  // mastery functions do not take listening at all; the same empty attempt log gives the same result
  const states1 = allConceptStates(course.concepts, [], cfg, "2026-12-08");
  assert.deepEqual(states1, states0);
  assert.ok(Object.values(states0).every(s => s.status === "untested"));
  assert.equal(r0.passes, 0);
  const withListen = deriveXp([], [], cfg, listening.events);
  assert.ok(withListen.every(e => e.sessionId.startsWith("listen:")));
  assert.equal(totalXp(withListen), cfg.lecture.dailyXpCap, "a full course in one day is capped");
  assert.equal(totalXp(deriveXp([], [], cfg)), 0);
  const ex = exposure(cat, progress(cat, listening));
  assert.equal(ex["sql-joins"].conceptLecture, true);
});

test("course stats: totals and module progress", () => {
  const empty = progress(cat, null);
  const s = courseStats(cat, empty, 1);
  assert.equal(s.done, 0);
  assert.ok(Math.abs(s.total - s.remaining) < 1e-6);
  assert.equal(s.modules.length, 9);
  const s15 = courseStats(cat, empty, 1.5);
  assert.ok(Math.abs(s15.total * 1.5 - s.total) < 1e-6);
});

test("lecture config is range-checked", () => {
  assert.equal(configProblems({ lecture: { dailyXpCap: 5000 } }).length, 1);
  assert.equal(configProblems({ lecture: { minHeardShare: 0.1 } }).length, 1);
  assert.equal(mergeConfig(DEFAULT_CONFIG, { lecture: { repeatXp: 2 } }).lecture.repeatXp, 2);
});

test("storage sanitizes listening data and merges it on import", () => {
  const ls = memLs();
  ls.setItem(courseKey("d465"), JSON.stringify({ attempts: [], sessions: [], listening: { events: [{ id: "x", kind: "chapter", lecId: "l", ts: 1, day: "2026-12-01", ch: 0 }, { id: "bad", kind: "hack", lecId: "l", ts: 1, day: "2026-12-01" }, null], pos: { lecId: "l", ch: 1, t: 12.5, ts: 5, playlist: { mode: "course", ids: ["l", 3] } }, perLecture: { l: { ch: 1, t: -3, ts: 1 }, m: { ch: 0, t: 4, ts: 2 } } } }));
  const store = createStore(ls);
  const d = store.loadCourse("d465");
  assert.equal(d.listening.events.length, 1);
  assert.equal(d.listening.pos.t, 12.5);
  assert.equal(d.listening.pos.playlist, null, "invalid playlist ids dropped");
  assert.deepEqual(Object.keys(d.listening.perLecture), ["m"]);
  const merged = mergeListening(d.listening, { events: [{ id: "x", kind: "chapter", lecId: "l", ts: 1, day: "2026-12-01", ch: 0 }, { id: "y", kind: "complete", lecId: "l", ts: 9, day: "2026-12-02" }], pos: { lecId: "m", ch: 0, t: 1, ts: 99 } });
  assert.equal(merged.events.length, 2);
  assert.equal(merged.pos.lecId, "m");
  // import path merges instead of replacing
  const rep = store.importAll({ app: "study-buddy", exportSchema: 1, keys: { [courseKey("d465")]: JSON.stringify({ attempts: [], sessions: [], listening: { events: [{ id: "z", kind: "complete", lecId: "l", ts: 10, day: "2026-12-03" }] } }) } });
  assert.equal(rep.ok, true);
  assert.equal(store.loadCourse("d465").listening.events.length, 2);
  assert.deepEqual(sanitizeListening("nonsense"), { events: [], pos: null, perLecture: {} });
});

test("lecture status: a brief open is not 'in progress'; a real saved place or a heard chapter is", () => {
  const p = (o = {}) => ({ heard: new Set(), complete: false, resume: null, ...o });
  assert.equal(lectureStatus(undefined), "none");
  assert.equal(lectureStatus(p()), "none");
  assert.equal(lectureStatus(p({ resume: { ch: 0, t: 3 } })), "none");
  assert.equal(lectureStatus(p({ resume: { ch: 0, t: 12 } })), "part");
  assert.equal(lectureStatus(p({ resume: { ch: 2, t: 0 } })), "part");
  assert.equal(lectureStatus(p({ heard: new Set([0]) })), "part");
  assert.equal(lectureStatus(p({ complete: true, resume: { ch: 1, t: 30 } })), "done");
});
