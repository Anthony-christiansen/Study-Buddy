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
    minDaysBetweenPasses: 1,
    // Independence (rules v2): a passing form only counts if few of its items were already seen in
    // an earlier boss battle, and if it shares few problem families with the other counted passes.
    maxReusedShare: 0.2,
    maxOverlapShare: 0.2,
    minFormItems: 15          // shorter forms are too small to count as comprehensive evidence
  },

  // Daily quest composition: due review / weak focus / mixed transfer.
  // The transfer share is the remainder: 1 - due - weak (0.2 by default).
  quest: { minutes: 15, itemsPerMinute: 1, mix: { due: 0.4, weak: 0.4 }, quickMissionItems: 5 },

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

  // Lecture Mode (v2.3.0). Listening is exposure, not evidence: it earns modest engagement XP only.
  lecture: {
    firstCompleteXp: 10,      // first completion of a lecture
    repeatXp: 3,              // a later re-listen, spaced at least repeatMinGapDays after the last award
    repeatMinGapDays: 3,
    maxRepeatAwards: 2,       // per lecture, ever
    dailyXpCap: 30,           // all lecture XP in one day
    minHeardShare: 0.6        // a chapter counts as heard only if this share of it was actually played
  },

  streaks: { enabled: false, graceDaysPerWeek: 1 },
  effects: { enabled: true }
});

const isObj = v => v && typeof v === "object" && !Array.isArray(v);

// Version of the learning-engine rules. Bump when a change alters how existing evidence is
// interpreted (mastery, scheduling, readiness), and add an entry to RULES_HISTORY.
export const RULES_VERSION = 2;
export const RULES_HISTORY = [
  { version: 1, since: "2.0.0", summary: "Mastery gate, 1/3/7/14/30-day reviews, readiness = N passes at target on separate days." },
  { version: 2, since: "2.2.0", summary: "Readiness counts a boss pass only if it is independent: at most 20% of its items seen in earlier battles and at most 20% problem-family overlap with other counted passes. Earlier passes are re-evaluated under this rule." }
];

// Allowed ranges for every tunable number. Used by mergeConfig (so imported or hand-edited
// settings cannot produce impossible rules) and by the Settings form.
export const CONFIG_RULES = {
  "mastery.minDistinctVariants": { min: 1, max: 30, int: true },
  "mastery.minDistinctDays": { min: 1, max: 30, int: true },
  "mastery.minAccuracy": { min: 0.5, max: 1 },
  "mastery.windowSize": { min: 3, max: 100, int: true },
  "readiness.targetScore": { min: 0.5, max: 1 },
  "readiness.requiredPasses": { min: 1, max: 5, int: true },
  "readiness.minDaysBetweenPasses": { min: 0, max: 30, int: true },
  "readiness.maxReusedShare": { min: 0, max: 0.5 },
  "readiness.maxOverlapShare": { min: 0, max: 0.5 },
  "readiness.minFormItems": { min: 5, max: 60, int: true },
  "quest.minutes": { min: 5, max: 120, int: true },
  "quest.itemsPerMinute": { min: 0.25, max: 4 },
  "quest.mix.due": { min: 0, max: 1 },
  "quest.mix.weak": { min: 0, max: 1 },
  "quest.quickMissionItems": { min: 3, max: 30, int: true },
  "xp.*": { min: 0, max: 1000, int: true },
  "boss.items": { min: 5, max: 60, int: true },
  "baselinePriority.*": { min: 0, max: 10 },
  "streaks.graceDaysPerWeek": { min: 0, max: 3, int: true },
  "lecture.firstCompleteXp": { min: 0, max: 50, int: true },
  "lecture.repeatXp": { min: 0, max: 50, int: true },
  "lecture.repeatMinGapDays": { min: 1, max: 60, int: true },
  "lecture.maxRepeatAwards": { min: 0, max: 10, int: true },
  "lecture.dailyXpCap": { min: 0, max: 200, int: true },
  "lecture.minHeardShare": { min: 0.3, max: 1 }
};

export function ruleFor(path) {
  return CONFIG_RULES[path] || CONFIG_RULES[path.replace(/\.[^.]+$/, ".*")] || null;
}

function validNumber(path, v) {
  if (typeof v !== "number" || !Number.isFinite(v)) return false;
  const r = ruleFor(path);
  if (!r) return true;
  return v >= r.min && v <= r.max && (!r.int || Number.isInteger(v));
}

function validIntervals(v) {
  return Array.isArray(v) && v.length >= 2 && v.length <= 12 &&
    v.every(n => Number.isInteger(n) && n >= 1 && n <= 365) &&
    v.every((n, i) => i === 0 || n > v[i - 1]);
}

// Merge user overrides into the defaults. Unknown keys and out-of-range or wrongly typed
// values are ignored (the default stays); `problems` collects what was rejected.
export function mergeConfig(base, override, problems = [], prefix = "") {
  if (!isObj(override)) return base;
  const out = { ...base };
  for (const [k, v] of Object.entries(override)) {
    const path = prefix ? `${prefix}.${k}` : k;
    if (!(k in base)) { problems.push({ path, reason: "unknown setting" }); continue; }
    if (isObj(base[k])) { out[k] = mergeConfig(base[k], v, problems, path); continue; }
    if (Array.isArray(base[k])) {
      if (path === "reviewIntervalsDays" && validIntervals(v)) out[k] = v.slice();
      else problems.push({ path, reason: "must be 2–12 increasing whole numbers of days (1–365)" });
      continue;
    }
    if (typeof base[k] === "boolean") { if (typeof v === "boolean") out[k] = v; else problems.push({ path, reason: "must be true or false" }); continue; }
    if (typeof base[k] === "number") {
      if (validNumber(path, v)) out[k] = v;
      else { const r = ruleFor(path); problems.push({ path, reason: r ? `must be ${r.int ? "a whole number " : ""}between ${r.min} and ${r.max}` : "must be a number" }); }
      continue;
    }
    problems.push({ path, reason: "unsupported value" });
  }
  // Cross-field rules (top level only).
  if (!prefix) {
    const mix = out.quest.mix;
    if (mix.due + mix.weak > 1 + 1e-9) { problems.push({ path: "quest.mix", reason: "due + weak shares cannot exceed 1" }); out.quest = { ...out.quest, mix: base.quest.mix }; }
    if (out.mastery.windowSize < out.mastery.minDistinctVariants) { problems.push({ path: "mastery.windowSize", reason: "must be at least the number of distinct variants required" }); out.mastery = { ...out.mastery, windowSize: Math.max(base.mastery.windowSize, out.mastery.minDistinctVariants) }; }
  }
  return out;
}

// Convenience: validate an override object without merging.
export function configProblems(override, base = DEFAULT_CONFIG) {
  const problems = []; mergeConfig(base, override, problems); return problems;
}
