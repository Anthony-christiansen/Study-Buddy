// Pre-assessment-first planning: exam-date plan, daily summary and misconception journal.
// Everything is derived from the attempt log and concept states; nothing here is stored.
// The plan never shortens the mastery gate or the review schedule: it only reports what the
// rules require and how that fits the time available.
import { STATUS, annotate } from "./model.js";
import { dayNumber, addDays } from "./dates.js";

const isMastered = s => s.status === STATUS.MASTERED || s.status === STATUS.REVIEW_DUE;

// Earliest calendar day a concept can meet the gate if studied every day from `today`,
// given the evidence it already has. Delayed retrieval needs a scheduled review on a later
// day than the last attempt, so a concept with no evidence needs at least 1 + intervals[0] days.
export function earliestMasteryDay(state, config, today) {
  if (isMastered(state)) return today;
  const t = dayNumber(today);
  // More distinct study days: today counts only if it has no evidence yet.
  const needDays = Math.max(0, config.mastery.minDistinctDays - (state.distinctDays || 0));
  const daysOffset = needDays === 0 ? 0 : (state.lastDay === today ? needDays : needDays - 1);
  // Delayed retrieval: a review on a day after the last attempt and on/after the due day.
  let reviewOffset = 0;
  if (!state.delayedRetrieval) {
    if (!state.lastDay) reviewOffset = config.reviewIntervalsDays[0];
    else reviewOffset = Math.max(0, dayNumber(state.dueDay) - t, dayNumber(state.lastDay) + 1 - t);
  }
  return addDays(today, Math.max(daysOffset, reviewOffset));
}

// Study plan toward an optional exam date. Honest about what cannot be compressed.
// `dailyItems` is the learner's realistic pace (questions a day); the estimate is the later of
// the rules floor and the days needed to answer the remaining new questions at that pace.
export function studyPlan({ concepts, states, config, today, examDate = null, bossPasses = 0, freshBossForms = Infinity, dailyItems = Infinity }) {
  const open = concepts.filter(c => !isMastered(states[c.id]));
  const perConcept = open.map(c => ({ concept: c, earliest: earliestMasteryDay(states[c.id], config, today), state: states[c.id] }));
  const rulesLast = perConcept.reduce((m, x) => (dayNumber(x.earliest) > dayNumber(m) ? x.earliest : m), today);
  const variantsNeeded = perConcept.reduce((n, x) => n + Math.max(0, config.mastery.minDistinctVariants - (x.state.distinctVariants || 0)), 0);
  const paceDays = Number.isFinite(dailyItems) && dailyItems > 0 ? Math.ceil(variantsNeeded / dailyItems) : 0;
  const paceLast = addDays(today, paceDays); // last day of new practice; its reviews follow
  const lastMastery = dayNumber(paceLast) > dayNumber(rulesLast) ? addDays(paceLast, config.reviewIntervalsDays[0]) : rulesLast;
  const passesNeeded = Math.max(0, config.readiness.requiredPasses - bossPasses);
  const gap = Math.max(1, config.readiness.minDaysBetweenPasses);
  // Boss passes start the day after the last concept can be mastered (or today if all are), one per gap.
  const firstBoss = open.length ? addDays(lastMastery, 1) : today;
  const earliestReady = passesNeeded ? addDays(firstBoss, gap * (passesNeeded - 1)) : (open.length ? lastMastery : today);

  const warnings = [];
  let daysLeft = null, itemsPerDay = null, fits = null;
  if (examDate && /^\d{4}-\d{2}-\d{2}$/.test(examDate)) {
    daysLeft = dayNumber(examDate) - dayNumber(today);
    if (daysLeft < 0) warnings.push("The exam date is in the past. Update it on this page.");
    else {
      const studyDays = Math.max(1, daysLeft); // exam day itself is not a study day
      itemsPerDay = Math.ceil(variantsNeeded / studyDays) + Math.ceil(open.length / Math.max(1, studyDays)); // + reviews
      fits = dayNumber(earliestReady) < dayNumber(examDate);
      if (!fits) warnings.push(`Under the rules, the earliest day every readiness check could be met is ${earliestReady}, which is not before your exam date. Studying more per day cannot shorten the required delayed reviews and separate-day boss battles. Prioritise your weakest concepts and treat readiness as unverified.`);
    }
  }
  if (passesNeeded > 0 && freshBossForms < passesNeeded) warnings.push(`Only enough unseen held-out items for ${freshBossForms} more independent boss battle(s); you need ${passesNeeded}.`);
  return { open: open.length, perConcept, earliestReady, rulesFloor: rulesLast, paceDays, dailyItems, passesNeeded, variantsNeeded, daysLeft, itemsPerDay, fits, warnings };
}

// What happened today, from the log. First attempts only, so retries don't inflate it.
export function dailySummary({ concepts, attempts, statesToday, statesBefore, today }) {
  const ann = annotate(attempts).filter(a => a.day === today && a.counting && a.practiceEvidence);
  const firsts = ann.filter(a => a.firstEver);
  const correct = ann.filter(a => a.correct && !a.assisted).length;
  const advanced = concepts.filter(c => statesBefore && rank(statesToday[c.id].status) > rank(statesBefore[c.id].status)).map(c => c.id);
  const slipped = concepts.filter(c => statesBefore && rank(statesToday[c.id].status) < rank(statesBefore[c.id].status)).map(c => c.id);
  const tomorrow = addDays(today, 1);
  const dueTomorrow = concepts.filter(c => statesToday[c.id].dueDay && dayNumber(statesToday[c.id].dueDay) <= dayNumber(tomorrow)).length;
  return { answered: ann.length, newVariants: firsts.length, correct, accuracy: ann.length ? correct / ann.length : null, conceptsTouched: new Set(ann.map(a => a.concept)).size, advanced, slipped, dueTomorrow };
}
function rank(st) { return { untested: 0, weak: 1, developing: 2, "review-due": 3, mastered: 4 }[st] ?? 0; }

// Misconception journal: every missed first attempt (practice or boss), with confidence,
// notes, and whether it has been resolved by later independent success on the same problem
// family (or, failing that, a new variant of the same concept on a later day).
export function misconceptionJournal({ attempts, notes = [], resolvedIds = [] }) {
  const ann = annotate(attempts).filter(a => a.counting);
  const noteBy = new Map(notes.map(n => [n.attemptId, n.text]));
  const manual = new Set(resolvedIds);
  const entries = [];
  for (const a of ann) {
    if (a.correct || a.skipped) continue;
    const later = ann.filter(b => b.ts > a.ts && b.day !== a.day && b.correct && !b.assisted && b.practiceEvidence !== false);
    const byFamily = later.find(b => b.family && b.family === a.family && b.variantKey !== a.variantKey) || later.find(b => b.family && b.family === a.family);
    const byConcept = later.find(b => b.concept === a.concept && b.firstEver);
    const fix = byFamily || byConcept || null;
    entries.push({
      attemptId: a.id, itemId: a.itemId, variantKey: a.variantKey, concept: a.concept, family: a.family, day: a.day, mode: a.mode,
      confident: a.confidence === 3, response: a.response, note: noteBy.get(a.id) || "",
      resolved: manual.has(a.id) || !!fix, resolvedBy: manual.has(a.id) ? "marked" : fix ? (byFamily ? "family" : "concept") : null, resolvedOn: fix ? fix.day : null
    });
  }
  // Open first, confident errors first, newest first.
  return entries.sort((x, y) => (x.resolved - y.resolved) || (y.confident - x.confident) || (dayNumber(y.day) - dayNumber(x.day)));
}
