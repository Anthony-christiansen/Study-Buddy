// Application context: registry, storage, settings, course modules and derived learner state.
import { createStore } from "../core/storage.js";
import { loadCourseModule, normalizeItem } from "../core/content.js";
import { DEFAULT_CONFIG, mergeConfig } from "../engine/config.js";
import { allConceptStates, courseSummary } from "../engine/model.js";
import { deriveXp, totalXp, levelFor, titleFor } from "../engine/xp.js";
import { readiness } from "../engine/readiness.js";
import { stats, unlocked, streak } from "../engine/achievements.js";
import { rankConcepts } from "../engine/selector.js";
import { dayKey } from "../engine/dates.js";
import { catalog, needsPlaceMigration, migratePlaces } from "../lecture/model.js";

export const APP_VERSION = "2.6.0";

export function createApp({ storage, baseUrl, now = () => Date.now() }) {
  const store = createStore(storage);
  const app = {
    version: APP_VERSION, store, baseUrl, now,
    registry: null, platform: store.loadPlatform(), modules: new Map(), releases: null,
    today: () => dayKey(now()),
    get config() { return mergeConfig(DEFAULT_CONFIG, app.platform.settings?.config || {}); },
    async init() {
      app.registry = await fetchJson(new URL("courses/registry.json", baseUrl));
      try { app.releases = await fetchJson(new URL("data/releases.json", baseUrl)); } catch { app.releases = { releases: [] }; }
    },
    course(id) { return app.registry.courses.find(c => c.id === id) || null; },
    activeCourseId() {
      const pick = app.platform.activeCourse;
      const ok = id => { const c = app.course(id); return c && c.kind !== "planned"; };
      return ok(pick) ? pick : app.registry.activeCourse;
    },
    setActiveCourse(id) { app.platform.activeCourse = id; app.savePlatform(); },
    savePlatform() { store.savePlatform(app.platform); },
    setSetting(k, v) { app.platform.settings = { ...(app.platform.settings || {}), [k]: v }; app.savePlatform(); },
    setConfig(path, v) {
      const cfg = structuredClone(app.platform.settings?.config || {});
      let o = cfg; const keys = path.split(".");
      for (const k of keys.slice(0, -1)) o = (o[k] ||= {});
      o[keys.at(-1)] = v;
      app.setSetting("config", cfg);
    },
    async module(id) {
      if (app.modules.has(id)) return app.modules.get(id);
      const entry = app.course(id);
      if (!entry || entry.kind !== "engine") return null;
      const mod = await loadCourseModule(baseUrl, entry.manifest);
      app.modules.set(id, mod);
      return mod;
    },
    // Lecture Mode: loaded on demand (not with the course module) so other pages stay light.
    // Returns null for courses without lecture content. Audio manifest is optional.
    async lectures(id) {
      if (app.lectureCache.has(id)) return app.lectureCache.get(id);
      const mod = await app.module(id);
      if (!mod || !mod.course.banks.lectures) return null;
      const url = new URL(mod.course.banks.lectures, new URL(app.course(id).manifest, baseUrl));
      const col = (await import(url.href)).default;
      const cat = catalog(col, mod.course);
      cat.collection = col;
      cat.indexUrl = url.href;
      cat.audio = null;
      if (col.audio) {
        const aurl = new URL(col.audio, url);
        try { cat.audio = await fetchJson(aurl); cat.audioBase = new URL(".", aurl).href; } catch { cat.audio = null; }
      }
      // Saved places recorded against an earlier narrator are mapped once onto the current recordings
      // (same words, same point), so a voice change never loses anyone's place.
      if (cat.audio) await app.migrateListening(id, cat);
      app.lectureCache.set(id, cat);
      return cat;
    },
    lectureCache: new Map(),
    // Saved places recorded against earlier narrators are mapped onto the current recordings, each
    // with its own narrator's timings. Runs when lectures load and again after an import or restore,
    // so an old backup's places are mapped before they are played (SB25-05).
    async migrateListening(id, cat) {
      const d = store.loadCourse(id);
      if (!needsPlaceMigration(d.listening, cat)) return 0;
      const col = cat.collection;
      const base = new URL(cat.indexUrl);
      const legacyFiles = col.audioPrevious || {};
      const voices = new Set(Object.values(d.listening.perLecture).map(p => p.v || "af_heart"));
      if (d.listening.pos) voices.add(d.listening.pos.v || "af_heart");
      const legacy = {};
      for (const v of voices) if (legacyFiles[v]) { try { legacy[v] = await fetchJson(new URL(legacyFiles[v], base)); } catch { /* retried on a later load */ } }
      const n = migratePlaces(d.listening, cat, legacy, { declared: Object.keys(legacyFiles) });
      if (n > 0) store.saveCourse(id, d);
      return n;
    },
    // After an import or a restore: drop cached course content and derived lecture state, re-read the
    // platform record, and map any old-narrator places the imported data brought in.
    async afterExternalChange() {
      app.platform = store.loadPlatform();
      app.modules.clear();
      const ids = [...app.lectureCache.keys()];
      app.lectureCache.clear();
      for (const id of ids) { try { await app.lectures(id); } catch { /* reloaded on demand */ } }
      try { app.player?.reloadPlace(); } catch { /* ignore */ }
    },
    data(id) { return store.loadCourse(id); },
    save(id, data) { return store.saveCourse(id, data); },
    // ---- item lookup (authored or generated) ----
    findItem(mod, variantKey) {
      const raw = mod.practice.find(i => i.id === variantKey) || mod.assessment.find(i => i.id === variantKey);
      if (raw) return normalizeItem(raw, mod.course, null);
      const m = /^(gen\.[^#]+)#(.+)$/.exec(variantKey);
      if (m && mod.instantiate) { const g = mod.generators.find(x => x.id === m[1]); if (g) return normalizeItem(mod.instantiate(g, m[2]), mod.course, null); }
      const lab = mod.labs.find(l => l.id === variantKey);
      if (lab) return { ...lab, variantKey: lab.id, family: lab.id, type: "lab", courseId: mod.course.id };
      return null;
    },
    // ---- derived state ----
    derive(id, mod) {
      const data = app.data(id), cfg = app.config, today = app.today();
      const { concepts, competencies } = mod.course;
      const states = allConceptStates(concepts, data.attempts, cfg, today);
      const ledger = deriveXp(data.attempts, data.sessions, cfg, data.listening.events);
      const bossSessions = data.sessions.filter(s => s.kind === "boss");
      const ready = readiness({ concepts, competencies, states, bossSessions, attempts: data.attempts, config: cfg, contentProvisional: !!mod.course.provisional });
      const baselineByComp = data.baseline?.levels || {};
      const ranked = rankConcepts(concepts, states, baselineByComp, cfg);
      const st = stats({ attempts: data.attempts, sessions: data.sessions, states, concepts, competencies, baseline: data.baseline, readinessResult: ready, ledger });
      return { data, states, ledger, xp: totalXp(ledger), ready, ranked, summary: courseSummary(concepts, states), stats: st, achievements: unlocked(st), streak: streak(data.attempts, today, cfg.streaks.graceDaysPerWeek) };
    },
    async globalXp() {
      let xp = 0; const per = {};
      for (const c of app.registry.courses.filter(c => c.kind === "engine")) {
        const data = app.data(c.id);
        if (!data.attempts.length && !data.sessions.length && !data.listening.events.length) { per[c.id] = 0; continue; }
        const v = totalXp(deriveXp(data.attempts, data.sessions, app.config, data.listening.events));
        per[c.id] = v; xp += v;
      }
      return { xp, per, ...levelFor(xp), title: titleFor(levelFor(xp).level) };
    }
  };
  return app;
}

async function fetchJson(url) {
  const r = await fetch(url, { cache: "no-cache" });
  if (!r.ok) throw new Error(`${url} → ${r.status}`);
  return r.json();
}
