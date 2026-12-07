// Achievements, personal records and optional streaks, derived from events.
// Badges reward demonstrated retention, improvement, coverage and consistency, never raw clicks.
import { annotate, STATUS } from "./model.js";
import { dayNumber } from "./dates.js";

export const ACHIEVEMENTS = [
  { id: "baseline", title: "Recon Complete", desc: "Recorded your pre-assessment baseline.", test: c => c.baselineSet },
  { id: "first-recall", title: "Long-Term Recall", desc: "Recalled a concept correctly on a later, scheduled day.", test: c => c.delayedRetrievals >= 1 },
  { id: "recall-10", title: "Memory Palace", desc: "10 successful scheduled reviews.", test: c => c.delayedRetrievals >= 10 },
  { id: "mastery-1", title: "First Mastery", desc: "Met the full mastery gate on one concept.", test: c => c.mastered >= 1 },
  { id: "mastery-5", title: "Five Pillars", desc: "Mastered five concepts.", test: c => c.mastered >= 5 },
  { id: "branch", title: "Branch Complete", desc: "Mastered every concept in one competency.", test: c => c.branchesComplete >= 1 },
  { id: "coverage", title: "Full Map", desc: "Produced evidence on every concept in the course.", test: c => c.total > 0 && c.tested === c.total },
  { id: "transfer-5", title: "Applied Thinker", desc: "Solved five transfer challenges unassisted.", test: c => c.transfers >= 5 },
  { id: "recovery-5", title: "Course Correction", desc: "Corrected five previously missed problem families.", test: c => c.recoveries >= 5 },
  { id: "calibrated", title: "Well Calibrated", desc: "20+ 'Sure' answers with 90%+ of them correct.", test: c => c.sureCount >= 20 && c.sureAccuracy >= 0.9 },
  { id: "consistent", title: "Steady Cadence", desc: "Studied on 5 different days within 14 days.", test: c => c.bestCadence >= 5 },
  { id: "boss-1", title: "Boss Defeated", desc: "Scored at or above target on a held-out boss battle.", test: c => c.bossPasses >= 1 },
  { id: "improved", title: "Level Up, For Real", desc: "Raised a boss battle score by 15+ points.", test: c => c.bossImprovement >= 0.15 },
  { id: "ready", title: "Exam Ready", desc: "Met every readiness check for the course.", test: c => c.ready }
];

export function stats({ attempts, sessions, states, concepts, competencies, baseline, readinessResult, ledger }) {
  const ann = annotate(attempts).filter(a => a.counting);
  const practice = ann.filter(a => a.practiceEvidence);
  const days = [...new Set(practice.map(a => a.day))].sort();
  const dn = days.map(dayNumber);
  let bestCadence = 0;
  for (let i = 0; i < dn.length; i++) { let j = i; while (j + 1 < dn.length && dn[j + 1] - dn[i] < 14) j++; bestCadence = Math.max(bestCadence, j - i + 1); }
  const sure = practice.filter(a => a.confidence === 3);
  const bosses = (sessions || []).filter(s => s.kind === "boss" && s.completedAt).sort((a, b) => a.completedAt - b.completedAt);
  let bossImprovement = 0;
  for (let i = 1; i < bosses.length; i++) bossImprovement = Math.max(bossImprovement, bosses[i].score - Math.min(...bosses.slice(0, i).map(b => b.score)));
  const mastered = concepts.filter(c => [STATUS.MASTERED, STATUS.REVIEW_DUE].includes(states[c.id].status));
  const branchesComplete = competencies.filter(k => { const cs = concepts.filter(c => c.competency === k.id); return cs.length && cs.every(c => mastered.includes(c)); }).length;
  const quests = (sessions || []).filter(s => s.kind === "quest" && s.completedAt && s.answered >= 10);
  return {
    baselineSet: !!(baseline && Object.values(baseline.levels || {}).some(v => v && v !== "unknown")),
    delayedRetrievals: (ledger || []).filter(l => l.reason === "Due review recalled").length,
    recoveries: (ledger || []).filter(l => l.reason === "Misconception corrected").length,
    transfers: practice.filter(a => a.role === "transfer" && a.correct && !a.assisted && a.firstEver).length,
    mastered: mastered.length, branchesComplete,
    tested: concepts.filter(c => states[c.id].status !== STATUS.UNTESTED).length, total: concepts.length,
    sureCount: sure.length, sureAccuracy: sure.length ? sure.filter(a => a.correct).length / sure.length : 0,
    bestCadence, studyDays: days.length,
    bossPasses: readinessResult ? readinessResult.passes : 0,
    bossBest: bosses.length ? Math.max(...bosses.map(b => b.score)) : null,
    bossImprovement, ready: !!(readinessResult && readinessResult.ready),
    bestQuestAccuracy: quests.length ? Math.max(...quests.map(q => q.correct / q.answered)) : null,
    firstAttemptAccuracy: practice.filter(a => a.firstEver).length ? practice.filter(a => a.firstEver && a.correct).length / practice.filter(a => a.firstEver).length : null
  };
}

export const unlocked = s => ACHIEVEMENTS.filter(a => a.test(s)).map(a => a.id);

// Optional streak with grace days: consecutive study days where a gap of up to
// `grace` missed days per 7-day span is forgiven. Never punitive: it is only displayed.
export function streak(attempts, today, graceDaysPerWeek = 1) {
  const days = [...new Set(attempts.map(a => a.day))].map(dayNumber).sort((a, b) => b - a);
  if (!days.length) return { current: 0, best: 0 };
  const t = dayNumber(today);
  const run = (startIdx, from) => {
    let len = 1, graceUsed = 0, prev = days[startIdx];
    for (let i = startIdx + 1; i < days.length; i++) {
      const gap = prev - days[i] - 1;
      if (gap <= 0) { len++; prev = days[i]; continue; }
      const allowance = Math.floor(len / 7 + 1) * graceDaysPerWeek - graceUsed;
      if (gap <= allowance) { graceUsed += gap; len++; prev = days[i]; } else break;
    }
    return len;
  };
  const current = t - days[0] <= 1 + graceDaysPerWeek ? run(0) : 0;
  let best = 0;
  for (let i = 0; i < days.length; i++) best = Math.max(best, run(i));
  return { current, best };
}
