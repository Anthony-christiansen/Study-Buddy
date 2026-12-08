// XP ledger, derived from events. XP is an engagement signal only; it never feeds mastery.
// Anti-farming: XP only for first-ever exposure to a variant, at most one award per
// variant family per session, and a per-session cap.
import { annotate } from "./model.js";
import { dayNumber } from "./dates.js";
import { lectureXp } from "../lecture/model.js";

// listeningEvents (v2.3.0): Lecture Mode events; they add modest, capped engagement XP only.
export function deriveXp(attempts, sessions, config, listeningEvents = []) {
  const X = config.xp;
  const ann = annotate(attempts);
  const ledger = [];
  const perSession = new Map();
  const familyAwarded = new Set();
  const conceptLast = new Map();      // concept -> {day, dueDay-ish via last success step}
  const missedFamilies = new Set();
  const recovered = new Set();

  // Track concept due days with a lightweight replay (same rule as model: review = later day & >= due)
  const intervals = config.reviewIntervalsDays;

  const award = (a, amount, reason) => {
    const used = perSession.get(a.sessionId) || 0;
    const grant = Math.max(0, Math.min(amount, X.maxPerSession - used));
    if (grant <= 0) return;
    perSession.set(a.sessionId, used + grant);
    ledger.push({ ts: a.ts, amount: grant, reason, ref: a.itemId, sessionId: a.sessionId, courseId: a.courseId });
  };

  for (const a of ann) {
    if (!a.counting) continue;
    const st = conceptLast.get(a.concept);
    const dn = dayNumber(a.day);
    const isReview = !!st && dn > st.dayN && dn >= st.dueN;
    const success = a.correct && !a.assisted;

    if (a.mode !== "boss") {
      const famKey = `${a.sessionId}|${a.family}`;
      if (success && !familyAwarded.has(famKey)) {
        let amt = 0, reason = "";
        if (isReview && a.practiceEvidence) { amt = X.dueReviewCorrect; reason = "Due review recalled"; }
        else if (a.firstEver && a.role === "transfer") { amt = X.transferCorrect; reason = "Transfer challenge solved"; }
        else if (a.firstEver) { amt = X.newVariantCorrect; reason = "New variant correct"; }
        if (amt) { familyAwarded.add(famKey); award(a, amt, reason); }
      }
      if (!a.correct) missedFamilies.add(a.family);
      else if (success && missedFamilies.has(a.family) && a.firstEver) {
        const rk = `${a.sessionId}|rec|${a.family}`;
        if (!recovered.has(rk)) { recovered.add(rk); missedFamilies.delete(a.family); award(a, X.misconceptionRecovery, "Misconception corrected"); }
      }
    }

    // replay schedule for review detection
    if (a.practiceEvidence) {
      if (!st) conceptLast.set(a.concept, { dayN: dn, step: 0, dueN: dn + (success ? intervals[0] : 1) });
      else {
        let step = st.step, dueN = st.dueN;
        if (!a.correct) { step = Math.max(0, step - 1); dueN = dn + 1; }
        else if (a.assisted) { step = Math.max(0, step - 1); dueN = dn + intervals[step]; }
        else if (isReview) { step = Math.min(intervals.length - 1, step + 1); dueN = dn + intervals[step]; }
        conceptLast.set(a.concept, { dayN: dn, step, dueN });
      }
    }
  }

  for (const s of sessions || []) {
    if (!s.completedAt) continue;
    const fake = { ts: s.completedAt, sessionId: s.id, itemId: s.kind, courseId: s.courseId };
    if (s.kind === "quest" && s.answered >= Math.min(5, s.planned || 5)) award(fake, X.questComplete, "Daily quest complete");
    if (s.kind === "boss") {
      award(fake, X.bossComplete, "Boss battle completed");
      if (s.score >= config.readiness.targetScore) award(fake, X.bossAtTarget, "Boss defeated at target");
    }
  }
  if (config.lecture) ledger.push(...lectureXp(listeningEvents, config));
  ledger.sort((a, b) => a.ts - b.ts);
  return ledger;
}

export const totalXp = ledger => ledger.reduce((s, e) => s + e.amount, 0);

// Level n starts at 50*n*(n-1) XP: 0, 100, 300, 600, 1000 ...
export function levelFor(xp) {
  let n = 1;
  while (50 * (n + 1) * n <= xp) n++;
  const floor = 50 * n * (n - 1), next = 50 * (n + 1) * n;
  return { level: n, floor, next, into: xp - floor, span: next - floor, progress: (xp - floor) / (next - floor) };
}

const TITLES = ["Novice", "Apprentice", "Analyst I", "Analyst II", "Analyst III", "Senior Analyst", "Lead Analyst", "Principal", "Expert", "Master"];
export const titleFor = level => TITLES[Math.min(TITLES.length - 1, Math.floor((level - 1) / 2))];
