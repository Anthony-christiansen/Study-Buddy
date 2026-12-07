// Learner model: derives every concept's state from the append-only attempt log.
// Nothing here is stored; it is recomputed from events, so it is transparent and testable.
//
// Attempt event (see docs/DATA_MODEL.md):
// { id, courseId, itemId, itemVersion, variantKey, family, concept, role, mode, sessionId,
//   ts, day, correct, assisted, confidence, response }
import { dayNumber } from "./dates.js";

// Mark which attempts count. Only the first attempt on a variant within a session counts;
// same-session retries teach but do not establish retention. Boss (held-out) and test-out
// attempts are kept out of practice mastery evidence.
export function annotate(attempts) {
  const sorted = attempts.slice().sort((a, b) => a.ts - b.ts || String(a.id).localeCompare(String(b.id)));
  const seenInSession = new Set();
  const seenEver = new Set();
  return sorted.map(a => {
    const sk = `${a.sessionId}|${a.variantKey}`;
    const counting = !seenInSession.has(sk);
    seenInSession.add(sk);
    const firstEver = !seenEver.has(a.variantKey);
    seenEver.add(a.variantKey);
    const practiceEvidence = a.mode !== "boss" && a.role !== "assessment";
    return { ...a, counting, firstEver, practiceEvidence };
  });
}

export const STATUS = Object.freeze({
  UNTESTED: "untested",
  WEAK: "weak",
  DEVELOPING: "developing",
  MASTERED: "mastered",
  REVIEW_DUE: "review-due"
});

export const STATUS_LABEL = {
  untested: "Untested",
  weak: "Needs work",
  developing: "Developing",
  mastered: "Mastered",
  "review-due": "Mastered · review due"
};

function emptyState(concept) {
  return {
    concept, counting: 0, evidence: [], distinctVariants: 0, distinctDays: 0, accuracy: null,
    delayedRetrieval: false, transferPassed: false, step: -1, dueDay: null, lastDay: null,
    isDue: false, lapses: 0, misconceptions: 0, masteredOnce: false, status: STATUS.UNTESTED,
    missing: [], recentFirstAttempts: []
  };
}

// Replays attempts for one concept and returns its state on `today` (a YYYY-MM-DD key).
export function conceptState(conceptId, annotated, config, today) {
  const cfg = config.mastery;
  const intervals = config.reviewIntervalsDays;
  const s = emptyState(conceptId);
  const todayN = dayNumber(today);
  const evidence = [];             // first-ever, unassisted, practice attempts
  const days = new Set();
  let lastReviewFailed = false;

  for (const a of annotated) {
    if (a.concept !== conceptId || !a.counting || !a.practiceEvidence) continue;
    s.counting++;
    const dn = dayNumber(a.day);
    const priorDayN = s.lastDay ? dayNumber(s.lastDay) : null;
    const isReview = s.dueDay !== null && priorDayN !== null && dn > priorDayN && dn >= dayNumber(s.dueDay);
    const success = a.correct && !a.assisted;

    // --- scheduling ---
    if (s.step < 0) {
      s.step = 0;
      s.dueDay = addDayN(dn, success ? intervals[0] : 1);
    } else if (!a.correct) {
      s.step = Math.max(0, s.step - 1);
      s.dueDay = addDayN(dn, 1);
      if (isReview) { lastReviewFailed = true; if (s.masteredOnce) s.lapses++; }
    } else if (a.assisted) {
      s.step = Math.max(0, s.step - 1);
      s.dueDay = addDayN(dn, intervals[s.step]);
    } else if (isReview) {
      s.step = Math.min(intervals.length - 1, s.step + 1);
      s.dueDay = addDayN(dn, intervals[s.step]);
      lastReviewFailed = false;
    }
    // early (not-yet-due) correct practice leaves the schedule unchanged

    if (a.confidence === 3 && !a.correct) s.misconceptions++;
    if (a.confidence === 3 && success && s.misconceptions > 0 && a.firstEver) s.misconceptions = Math.max(0, s.misconceptions - 1);

    // --- mastery evidence: first-ever exposure to a variant, unassisted ---
    if (a.firstEver && !a.assisted) {
      evidence.push(a);
      days.add(a.day);
      if (isReview && a.correct) s.delayedRetrieval = true;
      if (a.role === "transfer" && a.correct) s.transferPassed = true;
    }
    s.lastDay = a.day;

    // re-evaluate gate after each attempt so "masteredOnce" reflects history
    if (gateMet(evidence, days, s, cfg)) s.masteredOnce = true;
  }

  s.evidence = evidence;
  s.distinctVariants = new Set(evidence.map(e => e.variantKey)).size;
  s.distinctDays = days.size;
  const win = evidence.slice(-cfg.windowSize);
  s.accuracy = win.length ? win.filter(e => e.correct).length / win.length : null;
  s.recentFirstAttempts = win;
  s.isDue = s.dueDay !== null && todayN >= dayNumber(s.dueDay);
  s.missing = missingCriteria(evidence, days, s, cfg);

  if (s.counting === 0) s.status = STATUS.UNTESTED;
  else if (s.missing.length === 0 && !lastReviewFailed) s.status = s.isDue ? STATUS.REVIEW_DUE : STATUS.MASTERED;
  else if (s.accuracy !== null && s.accuracy < 0.6) s.status = STATUS.WEAK;
  else s.status = STATUS.DEVELOPING;
  s.lapsed = lastReviewFailed && s.masteredOnce;
  return s;
}

function addDayN(dn, n) {
  const d = new Date((dn + n) * 86400000);
  const p = x => String(x).padStart(2, "0");
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}`;
}

function gateMet(evidence, days, s, cfg) {
  return missingCriteria(evidence, days, s, cfg).length === 0;
}

function missingCriteria(evidence, days, s, cfg) {
  const out = [];
  const distinct = new Set(evidence.map(e => e.variantKey)).size;
  if (distinct < cfg.minDistinctVariants) out.push(`${cfg.minDistinctVariants - distinct} more new variant${cfg.minDistinctVariants - distinct === 1 ? "" : "s"} answered unassisted`);
  if (days.size < cfg.minDistinctDays) out.push(`evidence on ${cfg.minDistinctDays - days.size} more study day${cfg.minDistinctDays - days.size === 1 ? "" : "s"}`);
  const win = evidence.slice(-cfg.windowSize);
  const acc = win.length ? win.filter(e => e.correct).length / win.length : 0;
  if (acc < cfg.minAccuracy) out.push(`first-attempt accuracy ${Math.round(acc * 100)}% (needs ${Math.round(cfg.minAccuracy * 100)}%)`);
  if (cfg.requireDelayedRetrieval && !s.delayedRetrieval) out.push("a successful delayed review on a later day");
  if (cfg.requireTransfer && !s.transferPassed) out.push("a correct transfer (applied) item");
  return out;
}

export function allConceptStates(concepts, attempts, config, today) {
  const ann = annotate(attempts);
  const out = {};
  for (const c of concepts) out[c.id] = conceptState(c.id, ann, config, today);
  return out;
}

// Coverage, mastery and readiness are kept deliberately separate.
export function courseSummary(concepts, states) {
  const n = concepts.length || 1;
  const tested = concepts.filter(c => states[c.id].status !== STATUS.UNTESTED).length;
  const mastered = concepts.filter(c => [STATUS.MASTERED, STATUS.REVIEW_DUE].includes(states[c.id].status)).length;
  const due = concepts.filter(c => states[c.id].isDue).length;
  const weak = concepts.filter(c => states[c.id].status === STATUS.WEAK).length;
  return { total: concepts.length, tested, mastered, due, weak, coverage: tested / n, masteryShare: mastered / n };
}
