// Lecture Mode end-to-end checks: hub, playlists, playback at the three rates, speed change during
// playback, pause/resume, persistence across reload, chapter progression, completion and XP,
// separation from mastery, skip-does-not-count, navigation with the mini-player, stale-audio
// fallback, Media Session metadata, and narrow-screen layout.
// Browser: BROWSER=chromium (default) | firefox | webkit.
// Usage: serve the repo root (npm run serve), then: node tests/e2e/lectures.mjs [baseUrl]
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const playwright = require("playwright");
const BROWSER = process.env.BROWSER || "chromium";
const BASE = process.argv[2] || "http://localhost:8765/";
const results = [];
const check = (name, ok, info = "") => { const v = ok === "skip" ? "skip" : !!ok; results.push({ name, ok: v, info }); console.log(`${v === "skip" ? "SKIP" : v ? "PASS" : "FAIL"}  ${name}${info ? "  — " + info : ""}`); };
const S = page => page.evaluate(() => { const s = window.__studyBuddy.player.state; return { errDetail: s.errorDetail, lec: s.lecture?.id, ch: s.ch, playing: s.playing, engine: s.engine, t: s.chapterT, rate: s.rate, ended: s.ended, err: s.error, measured: s.measuredWpm, qi: s.qi }; });
const data = page => page.evaluate(() => window.__studyBuddy.data("d465"));
const waitFor = async (page, fn, arg, ms = 20000) => { try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };

(async () => {
  const launchArgs = BROWSER === "chromium" ? { args: ["--autoplay-policy=no-user-gesture-required"] } : BROWSER === "firefox" ? { firefoxUserPrefs: { "media.autoplay.default": 0, "media.autoplay.blocking_policy": 0 } } : {};
  const browser = await playwright[BROWSER].launch(launchArgs);
  console.log(`Browser: ${BROWSER} ${browser.version()}`);
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(`[after check ${results.length}: ${results.at(-1)?.name || "start"}] ${String(e)} @ ${page.url().split("#")[1] || "/"}${e.stack ? " " + e.stack.split("\n").slice(0, 2).join(" / ") : ""}`));
  page.on("console", m => { if (m.type() === "error") errors.push(`[after check ${results.length}: ${results.at(-1)?.name || "start"}] ${m.text()} @ ${page.url().split("#")[1] || "/"} ${m.location()?.url || ""}`); });

  // ---- hub ----
  await page.goto(BASE + "#/c/d465/lectures");
  await page.waitForSelector("main h1");
  check("hub: Lectures page renders", (await page.textContent("main h1")) === "Lectures");
  check("hub: Lectures is a primary nav item", await page.locator('nav a[href="#/c/d465/lectures"]').count() === 1);
  const rows = await page.locator("#lecList .lec-row").count();
  check("hub: every lecture listed", rows >= 31, `${rows}`);
  check("hub: start-listening card and five playlists", await page.locator(".lec-continue").count() === 1 && await page.locator(".lec-pl").count() === 5);
  await page.fill("#lecSearch", "pivot");
  const filtered = await page.locator("#lecList .lec-row:visible").count();
  check("hub: transcript search filters the list", filtered >= 1 && filtered < rows, `${filtered}`);
  await page.fill("#lecSearch", "");
  const total1 = await page.textContent(".grid.cols-4 .card.stat .v");
  await page.click('.lec-speeds button:has-text("1.5×")');
  await page.waitForSelector('.lec-speeds button[aria-pressed="true"]:has-text("1.5×")');
  const total15 = await page.textContent(".grid.cols-4 .card.stat .v");
  check("hub: course length recalculates for 1.5× (225 WPM)", total1 !== total15, `${total1} → ${total15}`);
  check("speed: 1.5× saved in platform settings", (await page.evaluate(() => window.__studyBuddy.platform.settings.listen.rate)) === 1.5);
  await page.reload(); await page.waitForSelector("main h1");
  check("speed: preference persists after reload", await page.locator('.lec-speeds button[aria-pressed="true"]:has-text("1.5×")').count() === 1);
  await page.click('.lec-speeds button:has-text("1×")');

  // ---- lecture page + playback ----
  const LEC = "d465.lec.review.r4";
  await page.goto(BASE + `#/c/d465/lecture/${LEC}`);
  await page.waitForSelector(".lec-transcript");
  check("lecture: transcript with chapters", await page.locator(".lec-transcript section").count() >= 2);
  await page.click('.lec-ctl.primary');
  const started = await waitFor(page, () => { const s = window.__studyBuddy.player.state; return s.playing && s.chapterT > 0.5; });
  let s = await S(page);
  check("play: recorded audio starts", started && s.engine === "audio" && s.lec === LEC, JSON.stringify(s));
  check("play: 1× uses playbackRate 1 (150 WPM)", (await page.evaluate(() => window.__studyBuddy.player._audio.playbackRate)) === 1);
  check("play: measured WPM shown for recording ≈150", s.measured && Math.abs(s.measured - 150) < 3, String(s.measured));
  check("play: spoken paragraph highlighted", await waitFor(page, () => document.querySelectorAll(".lec-transcript .speaking").length === 1, null, 8000));
  for (const r of [1.25, 1.5]) {
    await page.click(`.lec-player .lec-speeds button:has-text("${r}×")`);
    const ok = await waitFor(page, (r) => window.__studyBuddy.player._audio.playbackRate === r && window.__studyBuddy.player.state.playing, r, 5000);
    s = await S(page);
    check(`speed: change to ${r}× during playback keeps playing (${150 * r} WPM)`, ok && Math.abs(s.measured - 150 * r) < 4, `measured ${s.measured}`);
  }
  await page.click('.lec-player .lec-speeds button:has-text("1×")');

  // pause / resume
  await page.click('.lec-ctl.primary');
  await waitFor(page, () => !window.__studyBuddy.player.state.playing, null, 5000);
  const tPaused = (await S(page)).t;
  await page.waitForTimeout(800);
  check("pause: playback stops and position holds", !(await S(page)).playing && Math.abs((await S(page)).t - tPaused) < 0.3);
  let d = await data(page);
  check("pause: position saved to storage", d.listening.pos?.lecId === LEC && Math.abs(d.listening.pos.t - tPaused) < 1.5, JSON.stringify(d.listening.pos));

  // navigation with the mini-player
  await page.click('.lec-ctl.primary');
  await waitFor(page, () => window.__studyBuddy.player.state.playing, null, 5000);
  await page.click('nav a:has-text("Dashboard")');
  await page.waitForSelector("#lis-h");
  await page.waitForTimeout(600);
  check("navigate: mini-player visible and still playing on the dashboard", await page.isVisible("#miniplayer") && (await S(page)).playing);
  check("navigate: dashboard shows the Lectures card", await page.locator("#lis-h").count() === 1);
  const msTitle = await page.evaluate(() => navigator.mediaSession?.metadata?.title || null);
  check("media session: lock-screen metadata set", msTitle === null ? "skip" : msTitle.length > 0, String(msTitle));

  // skipping does not count as heard
  await page.click('.mp-btn[aria-label="Back 15 seconds"]');
  await page.evaluate(() => window.__studyBuddy.player.nextChapter());
  await page.waitForTimeout(600);
  d = await data(page);
  check("skip: skipping a chapter does not mark it heard", !d.listening.events.some(e => e.kind === "chapter" && e.ch === 0 && e.lecId === LEC));

  // persistence across reload (close/reopen)
  await page.evaluate(() => window.__studyBuddy.player.pause());
  const before = (await data(page)).listening.pos;
  await page.goto(BASE + "#/c/d465/lectures"); await page.waitForSelector("#lecList"); await page.reload(); await page.waitForSelector(".lec-continue");
  check("reload: Continue Listening card shows the saved lecture", (await page.textContent(".lec-continue")).includes("Exam review: visualizations"));
  await page.click('#lecContinue');
  await waitFor(page, () => window.__studyBuddy.player.state.playing, null, 8000);
  s = await S(page);
  check("reload: resume restores lecture and chapter", s.lec === LEC && s.ch === before.ch, JSON.stringify({ s, before }));

  // full listen at high speed (test-only): chapters heard, lecture completed, XP, auto-advance
  await page.evaluate(() => { const a = window.__studyBuddy.player._audio; window.__fast = setInterval(() => { if (a.playbackRate !== 8) a.playbackRate = 8; }, 100); });
  await page.evaluate(() => window.__studyBuddy.player.restart());
  const done = await waitFor(page, (L) => window.__studyBuddy.data("d465").listening.events.some(e => e.kind === "complete" && e.lecId === L), LEC, 90000);
  d = await data(page);
  const chEvents = d.listening.events.filter(e => e.kind === "chapter" && e.lecId === LEC).map(e => e.ch);
  check("complete: every chapter recorded as heard, then the lecture completes", done && [0, 1].every(i => chEvents.includes(i)), JSON.stringify(chEvents));
  const adv = await waitFor(page, (L) => window.__studyBuddy.player.state.lecture?.id !== L, LEC, 10000);
  check("auto-advance: next lecture in course order starts", adv && (await S(page)).lec === "d465.lec.r-markdown", (await S(page)).lec);
  await page.evaluate(() => { clearInterval(window.__fast); window.__studyBuddy.player.pause(); });
  const xp = await page.evaluate(async () => { const app = window.__studyBuddy; const mod = await app.module("d465"); const dd = app.derive("d465", mod); return { lectureXp: dd.ledger.filter(e => e.sessionId.startsWith("listen:")).reduce((a, e) => a + e.amount, 0), statuses: [...new Set(Object.values(dd.states).map(x => x.status))], passes: dd.ready.passes, attempts: dd.data.attempts.length }; });
  check("xp: completion earns modest engagement XP", xp.lectureXp === 10, JSON.stringify(xp));
  check("separation: listening leaves mastery and readiness untouched", xp.statuses.length === 1 && xp.statuses[0] === "untested" && xp.passes === 0 && xp.attempts === 0, JSON.stringify(xp));
  // repeat same day: no more XP
  await page.evaluate(L => { const app = window.__studyBuddy; const dd = app.data("d465"); const now = Date.now(); dd.listening.events.push({ id: "rep1", kind: "complete", lecId: L, ts: now, day: app.today() }); app.save("d465", dd); }, LEC);
  const xp2 = await page.evaluate(async () => { const app = window.__studyBuddy; const dd = app.derive("d465", await app.module("d465")); return dd.ledger.filter(e => e.sessionId.startsWith("listen:")).reduce((a, e) => a + e.amount, 0); });
  check("xp: same-day replay earns nothing more", xp2 === 10, String(xp2));

  // hub reflects completion; concept page shows exposure line
  await page.goto(BASE + "#/c/d465/lectures"); await page.waitForSelector("#lecList"); await page.reload(); await page.waitForSelector("#lecList");
  check("hub: completed lecture marked ✓", (await page.textContent(`.lec-row[data-lec="${LEC}"] .lec-rowplay .lec-mark`)).includes("✓"));
  check("hub: listening history lists the completed lecture", (await page.textContent("#lecHistory")).includes("Exam review: visualizations") && (await page.textContent("#lecHistory")).includes("completed"));
  await page.goto(BASE + "#/c/d465/concept/r-ggplot"); await page.waitForSelector("main h1");
  check("concept: lecture exposure line shown", (await page.textContent("main")).includes("Listen: Visualizing with ggplot2"));

  // stale audio falls back to the device voice
  const stale = await page.evaluate(async () => { const app = window.__studyBuddy; const cat = await app.lectures("d465"); const lec = cat.byId.get("d465.lec.r-ggplot"); const m = cat.audio.lectures[lec.id].chapters[0]; const keep = m.hash; m.hash = "00000000"; const r = app.player.audioFor(lec, 0); m.hash = keep; return r === null; });
  check("stale audio: a recording that no longer matches the transcript is not used", stale);

  // device voice engine
  const hasSpeech = await page.evaluate(() => window.__studyBuddy.player.hasSpeech);
  if (hasSpeech) {
    await page.goto(BASE + "#/c/d465/lectures"); await page.waitForSelector("#lecSettings");
    await page.click("#lecSettings summary");
    await page.check('input[name="lecEngine"][value="speech"]');
    await page.evaluate(() => { const app = window.__studyBuddy; const cat = app.lectureCache.get("d465"); app.player.start({ courseId: "d465", cat, ids: ["d465.lec.review.r5"], from: null }); });
    await page.waitForTimeout(800);
    check("speech: device-voice engine selected and running", (await S(page)).engine === "speech");
    await page.evaluate(() => window.__studyBuddy.player.pause());
    await page.check('input[name="lecEngine"][value="auto"]');
  } else check("speech: device voice", "skip", "no speechSynthesis in this browser");

  // narrow screen
  const m = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const mp = await m.newPage();
  for (const r of ["#/c/d465/lectures", `#/c/d465/lecture/${LEC}`]) {
    await mp.goto(BASE + r); await mp.waitForSelector("main h1"); await mp.waitForTimeout(300);
    const ov = await mp.evaluate(() => {
      const vw = document.documentElement.clientWidth;
      const over = e => e.getBoundingClientRect().right > vw + 1;
      const inScroller = e => { for (let a = e.parentElement; a && a !== document.body; a = a.parentElement) { const o = getComputedStyle(a).overflowX; if (o === "auto" || o === "scroll" || o === "hidden") return true; } return false; };
      // Top-most offenders: overflowing elements whose parent does not overflow, outside scroll containers.
      const out = [...document.querySelectorAll("body *")].filter(e => over(e) && !inScroller(e) && !(e.parentElement && over(e.parentElement))).slice(0, 6).map(e => `${e.parentElement?.tagName.toLowerCase()}${e.parentElement?.className ? "." + String(e.parentElement.className).trim().split(/\s+/).join(".") : ""} > ${e.tagName.toLowerCase()}${e.id ? "#" + e.id : ""}${e.className && typeof e.className === "string" ? "." + e.className.trim().split(/\s+/).join(".") : ""}:${Math.round(e.getBoundingClientRect().right)}`);
      // Overflowing text (inline content wider than its box) is not an element box, so check text nodes too.
      const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let n; (n = tw.nextNode()) && out.length < 10;) {
        if (!n.textContent.trim() || inScroller(n) ) continue;
        const r = document.createRange(); r.selectNodeContents(n); const b = r.getBoundingClientRect();
        if (b.width && b.right > vw + 1) out.push(`text in ${n.parentElement.tagName.toLowerCase()}.${String(n.parentElement.className).trim().split(/\s+/).join(".")} "${n.textContent.trim().slice(0, 40)}":${Math.round(b.right)}`);
      }
      const w0 = document.documentElement.scrollWidth;
      // Elimination: hide blocks to find the deepest element whose removal ends the overflow.
      if (w0 > vw + 1) {
        const name = b => `${b.tagName.toLowerCase()}${b.id ? "#" + b.id : ""}.${String(b.className).trim().split(/\s+/).join(".")}`;
        const fixes = b => { const prev = b.style.display; b.style.display = "none"; const w = document.documentElement.scrollWidth; b.style.display = prev; return w <= vw + 1; };
        let node = document.body, path = [];
        for (let depth = 0; depth < 25; depth++) {
          const hit = [...node.children].find(fixes);
          if (!hit) break;
          path.push(name(hit)); node = hit;
        }
        out.push(`culprit path: ${path.join(" > ")}`);
        if (node !== document.body) { const r = node.getBoundingClientRect(); out.push(`culprit box ${Math.round(r.left)}..${Math.round(r.right)}, scrollWidth ${node.scrollWidth}, display ${getComputedStyle(node).display}`); }
      }
      return { w: w0, out };
    });
    check(`mobile 390px: no horizontal overflow on ${r}`, ov.w <= 392, `${ov.w}px${ov.out.length ? " " + ov.out.join(", ") : ""}`);
  }
  await m.close();

  check("no console errors", errors.length === 0, errors.slice(0, 3).join(" | "));
  await browser.close();
  const fail = results.filter(r => r.ok === false);
  const skip = results.filter(r => r.ok === "skip");
  console.log(`\n${results.length - fail.length - skip.length}/${results.length} passed${skip.length ? `, ${skip.length} skipped` : ""}`);
  process.exit(fail.length ? 1 : 0);
})();
