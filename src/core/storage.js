// Browser-local persistence with per-course namespaces, schema versions, safe merge import,
// automatic backups and corruption recovery. Legacy keys (e.g. studybuddy.d361.v1) are never
// modified by the platform except by an explicit "replace" restore the user confirms.
import { sanitizeListening, mergeListening, emptyListening } from "../lecture/model.js";

export const PREFIX = "studybuddy.";
export const PLATFORM_KEY = "studybuddy.platform.v2";
export const BACKUP_PREFIX = "studybuddy.backup.";
export const CORRUPT_PREFIX = "studybuddy.corrupt.";
export const COURSE_SCHEMA = 2;
export const EXPORT_SCHEMA = 1;
export const MAX_BACKUPS = 5;
export const courseKey = id => `studybuddy.course.${id}.v2`;

export function emptyCourse(id) {
  return { schema: COURSE_SCHEMA, courseId: id, attempts: [], sessions: [], baseline: { levels: {}, overall: "", takenOn: "", notes: "", updatedAt: 0 }, labs: {}, completion: null, listening: emptyListening() };
}
export function emptyPlatform() {
  return { schema: 2, activeCourse: null, settings: {}, createdAt: Date.now() };
}

const isStr = v => typeof v === "string";
const isObj = v => v !== null && typeof v === "object" && !Array.isArray(v);
const isNum = v => typeof v === "number" && Number.isFinite(v);

export function validAttempt(a) {
  return a && isStr(a.id) && isStr(a.itemId) && isStr(a.variantKey) && isStr(a.concept) && isStr(a.sessionId)
    && isNum(a.ts) && isStr(a.day) && /^\d{4}-\d{2}-\d{2}$/.test(a.day) && typeof a.correct === "boolean"
    && typeof a.assisted === "boolean" && (a.confidence == null || [1, 2, 3].includes(a.confidence));
}
export function validSession(s) {
  return s && isStr(s.id) && isStr(s.kind) && isNum(s.startedAt)
    && (s.shown == null || (Array.isArray(s.shown) && s.shown.every(isStr)));
}
const BASE_LEVELS = new Set(["unknown", "weak", "approaching", "competent", "strong"]);
const strArr = v => Array.isArray(v) && v.every(isStr);
export function validActiveSession(a) {
  return isObj(a) && isStr(a.id) && isStr(a.kind) && strArr(a.items) && Number.isInteger(a.index) && a.index >= 0 && (a.slots == null || Array.isArray(a.slots));
}
export function validActiveBoss(a) {
  return isObj(a) && isStr(a.id) && strArr(a.items) && a.items.length > 0 && isObj(a.responses) && (a.flags == null || isObj(a.flags))
    && Number.isInteger(a.index) && a.index >= 0 && a.index < a.items.length && isNum(a.startedAt) && (a.shown == null || strArr(a.shown));
}

export function createStore(ls) {
  const notices = [];
  let lastFail = 0, lastFailText = "";
  const raw = k => { try { return ls.getItem(k); } catch { return null; } };
  const write = (k, v) => {
    try { ls.setItem(k, v); return true; }
    catch (e) {
      const text = `Could not save (${e && e.name === "QuotaExceededError" ? "storage full" : "storage unavailable"}). Export a backup now.`;
      // Report a failed save at once (listening saves every few seconds); repeat it at most once a minute.
      const now = Date.now();
      if (!lastFail || now - lastFail > 60000 || lastFailText !== text) {
        lastFail = now; lastFailText = text; store.failedSaves++;
        if (typeof store.onNotice === "function") { try { store.onNotice({ level: "error", text }); } catch { notices.push({ level: "error", text }); } }
        else notices.push({ level: "error", text });
      } else store.failedSaves++;
      return false;
    }
  };
  const keys = () => { const out = []; try { for (let i = 0; i < ls.length; i++) out.push(ls.key(i)); } catch { /* ignore */ } return out.filter(Boolean); };

  function readJson(k, fallback) {
    const r = raw(k);
    if (r == null) return fallback();
    try {
      const v = JSON.parse(r);
      if (v && typeof v === "object") return v;
      throw new Error("not an object");
    } catch {
      // keep the unreadable value aside instead of discarding it
      write(`${CORRUPT_PREFIX}${k}.${Date.now()}`, r);
      notices.push({ level: "warn", text: `Saved data for ${k} could not be read. The raw value was kept aside and a fresh record started.` });
      const fresh = fallback();
      write(k, JSON.stringify(fresh));
      return fresh;
    }
  }

  function loadCourse(id) {
    const d = readJson(courseKey(id), () => emptyCourse(id));
    const base = emptyCourse(id);
    const out = { ...base, ...d, baseline: { ...base.baseline, ...(d.baseline || {}) } };
    out.attempts = Array.isArray(d.attempts) ? d.attempts.filter(validAttempt) : [];
    out.sessions = Array.isArray(d.sessions) ? d.sessions.filter(validSession) : [];
    // v2.2.0 fields: exam plan and manually resolved journal entries (validated, never trusted).
    const pl = isObj(d.plan) ? d.plan : {};
    out.plan = { examDate: typeof pl.examDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(pl.examDate) ? pl.examDate : null, accelerated: pl.accelerated === true };
    out.journalResolved = Array.isArray(d.journalResolved) ? d.journalResolved.filter(isStr).slice(0, 5000) : [];
    // v2.3.0: Lecture Mode listening record (exposure only; validated, never trusted).
    out.listening = sanitizeListening(d.listening);
    // v2.6.0 (SB25-08): every other stored field is checked too. A malformed value is set aside
    // (never trusted), so a damaged record or a hand-edited import cannot break a page.
    const bl = isObj(d.baseline) ? d.baseline : {};
    out.baseline = {
      levels: Object.fromEntries(Object.entries(isObj(bl.levels) ? bl.levels : {}).filter(([k, v]) => /^[a-z0-9.-]{1,60}$/i.test(k) && BASE_LEVELS.has(v))),
      overall: isStr(bl.overall) ? bl.overall.slice(0, 200) : "", takenOn: isStr(bl.takenOn) && /^\d{4}-\d{2}-\d{2}$/.test(bl.takenOn) ? bl.takenOn : "",
      notes: isStr(bl.notes) ? bl.notes.slice(0, 5000) : "", updatedAt: isNum(bl.updatedAt) ? bl.updatedAt : 0
    };
    out.notes = Array.isArray(d.notes) ? d.notes.filter(n => isObj(n) && isStr(n.attemptId) && isStr(n.text) && isNum(n.ts)).map(n => ({ attemptId: n.attemptId, text: n.text.slice(0, 1000), ts: n.ts })) : [];
    out.labs = isObj(d.labs) ? Object.fromEntries(Object.entries(d.labs).filter(([k, v]) => isStr(k) && isObj(v))) : {};
    out.activeSession = validActiveSession(d.activeSession) ? d.activeSession : null;
    out.activeBoss = validActiveBoss(d.activeBoss) ? d.activeBoss : null;
    out.courseId = id; // isolation: data under a course key always belongs to that course
    return out;
  }
  const saveCourse = (id, data) => write(courseKey(id), JSON.stringify({ ...data, schema: COURSE_SCHEMA, courseId: id }));
  const loadPlatform = () => ({ ...emptyPlatform(), ...readJson(PLATFORM_KEY, emptyPlatform) });
  const savePlatform = p => write(PLATFORM_KEY, JSON.stringify(p));

  function snapshot() {
    const data = {};
    for (const k of keys()) if (k.startsWith(PREFIX) && !k.startsWith(BACKUP_PREFIX) && !k.startsWith(CORRUPT_PREFIX)) data[k] = raw(k);
    return data;
  }
  function exportAll() {
    return { app: "study-buddy", exportSchema: EXPORT_SCHEMA, exportedAt: new Date().toISOString(), keys: snapshot() };
  }
  function backup(reason) {
    const k = `${BACKUP_PREFIX}${Date.now()}`;
    const ok = write(k, JSON.stringify({ reason, createdAt: Date.now(), keys: snapshot() }));
    const all = listBackups();
    for (const b of all.slice(MAX_BACKUPS)) { try { ls.removeItem(b.key); } catch { /* ignore */ } }
    return ok ? k : null;
  }
  function listBackups() {
    return keys().filter(k => k.startsWith(BACKUP_PREFIX)).map(k => {
      let meta = {}; try { meta = JSON.parse(raw(k)); } catch { /* ignore */ }
      return { key: k, createdAt: meta.createdAt || Number(k.slice(BACKUP_PREFIX.length)) || 0, reason: meta.reason || "", count: meta.keys ? Object.keys(meta.keys).length : 0 };
    }).sort((a, b) => b.createdAt - a.createdAt);
  }

  // Merge an export into current storage. Never deletes; never overwrites a differing legacy key
  // unless mode === "replace". Returns a report.
  function importAll(payload, { mode = "merge" } = {}) {
    const report = { ok: false, backupKey: null, merged: [], added: [], conflicts: [], skipped: [], invalidAttempts: 0 };
    if (!payload || payload.app !== "study-buddy" || typeof payload.keys !== "object" || payload.keys === null) { report.error = "This file is not a Study Buddy export."; return report; }
    if (payload.exportSchema > EXPORT_SCHEMA) { report.error = "This export was made by a newer version of Study Buddy."; return report; }
    report.backupKey = backup(`before import (${mode})`);
    for (const [k, v] of Object.entries(payload.keys)) {
      if (!isStr(k) || !k.startsWith(PREFIX) || k.startsWith(BACKUP_PREFIX) || k.startsWith(CORRUPT_PREFIX) || !isStr(v)) { report.skipped.push(k); continue; }
      const cur = raw(k);
      const m = k.match(/^studybuddy\.course\.([a-z0-9-]+)\.v2$/);
      if (m) {
        let inc; try { inc = JSON.parse(v); } catch { report.skipped.push(k); continue; }
        const local = loadCourse(m[1]);
        const incA = Array.isArray(inc.attempts) ? inc.attempts : [];
        const good = incA.filter(validAttempt);
        report.invalidAttempts += incA.length - good.length;
        if (mode === "replace") {
          saveCourse(m[1], { ...emptyCourse(m[1]), ...inc, attempts: good, sessions: (inc.sessions || []).filter(validSession), listening: sanitizeListening(inc.listening) });
        } else {
          const ids = new Set(local.attempts.map(a => a.id));
          const sids = new Set(local.sessions.map(s => s.id));
          local.attempts = local.attempts.concat(good.filter(a => !ids.has(a.id)).map(a => ({ ...a, courseId: m[1] })));
          local.sessions = local.sessions.concat((inc.sessions || []).filter(s => validSession(s) && !sids.has(s.id)));
          if (inc.baseline && (inc.baseline.updatedAt || 0) > (local.baseline.updatedAt || 0)) local.baseline = { ...local.baseline, ...inc.baseline };
          local.labs = { ...(inc.labs || {}), ...(local.labs || {}) };
          if (!local.completion && inc.completion) local.completion = inc.completion;
          local.listening = mergeListening(local.listening, inc.listening);
          saveCourse(m[1], local);
        }
        report.merged.push(k);
      } else if (cur == null) { write(k, v); report.added.push(k); }
      else if (cur === v) { /* identical */ }
      else if (mode === "replace") { write(k, v); report.merged.push(k); }
      else report.conflicts.push(k);
    }
    report.ok = true;
    return report;
  }

  function restoreBackup(key) {
    let b; try { b = JSON.parse(raw(key)); } catch { return { ok: false, error: "Backup unreadable." }; }
    if (!b || typeof b.keys !== "object") return { ok: false, error: "Backup unreadable." };
    const pre = backup("before restore");
    for (const k of keys()) if (k.startsWith(PREFIX) && !k.startsWith(BACKUP_PREFIX) && !k.startsWith(CORRUPT_PREFIX) && !(k in b.keys)) { /* keep keys created after backup */ }
    for (const [k, v] of Object.entries(b.keys)) if (isStr(v)) write(k, v);
    return { ok: true, preRestoreBackup: pre };
  }

  const store = { loadCourse, saveCourse, loadPlatform, savePlatform, exportAll, importAll, backup, listBackups, restoreBackup, notices, raw, keys, onNotice: null, failedSaves: 0 };
  return store;
}
