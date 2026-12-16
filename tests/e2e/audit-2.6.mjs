// Browser regression tests for the v2.5.0 independent audit (SB25-01 … SB25-11). Each check names
// its finding. Run first against production 2.5.0 (where the defects reproduce), then against 2.6.0.
// Usage: serve the repo root (npm run serve), then
//   node tests/e2e/audit-2.6.mjs [baseUrl]        (BROWSER=chromium|firefox|webkit)
import { createRequire } from "node:module";
import { writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const require = createRequire(import.meta.url);
const playwright = require("playwright");
const BROWSER = process.env.BROWSER || "chromium";
const BASE = process.argv[2] || "http://localhost:8765/";
const results = [];
const check = (name, ok, info = "") => { results.push({ name, ok: !!ok, info }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${info ? "  — " + info : ""}`); };
const waitFor = async (page, fn, arg, ms = 30000) => { try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };
const launchArgs = BROWSER === "chromium" ? { args: ["--autoplay-policy=no-user-gesture-required"] } : BROWSER === "firefox" ? { firefoxUserPrefs: { "media.autoplay.default": 0, "media.autoplay.blocking_policy": 0 } } : {};
const data = page => page.evaluate(() => window.__studyBuddy.data("d465"));
const startAt = (page, lec, from, autoplay = true) => page.evaluate(([L, from, autoplay]) => {
  const app = window.__studyBuddy; const cat = app.lectureCache.get("d465"); const ids = cat.lectures.map(l => l.id);
  app.player.start({ courseId: "d465", cat, ids, index: ids.indexOf(L), from, autoplay });
}, [lec, from, autoplay]);
const keepRate = (page, r) => page.evaluate(r => { clearInterval(window.__fast); const a = window.__studyBuddy.player._audio; window.__fast = setInterval(() => { if (!a.paused && a.playbackRate !== r) a.playbackRate = r; }, 50); }, r);
const stopRate = page => page.evaluate(() => { clearInterval(window.__fast); window.__studyBuddy.player.pause(); window.__studyBuddy.player._audio.playbackRate = 1; });
const fakeSpeech = () => {
  // A device voice that "speaks" each sentence in 400 ms, so places can be checked between engines.
  const fake = { speaking: false, pending: false, paused: false, onvoiceschanged: null, getVoices: () => [{ name: "Test", lang: "en-GB", voiceURI: "test", default: true, localService: true }], cancel() { this.speaking = false; clearTimeout(this._t); }, pause() {}, resume() {},
    speak(u) { this.speaking = true; this._t = setTimeout(() => { this.speaking = false; u.onstart && u.onstart(); u.onend && u.onend(); }, 400); } };
  Object.defineProperty(window, "speechSynthesis", { value: fake, configurable: true });
  window.SpeechSynthesisUtterance = function (t) { this.text = t; };
};

(async () => {
  const browser = await playwright[BROWSER].launch(launchArgs);
  console.log(`Browser: ${BROWSER} ${browser.version()} · ${BASE}`);
  const errors = [];
  const newPage = async (ctx0) => { const ctx = ctx0 || await browser.newContext({ viewport: { width: 1280, height: 900 } }); const p = await ctx.newPage(); p.on("pageerror", e => errors.push(String(e))); return [ctx, p]; };
  let [ctx, page] = await newPage();
  await page.addInitScript(fakeSpeech);
  await page.goto(BASE + "#/c/d465/lectures"); await page.waitForSelector("#lecTree");
  const version = await page.evaluate(() => window.__studyBuddy.version);
  console.log(`app ${version}`);
  // a lecture with at least 3 recorded chapters, chapter 1 having at least 4 segments
  const L = await page.evaluate(() => { const cat = window.__studyBuddy.lectureCache.get("d465"); const ok = l => { const a = cat.audio.lectures[l.id]?.chapters; return a && a.length >= 3 && a[1].segments.length >= 4 && a[0].duration < 140; }; return (cat.lectures.find(ok) || cat.lectures[4]).id; });
  const man = await page.evaluate(L => window.__studyBuddy.lectureCache.get("d465").audio.lectures[L].chapters.map(c => ({ duration: c.duration, segments: c.segments })), L);
  const nCh = man.length;
  await page.evaluate(() => window.__studyBuddy.player.setAutoAdvance(false));

  // ---- SB25-01: finishing a lecture with chapters skipped keeps what was heard ----
  {
    await startAt(page, L, { ch: 0, t: 0, seg: 0 }); await keepRate(page, 8);
    await waitFor(page, L => window.__studyBuddy.player.state.ch >= 1 || window.__studyBuddy.data("d465").listening.events.some(e => e.lecId === L && e.kind === "chapter" && e.ch === 0), L, 60000);
    await page.evaluate(() => window.__studyBuddy.player.pause());
    await page.evaluate(n => window.__studyBuddy.player.gotoChapter(n - 1), nCh);
    await waitFor(page, n => window.__studyBuddy.player.state.ch === n - 1 && window.__studyBuddy.player.state.chapterDuration > 0, nCh, 10000);
    await page.evaluate(() => { const p = window.__studyBuddy.player; p.seekTo(p.state.chapterDuration - 2); p.play(); });
    const ended = await waitFor(page, () => window.__studyBuddy.player.state.ended, null, 20000);
    await stopRate(page);
    const d = await data(page);
    const p = d.listening.perLecture[L];
    check("SB25-01: reaching the end with chapters skipped keeps the coverage already earned", ended && !!p && !!p.cov && !!p.cov["0"], JSON.stringify(p || null).slice(0, 160));
    check("SB25-01: the lecture then resumes at the first chapter not yet heard", !!p && p.ch === 1 && (p.t || 0) === 0, p ? `ch ${p.ch} t ${p.t}` : "no place");
    const notice = await page.evaluate(() => window.__studyBuddy.player.state.notice);
    check("SB25-01: the learner is told the lecture isn't complete and where it will resume", /isn't complete/.test(notice || ""), notice || "");
  }

  // ---- SB25-02: an older backup cannot resurrect a completed pass ----
  {
    const r = await page.evaluate(() => {
      const app = window.__studyBuddy; const cat = app.lectureCache.get("d465"); const L2 = cat.lectures[2].id;
      const now = Date.now();
      const backup = app.data("d465");
      backup.listening.perLecture[L2] = { ch: 1, t: 20, seg: 1, ts: now - 100000, v: "bf_lily", cov: { 0: "f".repeat(25), 1: "fffff" + "0".repeat(20) } };
      const payload = { app: "study-buddy", exportSchema: 1, keys: { "studybuddy.course.d465.v2": JSON.stringify(backup) } };
      const local = app.data("d465");
      delete local.listening.perLecture[L2];
      local.listening.events.push({ id: "Ldone" + now, kind: "complete", lecId: L2, ts: now - 1000, day: new Date().toISOString().slice(0, 10), courseId: "d465" });
      app.save("d465", local);
      app.store.importAll(payload, { mode: "merge" });
      return { L2, after: app.data("d465").listening.perLecture[L2] || null };
    });
    check("SB25-02: importing a backup from before a lecture was completed does not bring its old coverage back", r.after === null, JSON.stringify(r.after));
  }

  // ---- SB25-03: listening credit with throttled updates (as in the background) and seeks ----
  {
    // Let a timeupdate event through only every 10 s of media time, like a phone in the background.
    await page.evaluate(() => { const a = window.__studyBuddy.player._audio; window.__throttle = true; window.__lastPass = 0;
      a.addEventListener("timeupdate", e => { if (!window.__throttle) return; const t = a.currentTime; if (t - window.__lastPass < 10 && t > window.__lastPass) e.stopImmediatePropagation(); else window.__lastPass = t; }, true); });
    // a lecture not used elsewhere in this run, with a chapter long enough for several throttled gaps
    const [L3, L4] = await page.evaluate(used => { const cat = window.__studyBuddy.lectureCache.get("d465"); return cat.lectures.filter(l => !used.includes(l.id) && (cat.audio.lectures[l.id]?.chapters[0]?.duration || 0) > 45).slice(-2).map(l => l.id); }, [L]);
    const t0 = Date.now();
    await startAt(page, L3, { ch: 0, t: 0, seg: 0 }); await keepRate(page, 2);
    await page.evaluate(() => { window.__lastPass = 0; });
    const done = await waitFor(page, () => window.__studyBuddy.player.state.ch >= 1 || window.__studyBuddy.player.state.ended, null, 90000);
    await stopRate(page);
    await page.evaluate(() => { window.__throttle = false; });
    const d = await data(page);
    const heard = d.listening.events.filter(e => e.lecId === L3 && e.kind === "chapter" && e.ch === 0 && e.ts >= t0).length;
    check("SB25-03: a chapter played through with updates throttled to every 10 s still counts as heard", done && heard === 1, `chapter events ${heard}`);
    // a seek made outside the player (e.g. system controls) never counts as listening
    await startAt(page, L4, { ch: 0, t: 0, seg: 0 }); await keepRate(page, 4);
    await waitFor(page, () => { const a = window.__studyBuddy.player._audio; return a.currentTime > a.duration * 0.2; }, null, 30000);
    await page.evaluate(() => { const a = window.__studyBuddy.player._audio; a.currentTime = a.duration * 0.7; });
    await waitFor(page, () => window.__studyBuddy.player.state.ch >= 1 || window.__studyBuddy.player.state.ended, null, 60000);
    await stopRate(page);
    const d4 = await data(page);
    const cov = d4.listening.perLecture[L4]?.cov?.["0"] || "";
    const share = cov ? [...cov].reduce((s, h) => s + parseInt(h, 16).toString(2).split("").filter(x => x === "1").length, 0) / 100 : null;
    const heard4 = d4.listening.events.filter(e => e.lecId === L4 && e.kind === "chapter" && e.ch === 0).length;
    check("SB25-03: skipping 50% of a chapter with a seek leaves it under the 60% heard rule", heard4 === 0 && (share == null || share < 0.6), `share ${share} events ${heard4}`);
  }

  // ---- SB25-04: switching between recorded audio and the device voice keeps the place ----
  {
    const k = Math.min(3, man[1].segments.length - 1);
    const seg = man[1].segments[k];
    const tMid = Math.round(((seg.start + seg.end) / 2) * 10) / 10;
    await startAt(page, L, { ch: 1, t: tMid, seg: k }, false);
    await waitFor(page, () => window.__studyBuddy.player.state.engine === "audio", null, 5000);
    await page.evaluate(() => window.__studyBuddy.player.setEngine("speech"));
    const s1 = await page.evaluate(() => { const s = window.__studyBuddy.player.state; return { engine: s.engine, ch: s.ch, t: s.chapterT, para: s.para }; });
    check("SB25-04: recorded audio → device voice continues in the same paragraph", s1.engine === "speech" && s1.ch === 1 && Math.abs(s1.t - seg.start) <= 0.2, JSON.stringify(s1) + ` expected t≈${seg.start}`);
    await page.evaluate(() => window.__studyBuddy.player.setEngine("auto"));
    await waitFor(page, () => window.__studyBuddy.player.state.engine === "audio", null, 5000);
    const s2 = await page.evaluate(() => { const s = window.__studyBuddy.player.state; return { engine: s.engine, ch: s.ch, t: s.chapterT }; });
    check("SB25-04: device voice → recorded audio continues at that paragraph, not the chapter start", s2.engine === "audio" && s2.ch === 1 && s2.t >= seg.start - 0.2 && s2.t <= seg.end + 0.2, JSON.stringify(s2) + ` expected ${seg.start}–${seg.end}`);
    const saved = (await data(page)).listening.perLecture[L];
    check("SB25-04: the saved place after switching is on the recording's timeline", saved && saved.ch === 1 && saved.t >= seg.start - 0.2 && saved.t <= seg.end + 0.2, JSON.stringify(saved && { ch: saved.ch, t: saved.t, seg: saved.seg }));
  }

  // ---- SB25-05: an old-narrator backup imported mid-session is mapped before it is played ----
  {
    const legacy = await page.evaluate(async L => { const leg = await (await fetch("courses/d465/lectures/audio/timings-af_heart.json")).json(); return leg.lectures[L]?.["1"] || null; }, L);
    if (legacy) {
      const tOld = Math.round(((legacy.seg[2][0] + legacy.seg[2][1]) / 2) * 10) / 10;
      const exp = await page.evaluate(([L, tOld]) => { const app = window.__studyBuddy; const d = app.data("d465"); d.listening.perLecture[L] = { ch: 1, t: tOld, seg: 2, ts: Date.now() + 60000 }; return { app: "study-buddy", exportSchema: 1, exportedAt: new Date().toISOString(), keys: { "studybuddy.course.d465.v2": JSON.stringify(d) } }; }, [L, tOld]);
      const dir = mkdtempSync(join(tmpdir(), "sb-")); const file = join(dir, "old-backup.json"); writeFileSync(file, JSON.stringify(exp));
      await page.evaluate(() => window.__studyBuddy.player.pause());
      await page.goto(BASE + "#/settings"); await page.waitForSelector('input[type="file"]');
      await page.setInputFiles('input[type="file"]', file);
      await page.waitForTimeout(1500);
      const m = await page.evaluate(L => { const cat = window.__studyBuddy.lectureCache.get("d465"); const p = window.__studyBuddy.data("d465").listening.perLecture[L]; const sg = cat?.audio?.lectures[L].chapters[1].segments[2]; return { p, mid: sg ? Math.round(((sg.start + sg.end) / 2) * 10) / 10 : null }; }, L);
      check("SB25-05: places in an imported pre-Lily backup are mapped at once, without a reload", m.p && m.p.v === "bf_lily" && Math.abs(m.p.t - m.mid) <= 0.3, `old ${tOld} → ${JSON.stringify(m)}`);
    } else check("SB25-05: places in an imported pre-Lily backup are mapped at once, without a reload", false, "no legacy timings for chapter 1");
    await page.goto(BASE + "#/c/d465/lectures"); await page.waitForSelector("#lecTree");
  }

  // ---- SB25-06: bursts of navigation leave the player consistent ----
  {
    let worst = "";
    let ok = true;
    for (let round = 0; round < 3; round++) {
      await startAt(page, L, "resume");
      await waitFor(page, () => window.__studyBuddy.player.state.playing, null, 8000);
      await page.evaluate(async round => {
        const p = window.__studyBuddy.player; const ops = [() => p.nextChapter(), () => p.prevChapter(), () => p.nextLecture(), () => p.prevLecture(), () => p.skip(30), () => p.skip(-15), () => p.seekTo(5), () => p.gotoChapter(0), () => p.toggle(), () => p.setEngine("speech"), () => p.setEngine("auto")];
        let x = 7 + round; const rnd = () => (x = (x * 1103515245 + 12345) % 2147483648) / 2147483648;
        for (let i = 0; i < 25; i++) { ops[Math.floor(rnd() * ops.length)](); await new Promise(r => setTimeout(r, 15 + Math.floor(rnd() * 40))); }
        p.setEngine("auto"); p.play();
      }, round);
      await page.waitForTimeout(2500);
      const s = await page.evaluate(() => { const app = window.__studyBuddy; const p = app.player; const s = p.state; const a = p._audio; const m = s.lecture && p.audioFor(s.lecture, s.ch); const saved = app.data("d465").listening.pos;
        return { engine: s.engine, playing: s.playing, paused: a.paused, src: decodeURIComponent(a.currentSrc || ""), want: m ? decodeURIComponent(m.url) : null, err: s.error, lec: s.lecture?.id, ch: s.ch, savedLec: saved?.lecId, savedCh: saved?.ch }; });
      const good = s.engine === "audio" && s.src === s.want && s.playing === !s.paused && !s.err && s.savedLec === s.lec && s.savedCh === s.ch;
      if (!good) { ok = false; worst = JSON.stringify(s); }
      await page.evaluate(() => window.__studyBuddy.player.pause());
    }
    check("SB25-06: after 3 bursts of 25 mixed taps, the player, the audio element and the saved place agree", ok, worst);
  }

  // ---- SB25-07: one rule for playlist durations ----
  {
    const r = await page.evaluate(async () => {
      const m = await import(new URL("src/lecture/model.js", document.baseURI).href);
      const cat = window.__studyBuddy.lectureCache.get("d465"); const ids = cat.lectures.map(l => l.id);
      return { playlist: Math.round(m.playlistSeconds(cat, ids, 1)), recorded: Math.round(ids.reduce((s, id) => s + m.lectureSeconds(cat, cat.byId.get(id), 1), 0)) };
    });
    check("SB25-07: the playlist length matches the recorded course length used everywhere else", r.playlist === r.recorded, JSON.stringify(r));
  }

  // ---- SB25-08: two tabs ----
  {
    const [, tabB] = await newPage(ctx);
    await tabB.goto(BASE + "#/c/d465/lectures"); await tabB.waitForSelector("#lecTree");
    await page.evaluate(() => window.__studyBuddy.player.setRate(1));
    await startAt(page, L, "resume");
    await waitFor(page, () => window.__studyBuddy.player.state.playing, null, 8000);
    // settings changed in tab B while tab A keeps saving its place
    await tabB.evaluate(() => window.__studyBuddy.player.setRate(1.5));
    await page.waitForTimeout(4000);
    const rate = await page.evaluate(() => JSON.parse(localStorage.getItem("studybuddy.platform.v2")).settings.listen.rate);
    check("SB25-08: a setting changed in one tab is not overwritten by another tab's autosave", rate === 1.5, `stored rate ${rate}`);
    await startAt(tabB, L, "resume");
    const paused = await waitFor(page, () => !window.__studyBuddy.player.state.playing, null, 5000);
    const note = await page.evaluate(() => window.__studyBuddy.player.state.notice || "");
    check("SB25-08: when another tab starts playing, this tab pauses and says why", paused && /another tab/.test(note), note);
    await tabB.evaluate(() => { window.__studyBuddy.player.pause(); window.__studyBuddy.player.setRate(1); });
    await tabB.close();
  }

  // ---- SB25-09: items seen in an abandoned battle ----
  {
    await page.goto(BASE + "#/c/d465/boss"); await page.getByRole("button", { name: "Begin boss battle" }).click();
    await page.waitForSelector(".q-wrap");
    for (let i = 0; i < 2; i++) { await page.getByRole("button", { name: "Next", exact: true }).click(); await page.waitForTimeout(150); }
    const before = await page.evaluate(() => { const d = window.__studyBuddy.data("d465"); const s = d.sessions.find(x => x.id === d.activeBoss.id); return { shown: s.shown || null, first3: d.activeBoss.items.slice(0, 3) }; });
    check("SB25-09: items shown in a battle are recorded as seen before it is submitted", Array.isArray(before.shown) && before.first3.every(i => before.shown.includes(i)), JSON.stringify(before.shown));
    const abandon = page.getByRole("button", { name: "Abandon battle" });
    if (await abandon.count()) {
      page.once("dialog", dlg => dlg.accept());
      await abandon.click();
      await page.getByRole("button", { name: "Begin boss battle" }).waitFor({ timeout: 5000 });
      await page.getByRole("button", { name: "Begin boss battle" }).click();
      await page.waitForSelector(".q-wrap");
      const next = await page.evaluate(() => window.__studyBuddy.data("d465").activeBoss.items);
      check("SB25-09: after abandoning, the next battle draws fresh items instead of the ones already seen", before.first3.every(i => !next.includes(i)), `overlap ${before.first3.filter(i => next.includes(i)).length}`);
      page.once("dialog", dlg => dlg.accept());
      await page.getByRole("button", { name: "Abandon battle" }).click();
    } else check("SB25-09: after abandoning, the next battle draws fresh items instead of the ones already seen", false, "no way to abandon a battle");
  }

  // ---- SB25-11: lecture check after listening ----
  {
    const L = await page.evaluate(() => { const cat = window.__studyBuddy.lectureCache.get("d465"); return cat.lectures.find(l => l.kind === "concept" && l.concepts.length).id; });
    await page.goto(BASE + `#/c/d465/session/lecture/${L}`);
    await page.waitForSelector("h1");
    const r = await page.evaluate(L => { const app = window.__studyBuddy; const d = app.data("d465"); const cat = app.lectureCache.get("d465"); const lec = cat?.byId.get(L);
      const a = d.activeSession; return { h1: document.querySelector("h1")?.textContent, n: a?.items.length || 0, kind: a?.kind, hint: !!Array.from(document.querySelectorAll("button")).find(b => b.textContent === "Hint"), concepts: lec?.concepts || [] }; }, L);
    const items = await page.evaluate(() => { const app = window.__studyBuddy; const a = app.data("d465").activeSession; return a ? a.items : []; });
    const conceptsOk = await page.evaluate(async ([items, concepts]) => { const app = window.__studyBuddy; const mod = await app.module("d465"); return items.every(k => concepts.includes(app.findItem(mod, k)?.concept)); }, [items, r.concepts]);
    check("SB25-11: a lecture check offers 3–5 closed-book questions on that lecture's concepts", r.h1 === "Lecture check" && r.kind === "lecture" && r.n >= 3 && r.n <= 5 && !r.hint && conceptsOk, JSON.stringify({ ...r, conceptsOk }));
    await page.goto(BASE + `#/c/d465/lecture/${L}`); await page.waitForSelector("h1");
    const cta = await page.getByRole("link", { name: /Lecture check/ }).count();
    check("SB25-11: the lecture page offers the lecture check under After listening", cta === 1);
  }

  check("no page errors", errors.length === 0, errors.slice(0, 3).join(" | "));
  await browser.close();
  const fail = results.filter(r => !r.ok);
  console.log(`\n${results.length - fail.length}/${results.length} passed`);
  process.exit(fail.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
