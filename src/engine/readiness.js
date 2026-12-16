// Readiness: coverage of all listed competencies, no unresolved critical gaps, and N independent
// held-out assessments at the target score on different days. Never a probability of passing.
import { STATUS } from "./model.js";
import { dayNumber } from "./dates.js";

// Evaluate every completed boss battle for independence (rules v2). A pass counts only if:
//  - its score is at or above the target and the form was large enough;
//  - few of its items were already seen in any EARLIER boss battle (exposure, not just passes),
//    including battles that were started and left unfinished: an item shown is an item seen (SB25-09);
//  - it shares few problem families with each pass already counted;
//  - it falls on a later day than the previous counted pass (minDaysBetweenPasses).
// Items come from the boss attempts themselves, so older sessions are re-evaluated too.
export function evaluateBossSessions({ sessions, attempts, config }) {
  const R = config.readiness;
  const done = (sessions || []).filter(s => s.kind === "boss" && s.completedAt).sort((a, b) => a.completedAt - b.completedAt);
  const bySession = new Map();
  for (const a of attempts || []) if (a.mode === "boss") {
    if (!bySession.has(a.sessionId)) bySession.set(a.sessionId, []);
    bySession.get(a.sessionId).push(a);
  }
  // Items shown in boss battles that were never submitted (abandoned or still open).
  const unfinished = (sessions || []).filter(s => s.kind === "boss" && !s.completedAt && Array.isArray(s.shown) && s.shown.length);
  const seen = new Set();
  const counted = [];
  const out = [];
  for (const s of done) {
    const list = bySession.get(s.id) || [];
    const items = [...new Set(list.map(a => a.itemId))];
    for (const u of unfinished) if (u.id !== s.id && u.startedAt < s.completedAt) for (const i of u.shown) seen.add(i);
    const fams = new Set(list.map(a => a.family || a.itemId));
    const reused = items.filter(i => seen.has(i)).length;
    const reusedShare = items.length ? reused / items.length : 1;
    let overlapShare = 0;
    for (const c of counted) {
      const shared = [...fams].filter(f => c.fams.has(f)).length;
      overlapShare = Math.max(overlapShare, fams.size ? shared / fams.size : 1);
    }
    const day = dayNumber(s.day);
    const last = counted[counted.length - 1];
    const reasons = [];
    const atTarget = (s.score ?? 0) >= R.targetScore;
    if (!atTarget) reasons.push(`below the ${Math.round(R.targetScore * 100)}% target`);
    if (items.length < R.minFormItems) reasons.push(items.length ? `only ${items.length} items (needs ${R.minFormItems})` : "no item record");
    if (reusedShare > R.maxReusedShare) reasons.push(`${reused} of ${items.length} items were already seen in earlier battles`);
    if (overlapShare > R.maxOverlapShare) reasons.push(`${Math.round(overlapShare * 100)}% problem-family overlap with a counted pass`);
    if (last && day - last.day < Math.max(1, R.minDaysBetweenPasses)) reasons.push("same day as a counted pass");
    const ok = reasons.length === 0;
    if (ok) counted.push({ id: s.id, day, fams });
    out.push({ id: s.id, day: s.day, completedAt: s.completedAt, score: s.score, items: items.length, reused, reusedShare, overlapShare, atTarget, counts: ok, reasons, rulesVersion: s.rulesVersion ?? 1, contentVersion: s.contentVersion ?? null });
    for (const i of items) seen.add(i);
  }
  return out;
}

export function readiness({ concepts, competencies, states, bossSessions, attempts, config, contentProvisional }) {
  const R = config.readiness;
  const checks = [];
  const untested = concepts.filter(c => states[c.id].status === STATUS.UNTESTED);
  const weak = concepts.filter(c => states[c.id].status === STATUS.WEAK || states[c.id].lapsed);
  const notMastered = concepts.filter(c => ![STATUS.MASTERED, STATUS.REVIEW_DUE].includes(states[c.id].status));
  const compsCovered = competencies.filter(k => concepts.filter(c => c.competency === k.id).every(c => states[c.id].status !== STATUS.UNTESTED));

  checks.push({ id: "coverage", ok: untested.length === 0, label: "Every concept has practice evidence", detail: untested.length ? `${untested.length} concept(s) untested` : "All concepts tested" });
  checks.push({ id: "competencies", ok: compsCovered.length === competencies.length, label: "Every competency covered", detail: `${compsCovered.length} of ${competencies.length}` });
  checks.push({ id: "gaps", ok: weak.length === 0 && untested.length < concepts.length, label: "No unresolved weak or lapsed concepts", detail: weak.length ? weak.map(c => c.title).join(", ") : "None" });
  checks.push({ id: "mastery", ok: notMastered.length === 0, label: "Every concept meets the mastery gate", detail: `${concepts.length - notMastered.length} of ${concepts.length} mastered` });

  const evals = evaluateBossSessions({ sessions: bossSessions, attempts, config });
  const independent = evals.filter(e => e.counts);
  const passedButNotCounted = evals.filter(e => e.atTarget && !e.counts).length;
  checks.push({ id: "boss", ok: independent.length >= R.requiredPasses, label: `${R.requiredPasses} independent held-out boss battles at ${Math.round(R.targetScore * 100)}%+ on separate days`,
    detail: `${independent.length} of ${R.requiredPasses}` + (passedButNotCounted ? ` (${passedButNotCounted} passing battle${passedButNotCounted === 1 ? "" : "s"} not independent enough to count)` : "") });

  const ready = checks.every(c => c.ok);
  const limitations = [];
  if (contentProvisional) limitations.push("The official topic weights and passing score are not published, so readiness here cannot account for how the real assessment weights each module.");
  limitations.push("Readiness is a study checkpoint, not a prediction of your objective assessment result.");
  return { ready, checks, limitations, passes: independent.length, bossEvaluations: evals };
}
