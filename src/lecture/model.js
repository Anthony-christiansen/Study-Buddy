// Lecture Mode model: catalog, course order, playlists, listening progress, exposure and
// engagement XP. Pure functions over the lecture collection and the course's `listening`
// record. Listening is EXPOSURE: nothing here reads or writes attempts, mastery or readiness.
import { listenChapters, lectureWords, chapterWords, secondsFor } from "./text.js";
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
// Validate a stored listening record; never trust its shape.
export function sanitizeListening(l) {
  const out = emptyListening();
  if (!isObj(l)) return out;
  out.events = Array.isArray(l.events) ? l.events.filter(validEvent).slice(-MAX_EVENTS) : [];
  if (validPos(l.pos)) {
    const pl = isObj(l.pos.playlist) && isStr(l.pos.playlist.mode) && Array.isArray(l.pos.playlist.ids) && l.pos.playlist.ids.every(isStr)
      ? { mode: l.pos.playlist.mode, key: isStr(l.pos.playlist.key) ? l.pos.playlist.key : "", ids: l.pos.playlist.ids.slice(0, 500) } : null;
    out.pos = { lecId: l.pos.lecId, ch: l.pos.ch, t: l.pos.t ?? 0, seg: l.pos.seg ?? 0, ts: l.pos.ts, playlist: pl };
  }
  if (isObj(l.perLecture)) for (const [k, v] of Object.entries(l.perLecture)) if (validPos({ ...v, lecId: k })) out.perLecture[k] = { ch: v.ch, t: v.t ?? 0, seg: v.seg ?? 0, ts: v.ts };
  return out;
}
// Merge two listening records (cross-device import): union of events, newer position wins.
export function mergeListening(a, b) {
  const A = sanitizeListening(a), B = sanitizeListening(b);
  const ids = new Set(A.events.map(e => e.id));
  const events = A.events.concat(B.events.filter(e => !ids.has(e.id))).sort((x, y) => x.ts - y.ts).slice(-MAX_EVENTS);
  const pos = !A.pos ? B.pos : !B.pos ? A.pos : (B.pos.ts > A.pos.ts ? B.pos : A.pos);
  const perLecture = { ...A.perLecture };
  for (const [k, v] of Object.entries(B.perLecture)) if (!perLecture[k] || v.ts > perLecture[k].ts) perLecture[k] = v;
  return { events, pos, perLecture };
}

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

// Seconds of the lecture still to hear (unheard chapters, or the rest of the current chapter).
export function remainingSeconds(lec, prog, rate = 1) {
  const p = prog?.get(lec.id);
  if (!p) return secondsFor(lec.words, rate);
  let w = 0;
  lec.chapterWords.forEach((cw, i) => { if (!p.heard.has(i)) w += cw; });
  if (p.complete) w = 0;
  return secondsFor(w, rate);
}

export function courseStats(cat, prog, rate = 1) {
  const total = cat.lectures.reduce((s, l) => s + secondsFor(l.words, rate), 0);
  const remaining = cat.lectures.reduce((s, l) => s + remainingSeconds(l, prog, rate), 0);
  const done = cat.lectures.filter(l => prog.get(l.id)?.complete).length;
  const words = cat.lectures.reduce((s, l) => s + l.words, 0);
  const heardWords = cat.lectures.reduce((s, l) => { const p = prog.get(l.id); return s + (p?.complete ? l.words : l.chapterWords.reduce((a, w, i) => a + (p?.heard.has(i) ? w : 0), 0)); }, 0);
  const modules = cat.modules.map(m => {
    const ls = cat.lectures.filter(l => l.module === m.id);
    return { id: m.id, title: m.title, total: ls.length, done: ls.filter(l => prog.get(l.id)?.complete).length, seconds: ls.reduce((s, l) => s + secondsFor(l.words, rate), 0), remaining: ls.reduce((s, l) => s + remainingSeconds(l, prog, rate), 0) };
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

export const playlistSeconds = (cat, ids, rate = 1) => ids.reduce((s, id) => s + secondsFor(cat.byId.get(id)?.words || 0, rate), 0);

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
