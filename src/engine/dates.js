// Local-calendar-day arithmetic. A "day" is the learner's local date (YYYY-MM-DD).
export function dayKey(ts) {
  const d = new Date(ts);
  const p = n => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
// Whole days since epoch for a YYYY-MM-DD key, timezone-independent (UTC midnight of that date).
export function dayNumber(key) {
  const [y, m, d] = key.split("-").map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86400000);
}
export const dayNumberOf = ts => dayNumber(dayKey(ts));
export function addDays(key, n) {
  const dn = dayNumber(key) + n;
  const d = new Date(dn * 86400000);
  const p = x => String(x).padStart(2, "0");
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}`;
}
