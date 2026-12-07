import { DEFAULT_CONFIG } from "../../src/engine/config.js";
export const cfg = DEFAULT_CONFIG;
let n = 0;
export function att(o) {
  n++;
  const day = o.day || "2026-12-01";
  const [y, m, d] = day.split("-").map(Number);
  return {
    id: o.id || `a${n}`, courseId: o.courseId || "t", itemId: o.itemId || `i${n}`, itemVersion: 1,
    variantKey: o.variantKey || o.itemId || `v${n}`, family: o.family || o.itemId || `f${n}`,
    concept: o.concept || "c1", role: o.role || "practice", mode: o.mode || "quest",
    sessionId: o.sessionId || `s-${day}`, ts: o.ts || new Date(y, m - 1, d, 12, 0, n % 60).getTime(), day,
    correct: o.correct ?? true, assisted: o.assisted ?? false, confidence: o.confidence ?? null, response: null
  };
}
export function memStorage(init = {}) {
  const m = new Map(Object.entries(init));
  return {
    getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k),
    key: i => [...m.keys()][i] ?? null, get length() { return m.size; }, _m: m
  };
}
