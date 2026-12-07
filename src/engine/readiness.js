// Readiness: coverage of all listed competencies, no unresolved critical gaps, and N independent
// held-out assessments at the target score on different days. Never a probability of passing.
import { STATUS } from "./model.js";
import { dayNumber } from "./dates.js";

export function readiness({ concepts, competencies, states, bossSessions, config, contentProvisional }) {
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

  const passes = (bossSessions || []).filter(s => s.completedAt && s.score >= R.targetScore).sort((a, b) => a.completedAt - b.completedAt);
  // count passes on distinct days separated by >= minDaysBetweenPasses
  const passDays = [];
  for (const p of passes) {
    const d = dayNumber(p.day);
    if (!passDays.length || d - passDays[passDays.length - 1] >= R.minDaysBetweenPasses) passDays.push(d);
  }
  checks.push({ id: "boss", ok: passDays.length >= R.requiredPasses, label: `${R.requiredPasses} held-out boss battles at ${Math.round(R.targetScore * 100)}%+ on separate days`, detail: `${passDays.length} of ${R.requiredPasses}` });

  const ready = checks.every(c => c.ok);
  const limitations = [];
  if (contentProvisional) limitations.push("Course competencies are provisional and not yet confirmed against the official WGU course. Readiness here cannot account for official topics that are missing from this bank.");
  limitations.push("Readiness is a study checkpoint, not a prediction of your objective assessment result.");
  return { ready, checks, limitations, passes: passDays.length };
}
