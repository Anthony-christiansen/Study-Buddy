// Content loading and normalization. Turns authored items (compact option tuples) into the
// runtime schema and produces a seeded display order so answer positions are not predictable.
import { rng, shuffle } from "../engine/rng.js";

const LETTERS = "abcdefgh";

export function normalizeItem(raw, course, displaySeed) {
  const it = { role: "practice", version: 1, ...raw };
  it.variantKey = raw.variantKey || raw.id;
  it.courseId = course.id;
  it.sourceRef = course.sources[raw.source] || null;
  if (Array.isArray(raw.options)) {
    it.options = raw.options.map((o, i) => Array.isArray(o) ? { id: LETTERS[i], text: o[0], correct: !!o[1], why: o[2] } : o);
    it.display = displaySeed == null ? it.options : shuffle(it.options, rng(`${it.id}|${displaySeed}`));
  }
  return it;
}

export async function loadCourseModule(baseUrl, manifestPath) {
  const url = new URL(manifestPath, baseUrl);
  const course = (await import(url.href)).default;
  const rel = p => new URL(p, url).href;
  const [practice, assessment, gens, labs] = await Promise.all([
    course.banks.practice ? import(rel(course.banks.practice)).then(m => m.default) : [],
    course.banks.assessment ? import(rel(course.banks.assessment)).then(m => m.default) : [],
    course.banks.generators ? import(rel(course.banks.generators)) : null,
    course.banks.labs ? import(rel(course.banks.labs)).then(m => m.default) : []
  ]);
  return { course, practice, assessment, generators: gens ? gens.default : [], instantiate: gens ? gens.instantiate : null, labs };
}

// Build the practice pool for a session: authored items + fresh generated variants.
export function practicePool(mod, sessionSeed, perGenerator = 3) {
  const pool = mod.practice.map(r => normalizeItem(r, mod.course, null));
  if (mod.instantiate) for (const g of mod.generators) for (let k = 0; k < perGenerator; k++) pool.push(normalizeItem(mod.instantiate(g, `${sessionSeed}-${k}`), mod.course, null));
  return pool;
}
