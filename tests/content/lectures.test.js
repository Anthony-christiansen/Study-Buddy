// Lecture content: coverage, schema, spoken-text hygiene, independence from the held-out bank,
// and agreement between shipped audio and the current transcripts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import course from "../../courses/d465/course.js";
import collection from "../../courses/d465/lectures/index.js";
import heldout from "../../courses/d465/assessment.js";
import { listenChapters, chapterHash, lectureWords, retrievalPrompts, chapterSegments, narratorOf, compileLexicon, speakable } from "../../src/lecture/text.js";

const L = collection.lectures;
const conceptIds = new Set(course.concepts.map(c => c.id));
const moduleIds = new Set(course.competencies.map(c => c.id));
const spokenText = l => l.chapters.flatMap(c => c.blocks.flatMap(b => typeof b === "string" ? [b] : b.prompt ? [b.prompt, b.answer] : [])).concat(l.summary || []);

test("collection metadata", () => {
  assert.equal(collection.courseId, course.id);
  assert.match(collection.contentVersion, /^\d+\.\d+\.\d+$/);
  assert.equal(new Set(L.map(l => l.id)).size, L.length, "unique lecture ids");
});

test("every concept has a full lecture and appears in an exam review", () => {
  for (const c of conceptIds) {
    assert.ok(L.some(l => l.kind === "concept" && l.concepts.includes(c)), `concept lecture for ${c}`);
    assert.ok(L.some(l => l.kind === "review" && l.concepts.includes(c)), `exam review covering ${c}`);
  }
});

test("every course module has lectures", () => {
  for (const m of moduleIds) assert.ok(L.some(l => l.module === m && l.kind === "concept"), `module ${m}`);
});

test("lecture schema", () => {
  for (const l of L) {
    const where = l.id;
    assert.match(l.id, /^d465\.lec\.[a-z0-9.-]+$/, where);
    assert.ok(["concept", "review", "orientation"].includes(l.kind), where);
    assert.ok(moduleIds.has(l.module), where);
    assert.ok(l.concepts.every(c => conceptIds.has(c)), where);
    assert.ok(l.prerequisites.every(c => conceptIds.has(c)), `${where} prerequisites`);
    assert.ok(Number.isInteger(l.version) && l.version >= 1, where);
    assert.ok([1, 2, 3].includes(l.difficulty), where);
    assert.ok(l.title && l.objectives.length >= 1, where);
    assert.ok(l.sources.length && l.sources.every(s => course.sources[s]), `${where} sources`);
    assert.ok(l.summary.length >= 2, `${where} summary`);
    assert.ok(l.chapters.length >= 1 && l.chapters.every(c => c.title && c.blocks.length), where);
    for (const c of l.chapters) for (const b of c.blocks) assert.ok(typeof b === "string" || (b.prompt && b.answer) || typeof b.code === "string", `${where} block`);
  }
});

test("concept lectures are substantial, segmented and include retrieval prompts", () => {
  for (const l of L.filter(x => x.kind === "concept")) {
    assert.ok(l.chapters.length >= 3, `${l.id} chapters`);
    assert.ok(lectureWords(l) >= 500, `${l.id} words ${lectureWords(l)}`);
    assert.ok(retrievalPrompts(l).length >= 2, `${l.id} prompts`);
    assert.ok(l.objectives.length >= 2, `${l.id} objectives`);
  }
  for (const l of L.filter(x => x.kind === "review")) assert.ok(retrievalPrompts(l).length >= 1, `${l.id} prompts`);
});

test("spoken text has no raw markup or code symbols (code lives in display-only blocks)", () => {
  for (const l of L) for (const t of spokenText(l)) {
    assert.doesNotMatch(t, /[`{}<>]|<-|%>%|\|>|==/, `${l.id}: ${t.slice(0, 60)}`);
    assert.ok(t.length < 1200, `${l.id}: paragraph too long for comfortable listening`);
  }
});

test("no paragraph is repeated verbatim across lectures", () => {
  const seen = new Map();
  for (const l of L) for (const t of spokenText(l).filter(t => t.length > 80)) {
    assert.ok(!seen.has(t), `${l.id} repeats a paragraph from ${seen.get(t)}`);
    seen.set(t, l.id);
  }
});

test("lectures do not reproduce held-out assessment stems", () => {
  const norm = s => s.toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
  const all = norm(L.flatMap(spokenText).join(" "));
  for (const it of heldout) {
    const stem = norm(it.stem || it.prompt || "");
    if (stem.length < 50) continue;
    assert.ok(!all.includes(stem.slice(0, 60)), `held-out item ${it.id} appears in a lecture`);
  }
});

test("no claims about official assessment content", () => {
  for (const l of L) for (const t of spokenText(l)) assert.doesNotMatch(t, /cut score|passing score|on the (real|actual) exam you will|official (wgu )?question/i, l.id);
});

test("shipped audio matches the current transcripts and the 150 WPM calibration", () => {
  const p = new URL("../../courses/d465/lectures/audio/manifest.json", import.meta.url);
  if (!existsSync(p)) return; // audio is optional; the player falls back to the device voice
  const m = JSON.parse(readFileSync(p, "utf8"));
  assert.equal(m.targetWpm, 150);
  for (const [id, entry] of Object.entries(m.lectures)) {
    const lec = L.find(l => l.id === id);
    assert.ok(lec, `audio for unknown lecture ${id}`);
    assert.equal(entry.chapters.length, listenChapters(lec).length, `${id} chapter count`);
    for (const c of entry.chapters) {
      assert.equal(c.hash, chapterHash(lec, c.index), `${id} ch${c.index} audio is stale; rebuild it`);
      assert.ok(Math.abs(c.measuredWpm - 150) <= 2, `${id} ch${c.index} measured ${c.measuredWpm} WPM`);
      assert.ok(existsSync(new URL(`../../courses/d465/lectures/audio/${c.file}`, import.meta.url)), `${c.file} missing`);
      assert.equal(c.segments.length, chapterSegments(lec, c.index).length, `${id} ch${c.index} segment timings`);
    }
  }
});

test("every lecture is recorded by the collection's narrator (Lily), and every chapter is present", () => {
  const p = new URL("../../courses/d465/lectures/audio/manifest.json", import.meta.url);
  if (!existsSync(p)) return;
  const m = JSON.parse(readFileSync(p, "utf8"));
  const want = narratorOf(collection);
  assert.equal(want.voice, "bf_lily");
  assert.equal(m.voice, want.voice);
  assert.equal(m.lang, want.lang);
  assert.equal(Object.keys(m.lectures).length, L.length, "every lecture has audio");
  for (const [id, entry] of Object.entries(m.lectures)) for (const c of entry.chapters) {
    assert.equal(c.voice, want.voice, `${id} ch${c.index} recorded by ${c.voice}`);
    assert.match(c.file, new RegExp(`/${c.index}-${want.voice}\\.mp3$`), "voice in the file name, so a cached recording of another voice is never served");
  }
  // previous narrator's timings are kept for mapping saved places, and match its chapters
  for (const [v, rel] of Object.entries(collection.audioPrevious || {})) {
    const t = JSON.parse(readFileSync(new URL(`../../courses/d465/lectures/${rel.replace("./", "")}`, import.meta.url), "utf8"));
    assert.equal(t.voice, v);
    assert.equal(Object.keys(t.lectures).length, L.length);
  }
});

test("spoken text has no tokens known to be mispronounced by the narrator", () => {
  // Found by checking the phonemes of every spoken token in British English (2.5.0).
  const lex = compileLexicon(collection.pronounce);
  for (const l of L) for (const t of spokenText(l)) {
    const sp = speakable(t, lex);
    assert.doesNotMatch(sp, /\b(NULLs|IDs|CSVs|NAs|D465|LaTeX|tidyverse|N\/A)\b|install\.packages/, `${l.id}: ${sp.slice(0, 80)}`);
  }
});
