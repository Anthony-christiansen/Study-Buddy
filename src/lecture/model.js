// Lecture Mode model: catalog, course order, playlists, listening progress, exposure and
// engagement XP. Pure functions over the lecture collection and the course's `listening`
// record. Listening is EXPOSURE: nothing here reads or writes attempts, mastery or readiness.
import { listenChapters, lectureWords, chapterWords, secondsFor, chapterHash, narratorOf } from "./text.js";
import { dayNumber } from "../engine/dates.js";

export const MAX_EVENTS = 20000;
export const emptyListening = () => ({ events: [], pos: null, perLecture: {} });

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const isStr = v => typeof v === "string";
const isNum = v => typeof v === "number" && Number.isFinite(v);
const isObj = v => v !== null && typeof v === "object" && !Array.isArray(v);

export function validEvent(e) {
  return isObj(e) && isStr(e.id) && (e.kind === "chapter" || e.kind === "complete") && isStr(e.lecId)
    && isNum(e.ts) && isStr(e.day) && DAY_RE.test(e.day) && (e.kind !== "chapter" || (Number.isInteger(e.ch) && e.ch >= 0));
}
function validPos(p) {
  return isObj(p) && isStr(p.lecId) && Number.isInteger(p.ch) && p.ch >= 0 && (p.t == null || (isNum(p.t) && p.t >= 0))
    && (p.seg == null || (Number.isInteger(p.seg) && p.seg >= 0)) && isNum(p.ts);
}
const COV_RE = /^[0-9a-f]{25}$/;
const VOICE_RE = /^[a-z]{1,3}_[a-z0-9]{1,24}$/;
function cleanCov(c) {
  const out = {};
  if (isObj(c)) for (const [k, v] of Object.entries(c)) if (/^\d{1,3}$/.test(k) && isStr(v) && COV_RE.test(v)) out[k] = v;
  return out;
}
// A per-lecture place: chapter, time (recording seconds at 1×), segment, the narrator voice the
// time refers to (v; absent = recorded before 2.5.0, i.e. "af_heart") and listening coverage.
function cleanPlace(v) {
  const out = { ch: v.ch, t: v.t ?? 0, seg: v.seg ?? 0, ts: v.ts };
  if (isStr(v.v) && VOICE_RE.test(v.v)) out.v = v.v;
  const cov = cleanCov(v.cov);
  if (Object.keys(cov).length) out.cov = cov;
  return out;
}
// Validate a stored listening record; never trust its shape.
export function sanitizeListening(l) {
  const out = emptyListening();
  if (!isObj(l)) return out;
  out.events = Array.isArray(l.events) ? l.events.filter(validEvent).slice(-MAX_EVENTS) : [];
  if (validPos(l.pos)) {
    const pl = isObj(l.pos.playlist) && isStr(l.pos.playlist.mode) && Array.isArray(l.pos.playlist.ids) && l.pos.playlist.ids.every(isStr)
      ? { mode: l.pos.playlist.mode, key: isStr(l.pos.playlist.key) ? l.pos.playlist.key : "", ids: l.pos.playlist.ids.slice(0, 500) } : null;
    out.pos = { lecId: l.pos.lecId, ch: l.pos.ch, t: l.pos.t ?? 0, seg: l.pos.seg ?? 0, ts: l.pos.ts, playlist: pl };
    if (isStr(l.pos.v) && VOICE_RE.test(l.pos.v)) out.pos.v = l.pos.v;
  }
  if (isObj(l.perLecture)) for (const [k, v] of Object.entries(l.perLecture)) if (validPos({ ...v, lecId: k })) out.perLecture[k] = cleanPlace(v);
  return out;
}
// Time of a lecture's latest completion in a list of events (0 if never completed).
export function lastCompleteTs(lecId, events) {
  let ts = 0;
  for (const e of events || []) if (e.lecId === lecId && e.kind === "complete" && e.ts > ts) ts = e.ts;
  return ts;
}
// Merge two listening records (cross-device import): union of events, newer position wins, and
// listening coverage is combined (what was heard on either device counts once).
// A completion closes a listening pass: a place or coverage saved at or before the lecture's latest
// completion (in either copy) belongs to that finished pass, so it is dropped rather than brought
// back (SB25-02: importing an older backup must not resurrect coverage of a completed lecture).
export function mergeListening(a, b) {
  const A = sanitizeListening(a), B = sanitizeListening(b);
  const ids = new Set(A.events.map(e => e.id));
  const events = A.events.concat(B.events.filter(e => !ids.has(e.id))).sort((x, y) => x.ts - y.ts).slice(-MAX_EVENTS);
  const done = new Map();
  for (const e of events) if (e.kind === "complete" && e.ts > (done.get(e.lecId) || 0)) done.set(e.lecId, e.ts);
  const live = (lecId, p) => p && p.ts > (done.get(lecId) || 0);
  const perLecture = {};
  for (const src of [A.perLecture, B.perLecture]) for (const [k, v] of Object.entries(src)) {
    if (!live(k, v)) continue;
    const cur = perLecture[k];
    if (!cur) { perLecture[k] = v; continue; }
    const newer = v.ts > cur.ts ? v : cur, older = newer === v ? cur : v;
    const cov = { ...(older.cov || {}) };
    for (const [ch, hex] of Object.entries(newer.cov || {})) cov[ch] = cov[ch] ? covEncode(covUnion(covDecode(cov[ch]), covDecode(hex))) : hex;
    const out = { ...newer }; delete out.cov;
    perLecture[k] = Object.keys(cov).length ? { ...out, cov } : out;
  }
  // "Continue listening": the newest place that is still part of a live pass; if neither is, the newer one.
  const newest = ps => ps.reduce((x, y) => (y.ts > x.ts ? y : x));
  const both = [A.pos, B.pos].filter(Boolean);
  const livePos = both.filter(p => live(p.lecId, p));
  const pos = livePos.length ? newest(livePos) : both.length ? newest(both) : null;
  return { events, pos, perLecture };
}

// ---------- listening coverage ----------
// Which parts of a chapter were actually played, as COV_BINS equal slices of the chapter (a
// fraction, so it survives re-recording with another voice). Replaying a slice adds nothing, and
// seeking or skipping marks nothing. Stored per chapter as a 25-digit hex string.
export const COV_BINS = 100;
export const covNew = () => new Uint8Array(COV_BINS);
export function covDecode(hex) {
  const b = covNew();
  if (!isStr(hex) || !COV_RE.test(hex)) return b;
  for (let i = 0; i < 25; i++) { const n = parseInt(hex[i], 16); for (let j = 0; j < 4; j++) b[i * 4 + j] = (n >> (3 - j)) & 1; }
  return b;
}
export function covEncode(b) {
  let s = "";
  for (let i = 0; i < 25; i++) s += ((b[i * 4] << 3) | (b[i * 4 + 1] << 2) | (b[i * 4 + 2] << 1) | b[i * 4 + 3]).toString(16);
  return s;
}
export const covUnion = (a, b) => a.map((x, i) => x | b[i]);
// Mark the slices played between two fractions of the chapter. A slice counts once its midpoint was played.
export function covMark(b, from, to) {
  let a = Math.max(0, Math.min(1, Math.min(from, to))), z = Math.max(0, Math.min(1, Math.max(from, to)));
  if (z - a <= 0) return b;
  for (let i = Math.floor(a * COV_BINS); i < Math.min(COV_BINS, Math.ceil(z * COV_BINS)); i++) { const mid = (i + 0.5) / COV_BINS; if (mid >= a && mid <= z) b[i] = 1; }
  if (z >= 1) b[COV_BINS - 1] = b[COV_BINS - 1] || (a <= 1 - 0.5 / COV_BINS ? 1 : 0);
  return b;
}
export const covShare = b => b.reduce((s, x) => s + x, 0) / COV_BINS;
export const covHeard = (b, config) => covShare(b) >= config.lecture.minHeardShare;
// Chapters recorded as heard since the lecture's last completion (each counts once per pass).
export function heardSinceComplete(lecId, listening) {
  const evs = (listening?.events || []).filter(e => e.lecId === lecId);
  let lastDone = -1;
  evs.forEach((e, i) => { if (e.kind === "complete") lastDone = i; });
  return new Set(evs.slice(lastDone + 1).filter(e => e.kind === "chapter").map(e => e.ch));
}

// First chapter not yet heard in the current pass (or -1 if every chapter is heard).
export function firstUnheard(lec, listening) {
  const heard = heardSinceComplete(lec.id, listening);
  const n = listenChapters(lec).length;
  for (let i = 0; i < n; i++) if (!heard.has(i)) return i;
  return -1;
}
// Where an unfinished lecture should resume after the player reached its end without completing it
// (SB25-01): the first chapter still to hear, keeping the coverage already earned in every chapter.
export function incompleteEndPlace(lec, listening, prev, now, voice) {
  const ch = Math.max(0, firstUnheard(lec, listening));
  const place = { ch, t: 0, seg: 0, ts: now };
  if (voice) place.v = voice;
  if (prev?.cov && Object.keys(prev.cov).length) place.cov = { ...prev.cov };
  return place;
}

// ---------- recorded audio ----------
// The manifest entry for a chapter, only if it matches the current transcript AND was recorded by
// the collection's narrator; otherwise null (the player then uses the device voice).
const hashMemo = new WeakMap(); // lecture object -> chapter hashes (transcripts do not change at runtime)
const hashOf = (lec, ch) => { let h = hashMemo.get(lec); if (!h) hashMemo.set(lec, h = []); return h[ch] ??= chapterHash(lec, ch); };
export function audioChapter(cat, lec, ch) {
  const a = cat?.audio;
  const m = a?.lectures?.[lec.id]?.chapters?.find(c => c.index === ch);
  if (!m || m.hash !== hashOf(lec, ch)) return null;
  const voice = m.voice || a.voice;
  return voice === narratorOf(cat.collection).voice ? m : null;
}
// Chapter lengths in recording seconds at 1×: the recording's duration, or the 150 WPM estimate.
export const chapterDurations = (cat, lec) => listenChapters(lec).map((_, i) => audioChapter(cat, lec, i)?.duration ?? secondsFor(lec.chapterWords?.[i] ?? chapterWords(lec, i), 1));

// ---------- position mapping (narrator change) ----------
// Map a time in a chapter recorded by one narrator onto the same words in another recording, by
// segment: same segment, same proportion through it. `from` and `to` are arrays of [start, end].
export function mapTime(t, from, to) {
  if (!Array.isArray(from) || !Array.isArray(to) || !from.length || !to.length || from.length !== to.length) return null;
  let i = from.findIndex(([, e]) => t < e);
  if (i < 0) return Math.max(0, to[to.length - 1][1]);
  const [s, e] = from[i], [s2, e2] = to[i];
  if (t < s) { // in the pause before segment i: keep the same share of that pause
    const ps = i ? from[i - 1][1] : 0, ps2 = i ? to[i - 1][1] : 0;
    const f = s > ps ? (t - ps) / (s - ps) : 0;
    return Math.round((ps2 + f * (s2 - ps2)) * 10) / 10;
  }
  const f = e > s ? (t - s) / (e - s) : 0;
  return Math.round((s2 + f * (e2 - s2)) * 10) / 10;
}
// Bring saved places recorded against an older narrator onto the current recordings. `legacy` is
// that narrator's timings file ({voice, lectures: {id: {ch: {hash, seg: [[s, e]]}}}}). Places whose
// chapter text changed are moved to the start of their segment. Returns the number of places mapped.
// `legacy` may be one timings file or a map {voice: timings}, so places from several earlier
// narrators are each mapped with their own timings (SB25-05). `opts.declared` lists voices that have
// a timings file: if one of those could not be loaded (offline), its places are left untouched for a
// later load instead of being stamped with the new voice after a coarse, segment-start mapping.
export function migratePlaces(listening, cat, legacy, opts = {}) {
  const cur = narratorOf(cat.collection).voice;
  const byVoice = !legacy ? {} : legacy.voice && legacy.lectures ? { [legacy.voice]: legacy } : legacy;
  const declared = new Set(opts.declared || []);
  let n = 0;
  const fix = (lecId, p) => {
    if (!p || (p.v || "af_heart") === cur) return;
    const lec = cat.byId.get(lecId);
    const now = lec && audioChapter(cat, lec, p.ch);
    if (!now) return; // no current recording for it: leave the place as it is
    const pv = p.v || "af_heart";
    if (declared.has(pv) && !byVoice[pv]) return; // timings exist but did not load: retry on a later load
    const legacyFor = byVoice[pv];
    const old = legacyFor ? legacyFor.lectures?.[lecId]?.[String(p.ch)] : null;
    const to = now.segments.map(x => [x.start, x.end]);
    let t = old && old.hash === now.hash ? mapTime(p.t || 0, old.seg, to) : null;
    if (t == null) t = to[Math.min(p.seg || 0, to.length - 1)]?.[0] ?? 0;
    p.t = Math.min(t, Math.max(0, now.duration - 1));
    p.v = cur; n++;
  };
  for (const [k, p] of Object.entries(listening.perLecture || {})) fix(k, p);
  if (listening.pos) {
    const per = listening.perLecture?.[listening.pos.lecId];
    if (per && per.ch === listening.pos.ch) { listening.pos.t = per.t; listening.pos.v = per.v; }
    else fix(listening.pos.lecId, listening.pos);
  }
  return n;
}
// Does this listening record still hold places recorded against another narrator?
export const needsPlaceMigration = (listening, cat) => {
  const cur = narratorOf(cat.collection).voice;
  return Object.values(listening.perLecture || {}).some(p => (p.v || "af_heart") !== cur) || (!!listening.pos && (listening.pos.v || "af_heart") !== cur);
};

// ---------- catalog ----------
export function catalog(collection, course) {
  const modOrder = new Map(course.competencies.map((c, i) => [c.id, i]));
  const conceptOrder = new Map(course.concepts.map(c => [c.id, c.order ?? 0]));
  const kindRank = { orientation: 0, concept: 1, review: 2 };
  const lectures = collection.lectures.map(l => ({
    ...l, courseId: collection.courseId, contentVersion: collection.contentVersion,
    words: lectureWords(l), chapterCount: listenChapters(l).length,
    chapterWords: listenChapters(l).map((_, i) => chapterWords(l, i))
  }));
  const key = l => [modOrder.get(l.module) ?? 99, kindRank[l.kind] ?? 1, l.concepts.length ? Math.min(...l.concepts.map(c => conceptOrder.get(c) ?? 99)) : 0];
  const cmp = (a, b) => { const x = key(a), y = key(b); for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0; };
  const ordered = lectures.slice().sort(cmp);
  return { lectures: ordered, byId: new Map(ordered.map(l => [l.id, l])), modules: course.competencies };
}

// ---------- progress ----------
// Per lecture: chapters ever heard, completions, last activity, resume point.
// A lecture's status for the playlist: "done" once completed; "part" once a chapter was heard or the
// saved place is past the first few seconds (opening a lecture for a moment is not "in progress").
export function lectureStatus(p) {
  if (!p) return "none";
  if (p.complete) return "done";
  if (p.heard.size || (p.resume && (p.resume.ch > 0 || (p.resume.t || 0) > 5))) return "part";
  return "none";
}

export function progress(cat, listening) {
  const L = listening || emptyListening();
  const out = new Map();
  for (const l of cat.lectures) out.set(l.id, { heard: new Set(), completions: 0, lastTs: 0, complete: false, resume: L.perLecture[l.id] || null });
  for (const e of L.events) {
    const p = out.get(e.lecId); if (!p) continue;
    if (e.kind === "chapter") p.heard.add(e.ch);
    if (e.kind === "complete") p.completions++;
    p.lastTs = Math.max(p.lastTs, e.ts);
  }
  for (const l of cat.lectures) { const p = out.get(l.id); p.complete = p.completions > 0; p.share = l.chapterCount ? [...p.heard].filter(i => i < l.chapterCount).length / l.chapterCount : 0; }
  return out;
}

// Did the chapter events since this lecture's last completion cover every chapter? The player
// records a "complete" event when this turns true, so a re-listen must cover all chapters again.
export function completesNow(lec, listening) {
  const evs = (listening?.events || []).filter(e => e.lecId === lec.id);
  let lastDone = -1;
  evs.forEach((e, i) => { if (e.kind === "complete") lastDone = i; });
  const since = new Set(evs.slice(lastDone + 1).filter(e => e.kind === "chapter").map(e => e.ch));
  const n = listenChapters(lec).length;
  for (let i = 0; i < n; i++) if (!since.has(i)) return false;
  return true;
}

// Seconds of the lecture still to hear, at the given speed: nothing once completed, otherwise
// from the saved place (or the live place, when given) to the end. Uses the recordings' real
// durations when the audio is current, else the 150 WPM estimate. The Lectures page, the
// Continue card, the playlist and the course totals all use this one rule.
export function lectureSeconds(cat, lec, rate = 1) { return chapterDurations(cat, lec).reduce((a, b) => a + b, 0) / rate; }
export function lectureElapsed(cat, lec, place) {
  if (!place) return 0;
  const d = chapterDurations(cat, lec);
  if (!(place.ch < d.length)) return 0;
  return d.slice(0, place.ch).reduce((a, b) => a + b, 0) + Math.min(place.t || 0, d[place.ch]);
}
export function remainingSeconds(lec, prog, rate = 1, cat = null, live = null) {
  const p = prog?.get(lec.id);
  if (p?.complete && !live) return 0;
  const total = cat ? lectureSeconds(cat, lec, 1) : secondsFor(lec.words, 1);
  const place = live || p?.resume;
  const done = cat ? lectureElapsed(cat, lec, place) : 0;
  return Math.max(0, total - done) / rate;
}

// `live` ({lecId, ch, t}) is the place of the lecture loaded in the player, which is newer than its saved place.
export function courseStats(cat, prog, rate = 1, live = null) {
  const liveFor = l => (live && live.lecId === l.id ? live : null);
  const total = cat.lectures.reduce((s, l) => s + lectureSeconds(cat, l, rate), 0);
  const remaining = cat.lectures.reduce((s, l) => s + remainingSeconds(l, prog, rate, cat, liveFor(l)), 0);
  const done = cat.lectures.filter(l => prog.get(l.id)?.complete).length;
  const words = cat.lectures.reduce((s, l) => s + l.words, 0);
  const heardWords = cat.lectures.reduce((s, l) => { const p = prog.get(l.id); return s + (p?.complete ? l.words : l.chapterWords.reduce((a, w, i) => a + (p?.heard.has(i) ? w : 0), 0)); }, 0);
  const modules = cat.modules.map(m => {
    const ls = cat.lectures.filter(l => l.module === m.id);
    return { id: m.id, title: m.title, total: ls.length, done: ls.filter(l => prog.get(l.id)?.complete).length, seconds: ls.reduce((s, l) => s + lectureSeconds(cat, l, rate), 0), remaining: ls.reduce((s, l) => s + remainingSeconds(l, prog, rate, cat, liveFor(l)), 0) };
  });
  return { lectures: cat.lectures.length, done, total, remaining, words, heardShare: words ? heardWords / words : 0, completion: cat.lectures.length ? done / cat.lectures.length : 0, modules };
}

// Exposure per concept: how many of the concept's lectures were completed. Shown as "Heard",
// never as mastery.
export function exposure(cat, prog) {
  const out = {};
  for (const l of cat.lectures) for (const c of l.concepts) {
    const e = (out[c] ||= { lectures: 0, completed: 0, conceptLecture: false });
    e.lectures++; if (prog.get(l.id)?.complete) { e.completed++; if (l.kind === "concept") e.conceptLecture = true; }
  }
  return out;
}

// ---------- playlists ----------
export const PLAYLISTS = [
  { mode: "course", label: "Complete course", desc: "Every lecture in course order, module by module." },
  { mode: "personal", label: "Personalized study", desc: "Your weakest concepts first, from your baseline and practice results." },
  { mode: "module", label: "Module selection", desc: "One module, or concepts you pick." },
  { mode: "review", label: "Exam review", desc: "Condensed, high-density reviews of every module." },
  { mode: "misconceptions", label: "Misconception review", desc: "Concepts behind your wrong answers, confident mistakes first." }
];

const conceptLectures = (cat, cid) => cat.lectures.filter(l => l.kind === "concept" && l.concepts.includes(cid));

export function playlist(cat, mode, ctx = {}) {
  const prog = ctx.progress || new Map();
  const unheardFirst = ids => ids.slice().sort((a, b) => (prog.get(a)?.complete ? 1 : 0) - (prog.get(b)?.complete ? 1 : 0));
  switch (mode) {
    case "course": return cat.lectures.map(l => l.id);
    case "review": return cat.lectures.filter(l => l.kind === "review").map(l => l.id);
    case "module": {
      if (ctx.concepts?.length) return cat.lectures.filter(l => l.kind === "concept" && l.concepts.some(c => ctx.concepts.includes(c))).map(l => l.id);
      return cat.lectures.filter(l => l.module === ctx.module).map(l => l.id);
    }
    case "personal": {
      // ranked: [{concept, state}] from rankConcepts (baseline priority + evidence). Mastered
      // concepts are skipped; unheard lectures come before ones already completed.
      const ids = [];
      for (const r of ctx.ranked || []) {
        if (r.state && (r.state.status === "mastered")) continue;
        for (const l of conceptLectures(cat, r.concept.id)) if (!ids.includes(l.id)) ids.push(l.id);
      }
      return unheardFirst(ids).slice(0, ctx.limit || 8);
    }
    case "misconceptions": {
      // journal: misconceptionJournal() entries. Open entries only; weight confident errors.
      const score = new Map();
      for (const e of ctx.journal || []) if (!e.resolved) score.set(e.concept, (score.get(e.concept) || 0) + (e.confident ? 3 : 1));
      const concepts = [...score.entries()].sort((a, b) => b[1] - a[1]).map(x => x[0]);
      const ids = [];
      for (const c of concepts) for (const l of conceptLectures(cat, c)) if (!ids.includes(l.id)) ids.push(l.id);
      return ids;
    }
    default: return [];
  }
}

// Playlist length and time left use the same rule as every other duration (SB25-07): recorded
// lengths where the audio is current, saved places for time left, nothing left once completed.
export const playlistSeconds = (cat, ids, rate = 1) => ids.reduce((s, id) => { const l = cat.byId.get(id); return s + (l ? lectureSeconds(cat, l, rate) : 0); }, 0);
export const playlistRemaining = (cat, ids, prog, rate = 1, live = null) => ids.reduce((s, id) => { const l = cat.byId.get(id); return s + (l ? remainingSeconds(l, prog, rate, cat, live && live.lecId === id ? live : null) : 0); }, 0);

// ---------- engagement XP ----------
// Modest XP for completed lectures, with anti-farming rules: a first completion earns
// firstCompleteXp; a re-listen earns repeatXp only if it is at least repeatMinGapDays after the
// lecture's last award, at most maxRepeatAwards times; all lecture XP is capped per day.
export function lectureXp(events, config) {
  const X = config.lecture;
  const ledger = [];
  const last = new Map(), repeats = new Map(), perDay = new Map();
  for (const e of (events || []).filter(e => e.kind === "complete").slice().sort((a, b) => a.ts - b.ts)) {
    let amt = 0, reason = "";
    if (!last.has(e.lecId)) { amt = X.firstCompleteXp; reason = "Lecture completed"; }
    else if ((repeats.get(e.lecId) || 0) < X.maxRepeatAwards && dayNumber(e.day) - dayNumber(last.get(e.lecId)) >= X.repeatMinGapDays) { amt = X.repeatXp; reason = "Spaced re-listen"; }
    if (!amt) continue;
    const used = perDay.get(e.day) || 0;
    const grant = Math.max(0, Math.min(amt, X.dailyXpCap - used));
    if (!grant) continue;
    if (last.has(e.lecId)) repeats.set(e.lecId, (repeats.get(e.lecId) || 0) + 1);
    last.set(e.lecId, e.day);
    perDay.set(e.day, used + grant);
    ledger.push({ ts: e.ts, amount: grant, reason, ref: e.lecId, sessionId: `listen:${e.day}`, courseId: e.courseId });
  }
  return ledger;
}

// Has this share of a chapter actually been played (seconds of content heard / chapter length)?
export const heardEnough = (playedSec, chapterSec, config) => chapterSec > 0 && playedSec / chapterSec >= config.lecture.minHeardShare;
