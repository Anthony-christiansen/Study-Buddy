// Engine defaults. Every number here is a tunable engineering default taken from the
// Learning Science and Gamification Specification. None is a validated WGU criterion.
// Users can override a subset in Settings; see mergeConfig().
export const DEFAULT_CONFIG = Object.freeze({
  // Spaced retrieval: days until the next concept review, by success step.
  reviewIntervalsDays: [1, 3, 7, 14, 30],

  // Mastery gate (per concept).
  mastery: {
    minDistinctVariants: 5,   // distinct items/variants answered unassisted on first attempt
    minDistinctDays: 2,       // across at least this many different study days
    minAccuracy: 0.8,         // first-attempt unassisted accuracy over the evidence window
    windowSize: 12,           // most recent counting attempts considered for accuracy
    requireDelayedRetrieval: true,
    requireTransfer: true
  },

  // Readiness gate (per course).
  readiness: {
    targetScore: 0.85,        // held-out assessment target (configurable)
    requiredPasses: 2,        // independent held-out assessments at/above target
    minDaysBetweenPasses: 1
  },

  // Daily quest composition: due review / weak focus / mixed transfer.
  quest: { minutes: 15, itemsPerMinute: 1, mix: { due: 0.4, weak: 0.4, transfer: 0.2 }, quickMissionItems: 5 },

  // XP (engagement only; never used for mastery).
  xp: {
    newVariantCorrect: 10,
    dueReviewCorrect: 15,
    transferCorrect: 20,
    misconceptionRecovery: 5,
    questComplete: 25,
    bossComplete: 40,
    bossAtTarget: 60,
    maxPerSession: 400
  },

  // Boss battle (held-out comprehensive practice assessment) form size.
  boss: { items: 20 },

  // Baseline (pre-assessment) priority weights. Baseline sets priority only, never mastery.
  baselinePriority: { weak: 3, approaching: 2, unknown: 1.5, competent: 1, strong: 0.5 },

  streaks: { enabled: false, graceDaysPerWeek: 1 },
  effects: { enabled: true }
});

const isObj = v => v && typeof v === "object" && !Array.isArray(v);

export function mergeConfig(base, override) {
  if (!isObj(override)) return base;
  const out = Array.isArray(base) ? base.slice() : { ...base };
  for (const [k, v] of Object.entries(override)) {
    if (!(k in base)) continue; // ignore unknown keys
    if (isObj(base[k])) out[k] = mergeConfig(base[k], v);
    else if (Array.isArray(base[k])) out[k] = Array.isArray(v) && v.every(n => Number.isFinite(n) && n > 0) ? v.slice() : base[k];
    else if (typeof base[k] === typeof v && (typeof v !== "number" || Number.isFinite(v))) out[k] = v;
  }
  return out;
}
