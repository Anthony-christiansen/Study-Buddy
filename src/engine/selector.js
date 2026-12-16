// Session builder: chooses which items to practice next. Deterministic for a given seed.
import { rng, shuffle } from "./rng.js";
import { STATUS, annotate } from "./model.js";
import { dayNumber } from "./dates.js";

// Priority of a concept: baseline gap weight x evidence gap, plus due / misconception boosts.
export function conceptPriority(concept, state, baselineLevel, config) {
  const w = config.baselinePriority[baselineLevel || "unknown"] ?? config.baselinePriority.unknown;
  if (state.status === STATUS.MASTERED) return 0.05 * w;
  let gap;
  switch (state.status) {
    case STATUS.UNTESTED: gap = 1.0; break;
    case STATUS.WEAK: gap = 1.3; break;
    case STATUS.REVIEW_DUE: gap = 0.6; break;
    default: gap = 0.9 - 0.4 * (state.accuracy ?? 0);
  }
  let p = w * gap;
  if (state.lapsed) p += 1;
  p += 0.5 * Math.min(state.misconceptions, 3);
  return Math.round(p * 1000) / 1000;
}

export function rankConcepts(concepts, states, baseline, config) {
  return concepts
    .map(c => ({ concept: c, state: states[c.id], priority: conceptPriority(c, states[c.id], baseline?.[c.competency], config) }))
    .sort((a, b) => b.priority - a.priority || a.concept.order - b.concept.order);
}

// Pick an item for a concept: prefer unseen variants (new evidence), avoid families already
// used this session, avoid items answered correctly in the last 3 days.
export function pickItem(pool, conceptId, ctx, rand, opts = {}) {
  const { usedFamilies, seenVariants, recentCorrect } = ctx;
  let cands = pool.filter(it => it.concept === conceptId && !usedFamilies.has(it.family));
  if (opts.role) {
    const r = cands.filter(it => it.role === opts.role);
    if (r.length) cands = r;
  }
  if (!cands.length) return null;
  // Adaptive difficulty: prefer items near the learner's current level for this concept
  // (a soft preference; freshness still dominates).
  const target = opts.targetDifficulty;
  const diff = it => (target == null ? 0 : 0.6 * Math.abs((it.difficulty || 2) - target));
  const score = it => (seenVariants.has(it.variantKey) ? 2 : 0) + (recentCorrect.has(it.variantKey) ? 3 : 0) + diff(it) + rand() * 0.9;
  return cands.slice().sort((a, b) => score(a) - score(b))[0];
}

// Difficulty (1–3) to aim for, from the concept's evidence: consolidate when weak, stretch when solid.
export function targetDifficulty(state) {
  if (!state) return 2;
  switch (state.status) {
    case STATUS.WEAK: return 1;
    case STATUS.UNTESTED: return 2;
    case STATUS.MASTERED: case STATUS.REVIEW_DUE: return 3;
    default: return state.accuracy != null && state.accuracy >= 0.8 ? 3 : 2;
  }
}

// Build a daily quest / mission. `pool` must already contain concrete variants
// (authored items plus generated variants, each with a variantKey).
export function buildSession({ concepts, states, baseline, pool, attempts, config, seed, count, today, focusConcept = null }) {
  const rand = rng(seed);
  const ann = annotate(attempts);
  const todayN = dayNumber(today);
  const seenVariants = new Set(ann.map(a => a.variantKey));
  const recentCorrect = new Set(ann.filter(a => a.correct && todayN - dayNumber(a.day) < 3).map(a => a.variantKey));
  const ctx = { usedFamilies: new Set(), seenVariants, recentCorrect };
  const picked = [];
  const td = cid => ({ targetDifficulty: targetDifficulty(states?.[cid]) });
  const add = (it, slot) => { if (it && !picked.some(p => p.item.variantKey === it.variantKey)) { picked.push({ item: it, slot }); ctx.usedFamilies.add(it.family); return true; } return false; };

  if (focusConcept) {
    for (let i = 0; i < count; i++) {
      const role = i === count - 1 ? "transfer" : null;
      if (!add(pickItem(pool, focusConcept, ctx, rand, { role, ...td(focusConcept) }), "focus")) break;
    }
    return picked;
  }

  const ranked = rankConcepts(concepts, states, baseline, config);
  const mix = config.quest.mix;
  // Transfer gets whatever share due + weak leave (as the Settings page describes).
  const nDue = Math.min(count, Math.round(count * mix.due));
  const nWeak = Math.min(count - nDue, Math.round(count * mix.weak));
  const nTransfer = count - nDue - nWeak;

  // 1) due retrieval (oldest due first)
  const due = concepts.filter(c => states[c.id].isDue).sort((a, b) => dayNumber(states[a.id].dueDay) - dayNumber(states[b.id].dueDay));
  for (const c of due) { if (picked.length >= nDue) break; add(pickItem(pool, c.id, ctx, rand, td(c.id)), "due"); }

  // 2) weak / untested focus, round-robin over the top-priority concepts (prevents starvation)
  const focus = ranked.filter(r => r.state.status !== STATUS.MASTERED).map(r => r.concept);
  // Unused due-review slots go to weak-area practice instead of leaving the quest short.
  const target = count - nTransfer;
  let guard = 0;
  while (picked.length < target && focus.length && guard++ < 200) {
    const c = focus[guard % Math.min(focus.length, 4)];
    add(pickItem(pool, c.id, ctx, rand, td(c.id)), "weak");
    if (guard > focus.length * 6) break;
  }

  // 3) mixed transfer: interleave across concepts that already have some evidence
  const mixed = shuffle(concepts.filter(c => states[c.id].status !== STATUS.UNTESTED), rand);
  for (const c of mixed.length ? mixed : shuffle(concepts, rand)) {
    if (picked.length >= count) break;
    add(pickItem(pool, c.id, ctx, rand, { role: "transfer", ...td(c.id) }), "transfer");
  }
  // 4) backfill with anything useful, cycling through concepts until full or nothing new fits
  for (let progress = true; picked.length < count && progress;) {
    progress = false;
    for (const r of ranked) { if (picked.length >= count) break; if (add(pickItem(pool, r.concept.id, ctx, rand, td(r.concept.id)), "mixed")) progress = true; }
  }

  return interleave(picked, rand);
}

// Order so consecutive items come from different concepts where possible.
export function interleave(list, rand) {
  const rest = shuffle(list, rand);
  const out = [];
  while (rest.length) {
    const prev = out[out.length - 1];
    let i = rest.findIndex(x => !prev || x.item.concept !== prev.item.concept);
    if (i < 0) i = 0;
    out.push(rest.splice(i, 1)[0]);
  }
  return out;
}

// Held-out boss form: stratified by concept, preferring items never seen in earlier bosses.
// `sessions` (optional): items shown in earlier boss battles that were never submitted count as seen (SB25-09).
export function buildBossForm(bank, attempts, size, seed, sessions = []) {
  const rand = rng(seed);
  const seen = new Set(attempts.filter(a => a.mode === "boss").map(a => a.itemId));
  for (const s of sessions || []) if (s && s.kind === "boss" && Array.isArray(s.shown)) for (const i of s.shown) seen.add(i);
  const byConcept = new Map();
  for (const it of shuffle(bank, rand)) {
    if (!byConcept.has(it.concept)) byConcept.set(it.concept, []);
    byConcept.get(it.concept).push(it);
  }
  // Phase 1 draws only unseen items, round-robin across concepts (stratified coverage).
  // Phase 2 tops up with previously seen items only if the unseen pool runs out; that reuse is
  // reported so the UI can say the score is weaker independent evidence.
  const form = [];
  const order = shuffle([...byConcept.keys()], rand);
  for (const phaseSeen of [false, true]) {
    const lists = order.map(k => byConcept.get(k).filter(it => seen.has(it.id) === phaseSeen));
    let progress = true;
    while (form.length < size && progress) {
      progress = false;
      for (const arr of lists) { if (form.length >= size) break; if (arr.length) { form.push(arr.shift()); progress = true; } }
    }
  }
  const reused = form.filter(it => seen.has(it.id)).length;
  return { items: shuffle(form, rand), reused };
}
