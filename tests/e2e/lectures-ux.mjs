// Lecture Mode usability checks (2.4.0): finding your place and moving around, as reported by the
// learner. Covers: Continue Listening details, exact resume after refresh and after closing and
// reopening the app, the module > lecture > chapter playlist (auto-expanded to where you are,
// one-tap jumps, status marks), the draggable scrubber, persistent controls, skipping a lecture
// without completing it, per-lecture positions when switching, speed changes that keep your place,
// separate lecture and course progress, and iPhone-size touch targets.
// Usage: serve the repo root, then: node tests/e2e/lectures-ux.mjs [baseUrl]   (BROWSER=chromium|firefox|webkit)
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const playwright = require("playwright");
const BROWSER = process.env.BROWSER || "chromium";
const BASE = process.argv[2] || "http://localhost:8765/";
const results = [];
const check = (name, ok, info = "") => { const v = ok === "skip" ? "skip" : !!ok; results.push({ name, ok: v, info }); console.log(`${v === "skip" ? "SKIP" : v ? "PASS" : "FAIL"}  ${name}${info ? "  — " + info : ""}`); };
const S = page => page.evaluate(() => { const s = window.__studyBuddy.player.state; return { loaded: s.loaded, lec: s.lecture?.id, ch: s.ch, t: Math.round((s.chapterT || 0) * 10) / 10, playing: s.playing, rate: s.rate, engine: s.engine, ended: s.ended }; });
const data = page => page.evaluate(() => window.__studyBuddy.data("d465"));
const waitFor = async (page, fn, arg, ms = 20000) => { try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };
const playingPast = (page, sec, lec) => waitFor(page, ([sec, lec]) => { const s = window.__studyBuddy.player.state; return s.playing && s.chapterT > sec && (!lec || s.lecture?.id === lec); }, [sec, lec]);
const JOINS = "d465.lec.sql-joins", M3REV = "d465.lec.review.m3";

(async () => {
  const launchArgs = BROWSER === "chromium" ? { args: ["--autoplay-policy=no-user-gesture-required"] } : BROWSER === "firefox" ? { firefoxUserPrefs: { "media.autoplay.default": 0, "media.autoplay.blocking_policy": 0 } } : {};
  const browser = await playwright[BROWSER].launch(launchArgs);
  console.log(`Browser: ${BROWSER} ${browser.version()}`);
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  let page = await ctx.newPage();
  let d;
  const errors = [];
  const watch = pg => { pg.on("pageerror", e => errors.push(`[after ${results.length}] ${e}`)); pg.on("console", m => { if (m.type() === "error") errors.push(`[after ${results.length}] ${m.text()}`); }); };
  watch(page);

  // ---- 1. first visit: course start is visible, nothing pretends to be in progress ----
  await page.goto(BASE + "#/c/d465/lectures"); await page.waitForSelector("#lecTree");
  check("first visit: Continue card offers to start the course", (await page.textContent("#lecContinue")).includes("Start"));
  check("first visit: first module open, others collapsed", await page.locator("details.lec-mod-d[open]").count() === 1);
  check("first visit: every lecture unstarted", await page.locator('.lec-row[data-status="none"]').count() === 31);
  const hubOrder = await page.evaluate(() => { const c = document.querySelector(".lec-continue"), t = document.querySelector(".lec-tree-card"), st = document.querySelector(".grid.cols-4"); return c.compareDocumentPosition(t) & 4 && t.compareDocumentPosition(st) & 4; });
  check("hub: Continue Listening is the first card, then the course playlist", !!hubOrder);

  // ---- 2. one tap on a lecture in the tree plays it; status marks follow ----
  await page.click('.lec-mod[data-module="M3"] summary');
  await page.click(`.lec-row[data-lec="${JOINS}"] .lec-rowplay`);
  check("tree: one tap on a lecture starts it", await playingPast(page, 1, JOINS));
  check("status: lecture row shows now playing", await page.getAttribute(`.lec-row[data-lec="${JOINS}"]`, "data-status") === "now");
  check("status: module shows now playing", await page.getAttribute('.lec-mod[data-module="M3"]', "data-status") === "now");
  check("tree: playing lecture expanded automatically", await page.isVisible(`#chl-${JOINS.replace(/\./g, "\\.")}`));
  // one tap on a chapter
  await page.click(`.lec-row[data-lec="${JOINS}"] .lec-chrow[data-ch="2"]`);
  check("tree: one tap on a chapter jumps to it", await waitFor(page, () => { const s = window.__studyBuddy.player.state; return s.ch === 2 && s.playing && s.chapterT > 0.5; }));
  check("status: chapter row shows now playing", await page.getAttribute(`.lec-row[data-lec="${JOINS}"] .lec-chrow[data-ch="2"]`, "data-status") === "now");
  check("status: skipped chapters are not marked heard", await page.getAttribute(`.lec-row[data-lec="${JOINS}"] .lec-chrow[data-ch="0"]`, "data-status") !== "done");

  // ---- 3. lecture page: scrubber, persistent controls, progress indicators ----
  await page.goto(BASE + `#/c/d465/lecture/${JOINS}`); await page.waitForSelector("#lecSeek");
  check("lecture page: mini-player hidden on the playing lecture's own page", await page.isHidden("#miniplayer"));
  for (const l of ["Previous chapter", "Back 15 seconds", "Forward 30 seconds", "Next chapter"]) check(`lecture page: "${l}" control`, await page.locator(`.lec-ctl[aria-label="${l}"]`).count() === 1);
  check("lecture page: separate lecture and course progress", await page.isVisible("#lecProg") && await page.isVisible("#courseProg") && (await page.textContent("#lecProg")) !== (await page.textContent("#courseProg")));
  // drag the scrubber with the mouse to ~60%
  let s = await S(page);
  await page.locator("#lecSeek").scrollIntoViewIfNeeded();
  const box = await page.locator("#lecSeek").boundingBox();
  const durCh = await page.evaluate(() => window.__studyBuddy.player.state.chapterDuration);
  await page.mouse.move(box.x + box.width * 0.1, box.y + box.height / 2); await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.4, box.y + box.height / 2, { steps: 5 });
  await page.mouse.move(box.x + box.width * 0.6, box.y + box.height / 2, { steps: 5 }); await page.mouse.up();
  await page.waitForTimeout(700);
  s = await S(page);
  check("scrubber: dragging seeks within the chapter", s.ch === 2 && Math.abs(s.t - durCh * 0.6) < Math.max(4, durCh * 0.08), `t=${s.t} of ${durCh.toFixed(1)}`);
  const heardAfterSeek = (await data(page)).listening.events.filter(e => e.lecId === JOINS && e.kind === "chapter" && e.ch === 2).length;
  check("scrubber: seeking does not count as listening", heardAfterSeek === 0);
  // back 15 / forward 30
  s = await S(page);
  await page.click('.lec-ctl[aria-label="Back 15 seconds"]'); await page.waitForTimeout(400);
  const sBack = await S(page);
  check("controls: back 15 s", sBack.ch === 2 && sBack.t < s.t - 10, `${s.t} → ${sBack.t}`);
  await page.click('.lec-ctl[aria-label="Forward 30 seconds"]'); await page.waitForTimeout(400);
  const sFwd = await S(page);
  check("controls: forward 30 s (or into the next chapter)", (sFwd.ch === 2 && sFwd.t > sBack.t + 25) || sFwd.ch === 3, `${sBack.t} → ch${sFwd.ch} ${sFwd.t}`);
  await page.click('.lec-ctl[aria-label="Next chapter"]'); await page.waitForTimeout(400);
  const chN = (await S(page)).ch;
  await page.click('.lec-ctl[aria-label="Previous chapter"]'); await page.waitForTimeout(400);
  check("controls: next and previous chapter", chN === Math.min(sFwd.ch + 1, 4) && (await S(page)).ch <= chN, `${sFwd.ch} → ${chN} → ${(await S(page)).ch}`);

  // ---- 4. speed change keeps the place ----
  await page.click('.lec-row[data-lec="' + JOINS + '"] .lec-chrow[data-ch="1"]');
  await playingPast(page, 3, JOINS);
  const before = await S(page);
  await page.click('.lec-speeds button:has-text("1.5×")'); await page.waitForTimeout(900);
  const after = await S(page);
  check("speed: changing speed keeps chapter and position", after.ch === before.ch && after.t >= before.t && after.t - before.t < 4 && after.rate === 1.5 && after.playing, `${JSON.stringify(before)} → ${JSON.stringify(after)}`);
  await page.click('.lec-speeds button:has-text("1×")'); await page.waitForTimeout(500);
  const afterBack = await S(page);
  check("speed: changing back keeps the place too", afterBack.ch === before.ch && afterBack.t >= after.t - 0.3, `${after.t} → ${afterBack.t}`);

  // ---- 5. switching lectures keeps each lecture's own position ----
  await page.evaluate(() => window.__studyBuddy.player.pause());
  const joinsPos = await S(page);
  await page.goto(BASE + "#/c/d465/lectures"); await page.waitForSelector("#lecTree");
  check("hub: mini-player visible away from the lecture page", await page.isVisible("#miniplayer"));
  await page.click(`.lec-row[data-lec="${M3REV}"] .lec-rowplay`);
  await playingPast(page, 2, M3REV);
  check("status: previous lecture now shows in progress", await page.getAttribute(`.lec-row[data-lec="${JOINS}"]`, "data-status") === "part");
  await page.click(`.lec-row[data-lec="${JOINS}"] .lec-rowplay`);
  await waitFor(page, L => window.__studyBuddy.player.state.lecture?.id === L, JOINS);
  await page.waitForTimeout(300);
  const back = await S(page);
  check("switching: returning to a lecture resumes its own position", back.lec === JOINS && back.ch === joinsPos.ch && Math.abs(back.t - joinsPos.t) < 1.5, `${JSON.stringify(joinsPos)} → ${JSON.stringify(back)}`);
  const m3pos = (await data(page)).listening.perLecture[M3REV];
  check("switching: the lecture left behind kept its place", m3pos && m3pos.t > 1, JSON.stringify(m3pos));

  // ---- 6. skip an entire lecture without completing it ----
  await page.goto(BASE + `#/c/d465/lecture/${JOINS}`); await page.waitForSelector("#lecSkipLec");
  await playingPast(page, 0.5, JOINS);
  const evBefore = (await data(page)).listening.events.filter(e => e.lecId === JOINS).length;
  await page.click("#lecSkipLec");
  await waitFor(page, L => window.__studyBuddy.player.state.lecture?.id !== L, JOINS);
  const skipped = await S(page);
  d = await data(page);
  check("skip lecture: moves to the next lecture in course order", skipped.lec === M3REV, skipped.lec);
  check("skip lecture: the skipped lecture is not completed or marked heard", !d.listening.events.some(e => e.lecId === JOINS && e.kind === "complete") && d.listening.events.filter(e => e.lecId === JOINS).length === evBefore);
  check("skip lecture: the skipped lecture keeps its place", (d.listening.perLecture[JOINS]?.t || 0) > 0 || (d.listening.perLecture[JOINS]?.ch || 0) > 0, JSON.stringify(d.listening.perLecture[JOINS]));

  // ---- 7. refresh: exact place restored, paused, one tap resumes ----
  await page.click(`.lec-row[data-lec="${M3REV}"] .lec-chrow[data-ch="1"]`).catch(() => page.evaluate(() => window.__studyBuddy.player.gotoChapter(1)));
  await playingPast(page, 4, M3REV);
  await page.evaluate(() => window.__studyBuddy.player.pause());
  const saved = await S(page);
  await page.goto(BASE + "#/c/d465/lectures"); await page.waitForSelector("#lecTree"); await page.reload();
  check("refresh: the player reloads the last lecture", await waitFor(page, L => window.__studyBuddy.player.state.loaded && window.__studyBuddy.player.state.lecture.id === L, saved.lec, 8000));
  let r1 = await S(page);
  check("refresh: exact chapter and time restored, paused", r1.ch === saved.ch && Math.abs(r1.t - saved.t) < 0.6 && !r1.playing, `${JSON.stringify(saved)} → ${JSON.stringify(r1)}`);
  const cont = await page.textContent(".lec-continue");
  check("refresh: Continue card shows module, lecture, chapter, timestamp and time left", cont.includes("M3 ·") && cont.includes("Exam review") && cont.includes(`Chapter ${saved.ch + 1} of`) && /At \d+:\d\d of \d+:\d\d/.test(cont) && cont.includes("left in the lecture"), cont.replace(/\s+/g, " ").slice(0, 220));
  check("refresh: mini-player shows the restored lecture", await page.isVisible("#miniplayer") && (await page.textContent(".mp-title")).length > 0);
  await page.click("#lecContinue");
  await waitFor(page, () => window.__studyBuddy.player.state.playing, null, 8000);
  r1 = await S(page);
  check("refresh: one tap resumes from the saved place", r1.playing && r1.ch === saved.ch && r1.t >= saved.t - 0.5 && r1.t < saved.t + 4, JSON.stringify(r1));
  await page.evaluate(() => window.__studyBuddy.player.pause());
  const saved2 = await S(page);

  // ---- 8. close the app and reopen it (new browser context with the same stored data) ----
  const state = await ctx.storageState();
  await ctx.close();
  const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 900 }, storageState: state });
  page = await ctx2.newPage(); watch(page);
  await page.goto(BASE); await page.waitForSelector("main h1");
  check("reopen: last lecture loaded at the exact place, paused", await waitFor(page, ([L, ch]) => { const s = window.__studyBuddy.player.state; return s.loaded && s.lecture.id === L && s.ch === ch; }, [saved2.lec, saved2.ch], 8000));
  const r2 = await S(page);
  check("reopen: time within half a second of where it stopped", Math.abs(r2.t - saved2.t) < 0.6, `${saved2.t} → ${r2.t}`);
  check("reopen: mini-player visible on the dashboard", await page.isVisible("#miniplayer"));
  await page.goto(BASE + "#/c/d465/lectures"); await page.waitForSelector("#lecTree");
  const vis = await page.evaluate(([L, ch]) => {
    const box = document.querySelector("#lecTree").getBoundingClientRect();
    const row = document.querySelector(`.lec-row[data-lec="${L}"]`);
    const chEl = row.querySelector(`.lec-chrow[data-ch="${ch}"]`);
    const r = chEl.getBoundingClientRect();
    return { open: row.classList.contains("open"), modOpen: row.closest("details").open, inBox: r.top >= box.top - 1 && r.bottom <= box.bottom + 1 && r.height > 0 };
  }, [saved2.lec, saved2.ch]);
  check("reopen: playlist auto-expanded and scrolled to the lecture and chapter", vis.open && vis.modOpen && vis.inBox, JSON.stringify(vis));
  await page.click(`.mp-play`);
  r1 = await S(page);
  await waitFor(page, () => window.__studyBuddy.player.state.playing, null, 8000);
  check("reopen: mini-player play resumes at the saved place", (await S(page)).playing && Math.abs((await S(page)).t - saved2.t) < 3);

  // ---- 9. finishing a lecture: completed mark, its position cleared, Continue moves on ----
  const target = await page.evaluate(() => { const cat = window.__studyBuddy.lectureCache.get("d465"); const ids = cat.lectures.map(l => l.id); let best = null; for (let i = 0; i < ids.length - 1; i++) { const a = cat.audio.lectures[ids[i]]; const dur = a.chapters.reduce((x, c) => x + c.duration, 0); if (!best || dur < best.dur) best = { id: ids[i], next: ids[i + 1], dur }; } return best; });
  await page.evaluate(() => window.__studyBuddy.player.setAutoAdvance(false));
  await page.evaluate(L => { const app = window.__studyBuddy; const cat = app.lectureCache.get("d465"); const ids = cat.lectures.map(l => l.id); app.player.start({ courseId: "d465", cat, ids, index: ids.indexOf(L), from: null }); const a = app.player._audio; window.__fast = setInterval(() => { if (a.playbackRate !== 8) a.playbackRate = 8; }, 100); }, target.id);
  const fin = await waitFor(page, L => window.__studyBuddy.data("d465").listening.events.some(e => e.kind === "complete" && e.lecId === L), target.id, 120000);
  await page.evaluate(() => clearInterval(window.__fast));
  await page.waitForTimeout(400);
  d = await data(page);
  check("finish: lecture completes", fin, target.id);
  check("finish: its resume point is cleared (replay starts from the top)", !d.listening.perLecture[target.id], JSON.stringify(d.listening.perLecture[target.id]));
  check("finish: Continue Listening moves on to the next lecture", d.listening.pos?.lecId === target.next, JSON.stringify(d.listening.pos));
  await page.goto(BASE + "#/c/d465/lectures"); await page.waitForSelector("#lecTree");
  check("status: finished lecture marked completed", await page.getAttribute(`.lec-row[data-lec="${target.id}"]`, "data-status") === "done");
  await page.evaluate(() => window.__studyBuddy.player.setAutoAdvance(true));
  await ctx2.close();

  // ---- 10. iPhone: touch targets, five persistent controls, no overflow ----
  const dev = playwright.devices["iPhone 13"];
  const ctx3 = await browser.newContext(BROWSER === "firefox" ? { viewport: dev.viewport, userAgent: dev.userAgent, storageState: state } : { ...dev, storageState: state });
  const ph = await ctx3.newPage(); watch(ph);
  await ph.goto(BASE + "#/c/d465/lectures"); await ph.waitForSelector("#lecTree");
  await waitFor(ph, () => window.__studyBuddy.player.state.loaded, null, 8000);
  await ph.waitForTimeout(400);
  const mini = await ph.evaluate(() => [...document.querySelectorAll("#miniplayer .mp-ctls button")].map(b => { const r = b.getBoundingClientRect(); return { l: b.getAttribute("aria-label"), w: Math.round(r.width), h: Math.round(r.height), vis: r.width > 0 && r.right <= innerWidth + 1 }; }));
  check("iPhone: mini-player has all five controls", mini.length === 5 && mini.every(b => b.vis), JSON.stringify(mini.map(b => b.l)));
  check("iPhone: mini-player controls are at least 44×44", mini.every(b => b.w >= 44 && b.h >= 44), JSON.stringify(mini.map(b => `${b.w}x${b.h}`)));
  const rowsH = await ph.evaluate(() => [...document.querySelectorAll(".lec-rowplay, .lec-expand, .lec-chrow")].filter(e => e.getBoundingClientRect().height > 0).map(e => Math.round(e.getBoundingClientRect().height)));
  check("iPhone: playlist rows are at least 44 px tall", rowsH.length > 0 && Math.min(...rowsH) >= 44, `min ${Math.min(...rowsH)}`);
  const contBtn = await ph.locator("#lecContinue").boundingBox();
  check("iPhone: Continue button is large and above the fold", contBtn && contBtn.height >= 48 && contBtn.y + contBtn.height < dev.viewport.height, JSON.stringify(contBtn));
  const ow = await ph.evaluate(() => document.documentElement.scrollWidth);
  check("iPhone: no horizontal overflow on the hub", ow <= dev.viewport.width + 1, `${ow}px`);
  const lecId = await ph.evaluate(() => window.__studyBuddy.player.state.lecture.id);
  await ph.goto(BASE + `#/c/d465/lecture/${lecId}`); await ph.waitForSelector("#lecSeek");
  const ctl = await ph.evaluate(() => [...document.querySelectorAll(".lec-ctls .lec-ctl, #lecSeek")].map(b => { const r = b.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; }));
  check("iPhone: lecture-page controls and scrubber are at least 44 px tall", ctl.every(b => b.h >= 44 && b.w >= 44), JSON.stringify(ctl));
  const ow2 = await ph.evaluate(() => document.documentElement.scrollWidth);
  check("iPhone: no horizontal overflow on the lecture page", ow2 <= dev.viewport.width + 1, `${ow2}px`);
  await ctx3.close();

  check("no console errors", errors.length === 0, errors.slice(0, 3).join(" | "));
  await browser.close();
  const fail = results.filter(r => r.ok === false), skip = results.filter(r => r.ok === "skip");
  console.log(`\n${results.length - fail.length - skip.length}/${results.length} passed${skip.length ? `, ${skip.length} skipped` : ""}`);
  process.exit(fail.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
