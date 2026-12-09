// Browser regression tests for the v2.4.0 independent audit (SB24-01 … SB24-12) and the Lily
// narrator. Each check names its finding. Run against 2.4.0 these reproduce the defects; against
// 2.5.0 they pass. Usage: serve the repo root (npm run serve), then
//   node tests/e2e/audit.mjs [baseUrl]        (BROWSER=chromium|firefox|webkit)
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const playwright = require("playwright");
const BROWSER = process.env.BROWSER || "chromium";
const BASE = process.argv[2] || "http://localhost:8765/";
const results = [];
const check = (name, ok, info = "") => { results.push({ name, ok: !!ok, info }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${info ? "  — " + info : ""}`); };
const S = page => page.evaluate(() => { const s = window.__studyBuddy.player.state; return { lec: s.lecture?.id, ch: s.ch, t: Math.round((s.chapterT || 0) * 10) / 10, dur: s.chapterDuration, playing: s.playing, engine: s.engine, error: s.error, notice: s.notice || null }; });
const data = page => page.evaluate(() => window.__studyBuddy.data("d465"));
const waitFor = async (page, fn, arg, ms = 30000) => { try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };
const launchArgs = BROWSER === "chromium" ? { args: ["--autoplay-policy=no-user-gesture-required"] } : BROWSER === "firefox" ? { firefoxUserPrefs: { "media.autoplay.default": 0, "media.autoplay.blocking_policy": 0 } } : {};
// Start lecture `lec` at a place (index in course order), optionally at a fast playback rate for long listening.
const startAt = (page, lec, from, fast = 0) => page.evaluate(([L, from, fast]) => {
  const app = window.__studyBuddy; const cat = app.lectureCache.get("d465"); const ids = cat.lectures.map(l => l.id);
  clearInterval(window.__fast);
  app.player.start({ courseId: "d465", cat, ids, index: ids.indexOf(L), from });
  if (fast) { const a = app.player._audio; window.__fast = setInterval(() => { if (a.playbackRate !== fast && !a.paused) a.playbackRate = fast; }, 50); }
}, [lec, from, fast]);
const stopFast = page => page.evaluate(() => { clearInterval(window.__fast); window.__studyBuddy.player.pause(); window.__studyBuddy.player._audio.playbackRate = 1; });
const chapterEvents = (d, lec, ch) => d.listening.events.filter(e => e.lecId === lec && e.kind === "chapter" && e.ch === ch).length;

(async () => {
  const browser = await playwright[BROWSER].launch(launchArgs);
  console.log(`Browser: ${BROWSER} ${browser.version()} · ${BASE}`);
  const newPage = async (state) => { const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, ...(state ? { storageState: state } : {}) }); const p = await ctx.newPage(); p.on("pageerror", e => errors.push(String(e))); return [ctx, p]; };
  const errors = [];
  let [ctx, page] = await newPage();
  await page.goto(BASE + "#/c/d465/lectures"); await page.waitForSelector("#lecTree");
  const ids = await page.evaluate(() => window.__studyBuddy.lectureCache.get("d465").lectures.map(l => l.id));
  const info = await page.evaluate(() => { const cat = window.__studyBuddy.lectureCache.get("d465"); return { voice: cat.audio?.voice, narrator: cat.collection.narrator?.voice || null }; });
  console.log(`audio voice ${info.voice} · collection narrator ${info.narrator}`);
  // a lecture whose chapter 1 is long enough to work with, recorded audio in use
  const LEC = ids[4], NEXT = ids[5];

  // ---- SB24-01: interrupted listening keeps its credit ----
  await startAt(page, LEC, { ch: 1, t: 0, seg: 0 }, 8);
  await waitFor(page, () => window.__studyBuddy.player.state.engine === "audio" && window.__studyBuddy.player.state.chapterT > 0.5);
  const dur1 = (await S(page)).dur;
  await waitFor(page, d => window.__studyBuddy.player.state.chapterT >= d * 0.45, dur1, 60000);
  await stopFast(page);
  const half = await S(page);
  check("SB24-01 setup: first part of chapter 2 played, then paused", half.ch === 1 && half.t >= dur1 * 0.44 && half.t < dur1 * 0.7, `${half.t}/${dur1.toFixed(1)} s`);
  let state = await ctx.storageState(); await ctx.close();
  [ctx, page] = await newPage(state); // close and reopen the app
  await page.goto(BASE + "#/c/d465/lectures"); await page.waitForSelector("#lecTree");
  await waitFor(page, L => window.__studyBuddy.player.state.loaded && window.__studyBuddy.player.state.lecture.id === L, LEC, 10000);
  await page.evaluate(() => { const a = window.__studyBuddy.player._audio; window.__fast = setInterval(() => { if (a.playbackRate !== 8 && !a.paused) a.playbackRate = 8; }, 50); window.__studyBuddy.player.play(); });
  const moved = await waitFor(page, L => { const s = window.__studyBuddy.player.state; return s.lecture.id === L && s.ch === 2; }, LEC, 90000);
  await stopFast(page);
  let d = await data(page);
  check("SB24-01: second half after reopening completes the chapter's listening credit", moved && chapterEvents(d, LEC, 1) === 1, `chapter events ${chapterEvents(d, LEC, 1)}`);

  // ---- SB24-02: replaying the same section does not inflate credit ----
  await startAt(page, NEXT, { ch: 0, t: 0, seg: 0 }, 8);
  await waitFor(page, () => window.__studyBuddy.player.state.engine === "audio" && window.__studyBuddy.player.state.chapterT > 0.5);
  const dur0 = (await S(page)).dur;
  for (let i = 0; i < 2; i++) {
    await waitFor(page, d => window.__studyBuddy.player.state.chapterT >= d * 0.4, dur0, 60000);
    if (i === 0) await page.evaluate(() => window.__studyBuddy.player.seekTo(0));
  }
  await page.evaluate(d => window.__studyBuddy.player.seekTo(d * 0.85), dur0); // a seek is not listening
  const ended = await waitFor(page, L => { const s = window.__studyBuddy.player.state; return s.lecture.id !== L || s.ch === 1; }, NEXT, 60000);
  await stopFast(page);
  d = await data(page);
  check("SB24-02: 40% heard twice plus the last 15% is not a heard chapter", ended && chapterEvents(d, NEXT, 0) === 0, `chapter events ${chapterEvents(d, NEXT, 0)}`);

  // ---- SB24-03: chapter navigation across lectures resumes saved places ----
  const lastCh = await page.evaluate(L => window.__studyBuddy.lectureCache.get("d465").byId.get(L).chapterCount - 1, LEC);
  await startAt(page, LEC, { ch: lastCh, t: 3, seg: 0 });
  await waitFor(page, () => window.__studyBuddy.player.state.playing);
  // seed the next lecture's place only now: starting LEC saves whatever lecture was loaded before it
  await page.evaluate(B => { const app = window.__studyBuddy; const d = app.data("d465"); d.listening.perLecture[B] = { ch: 1, t: 20, seg: 0, ts: Date.now() }; app.save("d465", d); }, NEXT);
  await page.evaluate(() => window.__studyBuddy.player.nextChapter());
  await waitFor(page, B => window.__studyBuddy.player.state.lecture.id === B, NEXT, 8000);
  await page.waitForTimeout(500);
  let s = await S(page);
  check("SB24-03: Next chapter on a lecture's last chapter resumes the next lecture at its saved place", s.lec === NEXT && s.ch === 1 && Math.abs(s.t - 20) < 2, JSON.stringify(s));
  await page.evaluate(() => window.__studyBuddy.player.seekTo(2));
  await page.evaluate(() => { window.__studyBuddy.player.gotoChapter(0); });
  await page.waitForTimeout(300);
  await page.evaluate(() => window.__studyBuddy.player.prevChapter());
  await waitFor(page, A => window.__studyBuddy.player.state.lecture.id === A, LEC, 8000);
  await page.waitForTimeout(400);
  s = await S(page);
  check("SB24-03: Previous chapter at a lecture's start resumes the previous lecture at its saved place", s.lec === LEC && s.ch === lastCh && s.t > 1, JSON.stringify(s));

  // ---- SB24-04: rapid navigation leaves one consistent playback state ----
  await startAt(page, LEC, { ch: 0, t: 0, seg: 0 });
  await waitFor(page, () => window.__studyBuddy.player.state.playing && !window.__studyBuddy.player._audio.paused);
  await page.evaluate(() => { const p = window.__studyBuddy.player; p.nextChapter(); p.nextChapter(); p.prevChapter(); p.nextChapter(); p.skip(30); p.skip(-15); p.nextChapter(); p.prevChapter(); });
  await page.waitForTimeout(2500);
  const r4 = await page.evaluate(() => { const p = window.__studyBuddy.player, s = p.state, a = p._audio; return { playing: s.playing, paused: a.paused, ch: s.ch, src: decodeURIComponent(a.currentSrc || a.src).split("/").slice(-2).join("/"), error: s.error }; });
  check("SB24-04: after a burst of taps the player state matches the audio element", r4.playing === !r4.paused && r4.playing && !r4.error && new RegExp(`/${r4.ch}(-[a-z_]+)?\\.mp3$`).test("/" + r4.src), JSON.stringify(r4));
  await page.evaluate(() => window.__studyBuddy.player.pause());

  // ---- SB24-06: resume edge cases ----
  await page.evaluate(L => { const app = window.__studyBuddy; const d = app.data("d465"); d.listening.perLecture[L] = { ch: 99, t: 40, seg: 0, ts: Date.now() }; app.save("d465", d); }, NEXT);
  await startAt(page, NEXT, "resume");
  await page.waitForTimeout(600);
  s = await S(page);
  check("SB24-06: a saved place in a chapter that no longer exists restarts the lecture at 0:00", s.lec === NEXT && s.ch === 0 && s.t < 2, JSON.stringify(s));
  await startAt(page, LEC, { ch: 0, t: 0, seg: 0 }); await page.evaluate(() => window.__studyBuddy.player.pause()); // starting saves the loaded lecture, so load another one before seeding
  await page.evaluate(L => { const app = window.__studyBuddy; const d = app.data("d465"); d.listening.perLecture[L] = { ch: 0, t: 99999, seg: 0, ts: Date.now() }; app.save("d465", d); }, NEXT);
  await startAt(page, NEXT, "resume");
  // the place is one second before the chapter's end, so read it as soon as the seek has landed
  await waitFor(page, () => { const s = window.__studyBuddy.player.state; return s.chapterT > 1 || s.ch > 0; }, null, 8000);
  await page.evaluate(() => window.__studyBuddy.player.pause());
  s = await S(page);
  check("SB24-06: a saved time past the chapter's end resumes near its end, in the same chapter", s.lec === NEXT && s.ch === 0 && s.t <= s.dur && s.t > s.dur - 3, JSON.stringify(s));
  await page.evaluate(() => window.__studyBuddy.player.pause());

  // ---- SB24-07: one consistent time-left figure ----
  // a saved place several minutes into a lecture: the course's time left must drop by exactly that much
  await page.evaluate(([L, ch]) => { const app = window.__studyBuddy; const d = app.data("d465"); d.listening.perLecture[L] = { ch, t: 30, seg: 0, ts: Date.now() + 5000, v: app.lectureCache.get("d465").collection.narrator?.voice }; app.save("d465", d); }, [LEC, lastCh]);
  await page.goto(BASE + "#/c/d465/lectures"); await page.reload(); await page.waitForSelector("#lecTree");
  await page.waitForTimeout(800);
  const r7 = await page.evaluate(L => {
    const app = window.__studyBuddy, cat = app.lectureCache.get("d465"), P = app.player;
    const prog = new Map(); const d = app.data("d465");
    const done = new Set(d.listening.events.filter(e => e.kind === "complete").map(e => e.lecId));
    let expect = 0;
    for (const l of cat.lectures) {
      if (done.has(l.id)) continue;
      const durs = Array.from({ length: l.chapterCount }, (_, i) => P.chapterSeconds(l, i, cat));
      const total = durs.reduce((a, b) => a + b, 0);
      const pl = (P.state.loaded && P.state.lecture.id === l.id) ? { ch: P.state.ch, t: P.state.chapterT } : d.listening.perLecture[l.id];
      const el = pl && pl.ch < durs.length ? durs.slice(0, pl.ch).reduce((a, b) => a + b, 0) + Math.min(pl.t || 0, durs[pl.ch]) : 0;
      expect += total - el;
    }
    const stat = [...document.querySelectorAll(".card.stat")].find(c => c.querySelector(".k")?.textContent === "Remaining")?.querySelector(".v")?.textContent;
    return { expectMin: Math.round(expect / 60), stat, course: document.querySelector("#courseProg")?.textContent };
  }, LEC);
  const mins = t => { const m = /(?:(\d+) h )?(\d+) min/.exec(t || ""); return m ? (+(m[1] || 0)) * 60 + +m[2] : NaN; };
  check("SB24-07: course time left = recorded length minus saved places (stat card and progress bar agree)", Math.abs(mins(r7.stat) - r7.expectMin) <= 1 && Math.abs(mins(r7.course) - r7.expectMin) <= 1, JSON.stringify(r7));

  // ---- SB24-05: device voice that cannot read a sentence ----
  {
    const [c5, p5] = await newPage(state);
    await p5.addInitScript(() => {
      // A fake speechSynthesis: every utterance "speaks" in 30 ms, except one sentence that always errors.
      const fake = { speaking: false, pending: false, paused: false, onvoiceschanged: null, getVoices: () => [{ name: "Test", lang: "en-GB", voiceURI: "test", default: true, localService: true }], cancel() { this.speaking = false; }, pause() {}, resume() {},
        speak(u) { this.speaking = true; window.__spoken = (window.__spoken || 0) + 1; const bad = /\bspreadsheet\b/i.test(u.text) && !window.__badDone; setTimeout(() => { this.speaking = false; if (bad) { window.__badTries = (window.__badTries || 0) + 1; u.onerror && u.onerror({ error: "synthesis-failed" }); } else { u.onstart && u.onstart(); u.onend && u.onend(); } }, 30); } };
      Object.defineProperty(window, "speechSynthesis", { value: fake, configurable: true });
      window.SpeechSynthesisUtterance = function (t) { this.text = t; };
    });
    await p5.goto(BASE + "#/c/d465/lectures"); await p5.waitForSelector("#lecTree");
    await p5.evaluate(() => window.__studyBuddy.player.setEngine("speech"));
    const L5 = await p5.evaluate(() => { const cat = window.__studyBuddy.lectureCache.get("d465"); return cat.lectures.find(l => /spreadsheet/i.test(JSON.stringify(l.chapters[0]))).id; });
    await startAt(p5, L5, { ch: 0, t: 0, seg: 0 });
    await waitFor(p5, () => !!window.__studyBuddy.player.state.notice, null, 20000);
    const r5 = await p5.evaluate(() => ({ tries: window.__badTries || 0, notice: window.__studyBuddy.player.state.notice || null, spoken: window.__spoken }));
    check("SB24-05: a sentence the device voice fails is retried, then skipped with a visible notice", r5.tries >= 2 && !!r5.notice, JSON.stringify(r5));
    await p5.evaluate(() => { window.__studyBuddy.player.pause(); window.__studyBuddy.player.setEngine("auto"); });
    await c5.close();
  }

  // ---- SB24-12: a failed save is announced at once ----
  await startAt(page, LEC, "resume");
  await waitFor(page, () => window.__studyBuddy.player.state.playing);
  await page.evaluate(() => { Storage.prototype.__set = Storage.prototype.setItem; Storage.prototype.setItem = function () { const e = new Error("full"); e.name = "QuotaExceededError"; throw e; }; window.__studyBuddy.player.pause(); });
  const announced = await waitFor(page, () => /Could not save/.test(document.getElementById("live")?.textContent || ""), null, 3000);
  await page.evaluate(() => { Storage.prototype.setItem = Storage.prototype.__set; });
  check("SB24-12: a failed save while listening is announced immediately", announced);

  // ---- Narrator: Lily recordings and mapped places ----
  {
    const n = await page.evaluate(() => { const cat = window.__studyBuddy.lectureCache.get("d465"); const chs = Object.values(cat.audio?.lectures || {}).flatMap(l => l.chapters); return { manifestVoice: cat.audio?.voice, lang: cat.audio?.lang, all: chs.length, lily: chs.filter(c => (c.voice || cat.audio.voice) === "bf_lily").length, named: chs.filter(c => /-bf_lily\.mp3$/.test(c.file)).length }; });
    check("narrator: every chapter recording is Lily (bf_lily, en-gb), with the voice in the file name", n.manifestVoice === "bf_lily" && n.lang === "en-gb" && n.all === n.lily && n.all === n.named && n.all > 100, JSON.stringify(n));
    // a 2.4.0-era place (af_heart timings, no narrator tag) is moved to the same words in Lily's recording
    const seed = await page.evaluate(async L => {
      const leg = await (await fetch("courses/d465/lectures/audio/timings-af_heart.json")).json();
      const segs = leg.lectures[L]["1"].seg; const t = Math.round(((segs[1][0] + segs[1][1]) / 2) * 10) / 10;
      const d = window.__studyBuddy.data("d465"); d.listening.perLecture[L] = { ch: 1, t, seg: 1, ts: Date.now() + 9000 }; d.listening.pos = { lecId: L, ch: 1, t, seg: 1, ts: Date.now() + 9000, playlist: null };
      window.__studyBuddy.save("d465", d); return t;
    }, LEC);
    state = await ctx.storageState(); await ctx.close();
    [ctx, page] = await newPage(state);
    await page.goto(BASE + "#/c/d465/lectures"); await page.waitForSelector("#lecTree");
    await page.waitForTimeout(800);
    const m = await page.evaluate(L => { const cat = window.__studyBuddy.lectureCache.get("d465"); const p = window.__studyBuddy.data("d465").listening.perLecture[L]; const seg = cat.audio.lectures[L].chapters[1].segments[1]; return { p, mid: Math.round(((seg.start + seg.end) / 2) * 10) / 10 }; }, LEC);
    check("narrator: a place saved with the old voice is mapped to the same point in Lily's recording", m.p.v === "bf_lily" && m.p.ch === 1 && Math.abs(m.p.t - m.mid) <= 0.3, `old t ${seed} → ${JSON.stringify(m)}`);
    await startAt(page, LEC, "resume");
    const ok = await waitFor(page, () => { const s = window.__studyBuddy.player.state; return s.playing && s.engine === "audio" && s.chapterT > 0; }, null, 10000);
    const src = await page.evaluate(() => decodeURIComponent(window.__studyBuddy.player._audio.currentSrc));
    check("narrator: Lily's recording plays from the mapped place", ok && /\/1-bf_lily\.mp3$/.test(src), src.split("/").slice(-2).join("/"));
    await page.evaluate(() => window.__studyBuddy.player.pause());
  }

  check("no page errors", errors.length === 0, errors.slice(0, 3).join(" | "));
  await browser.close();
  const fail = results.filter(r => !r.ok);
  console.log(`\n${results.length - fail.length}/${results.length} passed`);
  process.exit(fail.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
