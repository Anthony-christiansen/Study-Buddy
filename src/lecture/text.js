// Lecture text: the single source of truth for what is spoken. Used by the browser player
// (speech backend, durations, transcript) and by tools/lectures/export-segments.mjs, which
// feeds the offline audio builder. Pure functions; no DOM.
//
// Lecture content schema (see docs/LECTURE_MODE.md):
//   { id, courseId, module, concepts[], kind: "concept"|"review"|"orientation", title, version,
//     objectives[], difficulty 1-3, prerequisites[], sources[], summary[],
//     chapters: [{ title, blocks: [ "spoken paragraph" | { prompt, answer } | { code } ] }] }
// A { code } block is shown in the transcript only and never spoken. A { prompt, answer } block
// is a retrieval prompt: the question is spoken, then a thinking gap, then the answer.

// Default narrator for pregenerated lecture audio (Kokoro-82M voice id and phonemizer language).
// A collection can override it with its own `narrator`; the audio builder and the player's cache
// check both use the collection's narrator, so audio made with another voice is never played as current.
export const DEFAULT_NARRATOR = Object.freeze({ engine: "Kokoro-82M", voice: "bf_lily", lang: "en-gb", label: "Lily (British English, Kokoro-82M)" });
export const narratorOf = collection => ({ ...DEFAULT_NARRATOR, ...(collection?.narrator || {}) });

export const BASE_WPM = 150;
export const SPEEDS = [
  { id: "1", rate: 1, label: "Normal", wpm: 150 },
  { id: "1.25", rate: 1.25, label: "Fast", wpm: 187.5 },
  { id: "1.5", rate: 1.5, label: "Accelerated", wpm: 225 }
];
export const speedFor = rate => SPEEDS.find(s => s.rate === Number(rate)) || SPEEDS[0];
export const PROMPT_LEAD = "Quick check.";
export const PROMPT_BRIDGE = "Here's the answer.";

// Platform-wide spoken forms for terms that text-to-speech engines mispronounce. A course can add
// its own entries (lectures.pronounce). Keys are matched as whole words, case-sensitively.
export const BASE_LEXICON = {
  "e.g.": "for example", "i.e.": "that is", "vs.": "versus", "etc.": "and so on"
};

const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export function compileLexicon(extra = {}) {
  const map = { ...BASE_LEXICON, ...extra };
  const keys = Object.keys(map).sort((a, b) => b.length - a.length);
  if (!keys.length) return s => s;
  const re = new RegExp(`(?<![\\w.])(${keys.map(esc).join("|")})(?![\\w])`, "g");
  return s => s.replace(re, m => map[m]);
}

export const wordsIn = s => (String(s).match(/[A-Za-z0-9][A-Za-z0-9'’.\-]*/g) || []).length;

// Chapters as listened to: authored chapters plus a generated "Summary" chapter.
export function listenChapters(lec) {
  const out = lec.chapters.map(c => ({ title: c.title, blocks: c.blocks }));
  if (lec.summary?.length) out.push({ title: "Summary", summary: true, blocks: [`Let's sum up ${lec.title}.`, ...lec.summary.map(s => s)] });
  return out;
}

// Spoken segments for one chapter. Each segment is one transcript paragraph (para index) and
// one audio clip. kind: "title" | "para" | "prompt" | "answer".
export function chapterSegments(lec, chIndex) {
  const ch = listenChapters(lec)[chIndex];
  if (!ch) return [];
  const segs = [];
  const lead = chIndex === 0 ? `${lec.title}. Chapter 1: ${ch.title}.` : (ch.summary ? "Summary." : `Chapter ${chIndex + 1}: ${ch.title}.`);
  segs.push({ para: -1, kind: "title", text: lead });
  ch.blocks.forEach((b, i) => {
    if (typeof b === "string") segs.push({ para: i, kind: "para", text: b });
    else if (b && b.prompt) {
      segs.push({ para: i, kind: "prompt", text: `${PROMPT_LEAD} ${b.prompt}` });
      segs.push({ para: i, kind: "answer", text: `${PROMPT_BRIDGE} ${b.answer}` });
    }
  });
  return segs;
}

export function chapterWords(lec, chIndex) {
  return chapterSegments(lec, chIndex).reduce((n, s) => n + wordsIn(s.text), 0);
}
export function lectureWords(lec) {
  return listenChapters(lec).reduce((n, _, i) => n + chapterWords(lec, i), 0);
}
// Estimated listening seconds at a speed multiplier, from the transcript word count.
export const secondsFor = (words, rate = 1) => words / (BASE_WPM * Number(rate)) * 60;

export function retrievalPrompts(lec) {
  return lec.chapters.flatMap(c => c.blocks.filter(b => b && b.prompt).map(b => ({ prompt: b.prompt, answer: b.answer })));
}

// FNV-1a 32-bit hash of a chapter's spoken text: audio built from different text is stale.
export function hashText(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, "0");
}
export const chapterHash = (lec, chIndex) => hashText(chapterSegments(lec, chIndex).map(s => s.text).join("\n"));

export function fmtDuration(sec) {
  sec = Math.max(0, Math.round(sec));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  if (h) return `${h} h ${String(m).padStart(2, "0")} min`;
  if (m >= 10) return `${m} min`;
  return `${m}:${String(s).padStart(2, "0")}`;
}
export function fmtClock(sec) {
  sec = Math.max(0, Math.round(sec || 0));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
}

// Text as fed to a speech engine: lexicon first, then generic symbol handling. The transcript
// keeps the original wording; only the voice uses this form.
export function speakable(text, lexicon) {
  let s = lexicon ? lexicon(text) : text;
  s = s.replace(/%>%|\|>/g, " pipe ")
    .replace(/<-/g, " assignment arrow ")
    .replace(/([A-Za-z])_(?=[A-Za-z])/g, "$1 ")
    .replace(/\$/g, " dollar ")
    .replace(/\s{2,}/g, " ")
    .trim();
  return s;
}
