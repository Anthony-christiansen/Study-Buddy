// End-to-end, regression, accessibility-smoke and security-smoke tests.
// Browser: BROWSER=chromium (default) | firefox | webkit. CI runs all three (.github/workflows/ci.yml).
// Usage: start a static server at the repo root (npm run serve), then: node tests/e2e/run.mjs [baseUrl]
// Uses the globally installed Playwright (no npm dependency is added to the repo).
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
const require = createRequire(import.meta.url);
const playwright = require("playwright");
const { devices } = playwright;
const BROWSER = process.env.BROWSER || "chromium";
if (!["chromium", "firefox", "webkit"].includes(BROWSER)) throw new Error(`Unknown BROWSER ${BROWSER}`);
const BASE = process.argv[2] || "http://localhost:8765/";
const SHOTS = process.env.SHOTS || null;
const results = [];
const check = (name, ok, info = "") => { results.push({ name, ok: !!ok, info }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${info ? "  — " + info : ""}`); };

const LEGACY = JSON.stringify({ checks: { q1s0: true, q2s1: true }, fields: { sm_goal: "Reach 25% Speed share by end of Q8", t1_0_dec: "Raised ad budget" }, log: [{ q: "Q2", d: "Opened NYC" }], route: [0, 1] });

async function newPage(browser, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, ...opts });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(String(e)));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  return { ctx, page, errors };
}
const h1 = p => p.evaluate(() => document.querySelector("main h1")?.textContent || "");

async function answerCurrent(page, { right = true } = {}) {
  // Peek at the item via the debug handle to answer deterministically.
  return page.evaluate(async (right) => {
    const app = window.__studyBuddy; const d = app.data("d465"); const s = d.activeSession;
    const mod = await app.module("d465"); const it = app.findItem(mod, s.items[s.index]);
    const name = `q-${it.id.replace(/[^a-z0-9]/gi, "_")}`;
    if (it.type === "mc" || it.type === "multi") {
      const want = it.options.filter(o => right ? o.correct : !o.correct).map(o => o.id);
      const ids = it.type === "mc" ? [want[0]] : want;
      for (const id of ids) document.getElementById(`${name}-${id}`).click();
    } else {
      const inp = document.getElementById(`${name}-in`);
      inp.value = right ? String(it.answer) : "zzz"; inp.dispatchEvent(new Event("input", { bubbles: true }));
    }
    return it.id;
  }, right);
}

(async () => {
  const browser = await playwright[BROWSER].launch();
  console.log(`Browser: ${BROWSER} ${browser.version()}`);

  // 1. Legacy D361 preservation
  {
    const { ctx, page, errors } = await newPage(browser);
    await page.goto(BASE + "courses/d361/legacy/index.html");
    await page.evaluate(v => localStorage.setItem("studybuddy.d361.v1", v), LEGACY);
    await page.reload(); await page.waitForTimeout(300);
    check("legacy: D361 guide loads", (await page.title()).includes("D361"));
    check("legacy: saved checklist restored", await page.evaluate(() => document.getElementById("q1s0").checked));
    check("legacy: saved field restored", (await page.evaluate(() => document.getElementById("sm_goal").value)).includes("25%"));
    for (const f of ["index.html", "app.js", "styles.css"]) {
      // Fetch inside the page so the browser's own network path (and any proxy) is used.
      const sha = await page.evaluate(async url => { const buf = await (await fetch(url, { cache: "no-store" })).arrayBuffer(); return [...new Uint8Array(await crypto.subtle.digest("SHA-256", buf))].map(b => b.toString(16).padStart(2, "0")).join(""); }, BASE + "courses/d361/legacy/" + f);
      const want = { "index.html": "75b37be2161c4f9a8e02de97515f57865340028abca3963804a5786c1791cdd3", "app.js": "5069bcefce401b969804b58086cc0ac665249b7ff22ee6d720abc5ac26f7489f", "styles.css": "5d04dbd8904981ba5900aa00c12a8ff211bf8b1a1d0be0d93f1278a42aca0d5f" }[f];
      check(`legacy: ${f} byte-identical to v1 (sha256)`, sha === want);
    }
    // old deep links
    await page.goto(BASE + "#task2"); await page.waitForURL(/legacy\/index\.html#task2/, { timeout: 5000 }).catch(() => {});
    check("legacy: old root deep link #task2 redirects to archived guide", page.url().endsWith("courses/d361/legacy/index.html#task2"));
    await page.goto(BASE + "#q-3"); await page.waitForTimeout(400);
    check("legacy: #q-3 deep link opens quarter details", await page.evaluate(() => document.getElementById("q-3")?.open === true));
    // platform does not touch the legacy key
    await page.goto(BASE); await page.waitForTimeout(500);
    await page.goto(BASE + "#/c/d465/session/quick"); await page.waitForTimeout(500);
    check("legacy: platform use leaves studybuddy.d361.v1 unchanged", (await page.evaluate(() => localStorage.getItem("studybuddy.d361.v1"))) === LEGACY);
    check("legacy: no console errors", errors.length === 0, errors.join(" | "));
    await ctx.close();
  }

  // 2. Platform flows
  const { ctx, page, errors } = await newPage(browser);
  // Wait for the first render instead of a fixed delay: a cold start in WebKit on a CI runner can
  // take longer than 500 ms (this check once failed there with the same code passing on rerun).
  await page.goto(BASE); await page.waitForSelector("main h1", { timeout: 15000 }).catch(() => {});
  const rootH1 = await h1(page);
  check("root loads active course dashboard", rootH1 === "Data Applications", rootH1 === "Data Applications" ? "" : `h1 was "${rootH1}"`);
  check("dashboard shows a single next action", (await page.locator("section.hero .btn.primary").count()) === 1);
  check("unofficial-content banner present", (await page.getByText("Unofficial practice content.").count()) > 0);

  // baseline
  await page.goto(BASE + "#/c/d465/baseline"); await page.waitForTimeout(300);
  await page.selectOption("#lvl-M1", "strong"); await page.selectOption("#lvl-R3", "weak");
  await page.fill("#bOverall", "Not passed"); await page.click("button[type=submit]"); await page.waitForTimeout(400);
  const bl = await page.evaluate(() => window.__studyBuddy.data("d465").baseline.levels);
  check("baseline saves locally", bl.M1 === "strong" && bl.R3 === "weak");
  check("baseline: weak competency (R3) tops the priority queue", await page.evaluate(async () => { const a = window.__studyBuddy; const m = await a.module("d465"); return a.derive("d465", m).ranked[0].concept.competency === "R3"; }));

  // diagnostic: the next action once a baseline exists and nothing has been answered
  await page.goto(BASE + "#/"); await page.waitForTimeout(300);
  check("after baseline, the next action is the diagnostic", (await page.locator("section.hero h2").innerText()) === "Run the diagnostic");
  await page.click("section.hero .btn.primary"); await page.waitForTimeout(500);
  const diag = await page.evaluate(async () => { const a = window.__studyBuddy; const m = await a.module("d465"); const s = a.data("d465").activeSession; const its = s.items.map(k => a.findItem(m, k)); const comp = c => m.course.concepts.find(x => x.id === c).competency; return { kind: s.kind, n: its.length, concepts: new Set(its.map(i => i.concept)).size, m1: its.filter(i => comp(i.concept) === "M1").length, gen: its.filter(i => i.generator).length, total: m.course.concepts.length, m1Total: m.course.concepts.filter(c => c.competency === "M1").length }; });
  check("diagnostic: one fresh authored item per non-Strong concept", diag.kind === "diagnostic" && diag.n === diag.concepts && diag.n === diag.total - diag.m1Total && diag.m1 === 0 && diag.gen === 0, JSON.stringify(diag));
  check("diagnostic: no hint button", (await h1(page)) === "Diagnostic" && (await page.locator("button:has-text('Hint')").count()) === 0);
  await page.evaluate(() => { const a = window.__studyBuddy; const d = a.data("d465"); d.sessions = d.sessions.filter(s => s.id !== d.activeSession.id); d.activeSession = null; a.save("d465", d); });

  // quest: answer a few right and wrong, use hint, confidence, reload-resume
  await page.goto(BASE + "#/c/d465/session/quest"); await page.waitForTimeout(500);
  check("quest starts", (await h1(page)) === "Daily quest");
  const planned = await page.evaluate(() => window.__studyBuddy.data("d465").activeSession.items.length);
  check("quest length follows setting (15)", planned === 15, `planned ${planned}`);
  const fams = await page.evaluate(async () => { const a = window.__studyBuddy; const m = await a.module("d465"); return a.data("d465").activeSession.items.map(k => a.findItem(m, k).family); });
  check("quest never repeats a problem family", new Set(fams).size === fams.length);
  const held = await page.evaluate(async () => { const a = window.__studyBuddy; const m = await a.module("d465"); const ids = new Set(m.assessment.map(i => i.id)); return a.data("d465").activeSession.items.filter(k => ids.has(k)).length; });
  check("quest never serves held-out boss items", held === 0);
  // item 1: confident & correct
  await answerCurrent(page, { right: true });
  await page.click(".conf label:nth-of-type(3)");
  await page.click("button:has-text('Check answer')"); await page.waitForTimeout(150);
  check("feedback shows explanation after answer", (await page.locator(".feedback").count()) === 1);
  const xpShown = await page.locator(".feedback .xp-pop").count();
  check("XP awarded for a new correct variant", xpShown === 1);
  await page.keyboard.press("Enter"); await page.waitForTimeout(150);
  // item 2: wrong + confident → self-explanation and variant button
  await answerCurrent(page, { right: false });
  await page.click(".conf label:nth-of-type(3)");
  await page.keyboard.press("Enter"); await page.waitForTimeout(150);
  check("wrong answer: correct answer + option rationales shown", (await page.locator(".opt .why").count()) >= 2 || (await page.getByText("Answer:").count()) > 0);
  check("wrong answer: self-explanation prompt offered", (await page.locator("#selfx").count()) === 1);
  await page.fill("#selfx", "Because AND binds tighter than OR."); await page.locator("#selfx").blur();
  await page.click("button:has-text('Try an independent variant')"); await page.waitForTimeout(150);
  const planned2 = await page.evaluate(() => window.__studyBuddy.data("d465").activeSession.items.length);
  check("independent variant appended to session", planned2 === planned + 1);
  await page.click("button:has-text('Next')"); await page.waitForTimeout(150);
  // item 3: use hint then correct → assisted
  await page.click("button:has-text('Hint')");
  await answerCurrent(page, { right: true });
  await page.click("button:has-text('Check answer')"); await page.waitForTimeout(150);
  const last = await page.evaluate(() => { const d = window.__studyBuddy.data("d465"); return d.attempts.at(-1); });
  check("hint marks attempt assisted", last.assisted === true && last.correct === true);
  // reload → resume
  await page.reload(); await page.waitForTimeout(600);
  check("reload resumes the in-progress session", (await h1(page)) === "Daily quest" && (await page.locator(".q-item").count()) === 1);
  // finish the quest quickly
  for (let i = 0; i < 30; i++) {
    const done = await page.locator("h2:has-text('Session complete')").count(); if (done) break;
    if (await page.locator("button:has-text('Check answer')").count()) { await answerCurrent(page, { right: i % 4 !== 0 }); await page.click("button:has-text('Check answer')"); }
    await page.waitForTimeout(60);
    const nb = page.locator(".actions button.primary:has-text('Next'), .actions button.primary:has-text('Finish')"); if (await nb.count()) await nb.first().click();
    await page.waitForTimeout(60);
  }
  check("quest completes with summary", (await page.locator("h2:has-text('Session complete')").count()) === 1);
  check("clicked correct answers are recorded as correct (not skipped)", await page.evaluate(() => window.__studyBuddy.data("d465").attempts.filter(a => a.correct).length >= 5 && window.__studyBuddy.data("d465").attempts.filter(a => a.skipped).length === 0));
  const sum = await page.evaluate(() => { const d = window.__studyBuddy.data("d465"); return { attempts: d.attempts.length, sessions: d.sessions.length, active: d.activeSession, notes: (d.notes || []).length }; });
  check("attempts persisted as events", sum.attempts >= planned + 1 && sum.active === null && sum.notes === 1, JSON.stringify(sum));
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/quest-summary.png`, fullPage: true });

  // mastery cannot be farmed by repeating the same item
  const farm = await page.evaluate(async () => {
    const a = window.__studyBuddy; const m = await a.module("d465"); const d = a.data("d465");
    const it = m.practice.find(i => i.concept === "r-markdown");
    for (let k = 0; k < 40; k++) d.attempts.push({ id: `farm${k}`, courseId: "d465", itemId: it.id, itemVersion: 1, variantKey: it.id, family: it.family, concept: it.concept, role: "practice", mode: "quest", sessionId: `farm-s${k}`, ts: Date.now() - (40 - k) * 86400000, day: new Date(Date.now() - (40 - k) * 86400000).toISOString().slice(0, 10), correct: true, assisted: false, confidence: 3, response: null });
    a.save("d465", d);
    const st = a.derive("d465", m).states["r-markdown"];
    return { status: st.status, distinct: st.distinctVariants };
  });
  check("anti-memorization: 40 repeats of one item do not yield mastery", farm.status !== "mastered" && farm.distinct <= 2, JSON.stringify(farm));

  // journal, plan, accelerated mode, backup reminder
  await page.goto(BASE + "#/c/d465/journal"); await page.waitForTimeout(300);
  const openN = Number(((await page.locator("h2:has-text('Open (')").innerText()).match(/\d+/) || [0])[0]);
  check("journal lists the missed first attempts", openN >= 1 && (await page.locator("a:has-text('Practise this concept')").count()) === openN, `open ${openN}`);
  await page.goto(BASE + "#/"); await page.waitForTimeout(300);
  check("backup reminder appears once there is real progress", (await page.getByText("Back up your progress.").count()) === 1);
  check("dashboard shows today's summary", (await page.locator("#today-h + p").innerText()).includes("question(s)"));
  await page.goto(BASE + "#/c/d465/plan"); await page.waitForTimeout(300);
  const soon = await page.evaluate(() => { const d = new Date(Date.now() + 2 * 86400000); return d.toISOString().slice(0, 10); });
  await page.fill("#examDate", soon); await page.locator("#examDate").dispatchEvent("change"); await page.waitForTimeout(300);
  check("plan: a too-close exam date is flagged honestly", (await page.getByText("cannot shorten the required delayed reviews").count()) >= 1);
  await page.check("#accel"); await page.waitForTimeout(300);
  await page.goto(BASE + "#/c/d465/session/quest"); await page.waitForTimeout(500);
  const accelN = await page.evaluate(() => window.__studyBuddy.data("d465").activeSession.items.length);
  check("accelerated mode lengthens the daily quest (capped at 40)", accelN > 15 && accelN <= 40, `items ${accelN}`);
  await page.evaluate(() => { const a = window.__studyBuddy; const d = a.data("d465"); d.sessions = d.sessions.filter(s => s.id !== d.activeSession.id); d.activeSession = null; d.plan = { examDate: null, accelerated: false }; a.save("d465", d); });

  // boss battle
  await page.goto(BASE + "#/c/d465/boss"); await page.waitForTimeout(300);
  await page.click("button:has-text('Begin boss battle')"); await page.waitForTimeout(400);
  const bossItems = await page.evaluate(() => window.__studyBuddy.data("d465").activeBoss.items);
  const practiceIds = await page.evaluate(async () => (await window.__studyBuddy.module("d465")).practice.map(i => i.id));
  check("boss form has 20 items, all from held-out bank", bossItems.length === 20 && bossItems.every(i => i.startsWith("d465.h.") && !practiceIds.includes(i)));
  const concepts = await page.evaluate(async () => { const a = window.__studyBuddy; const m = await a.module("d465"); return new Set(a.data("d465").activeBoss.items.map(k => a.findItem(m, k).concept)).size; });
  check("boss form spans many concepts (stratified)", concepts >= 15, `${concepts} concepts`);
  check("boss shows no feedback before submit", (await page.locator(".feedback, .opt .why").count()) === 0);
  // answer all correctly via data then submit
  await page.evaluate(async () => { const a = window.__studyBuddy; const m = await a.module("d465"); const d = a.data("d465"); for (const k of d.activeBoss.items) { const it = a.findItem(m, k); d.activeBoss.responses[k] = it.type === "mc" ? it.options.find(o => o.correct).id : it.type === "multi" ? it.options.filter(o => o.correct).map(o => o.id) : String(it.answer); } d.activeBoss.index = d.activeBoss.items.length - 1; a.save("d465", d); });
  await page.reload(); await page.waitForTimeout(500);
  page.once("dialog", dlg => dlg.accept());
  await page.click("button:has-text('Submit battle')"); await page.waitForTimeout(400);
  check("boss scoring: all-correct form scores 100%", (await h1(page)) === "Boss defeated" && (await page.getByText("100% · 20 of 20").count()) === 1);
  const r1 = await page.evaluate(async () => { const a = window.__studyBuddy; const m = await a.module("d465"); return a.derive("d465", m).ready.checks.find(c => c.id === "boss").detail; });
  check("readiness counts one pass (needs 2 on separate days)", r1 === "1 of 2");
  check("boss results say whether the battle counts toward readiness", (await page.getByText("counts as one independent pass").count()) === 1);
  const stamp = await page.evaluate(() => window.__studyBuddy.data("d465").sessions.filter(s => s.kind === "boss").at(-1));
  check("boss session stamped with rules and content versions", stamp.rulesVersion === 2 && typeof stamp.contentVersion === "string", JSON.stringify({ r: stamp.rulesVersion, c: stamp.contentVersion }));
  await page.goto(BASE + "#/library"); await page.waitForTimeout(200);
  await page.goto(BASE + "#/c/d465/boss"); await page.waitForTimeout(300);
  check("boss history has a 'Counts toward readiness' column", (await page.locator("th:has-text('Counts toward readiness')").count()) === 1 && (await page.locator("td:text-is('Yes')").count()) === 1, await page.locator("table").last().innerText().catch(e => String(e)));
  // second boss prefers unseen items (42 held-out, 20 seen → a fresh form needs no reuse)
  await page.goto(BASE + "#/"); await page.waitForTimeout(200);
  await page.goto(BASE + "#/c/d465/boss"); await page.waitForTimeout(300);
  await page.click("button:has-text('Begin boss battle')"); await page.waitForTimeout(300);
  const b2 = await page.evaluate(() => window.__studyBuddy.data("d465").activeBoss);
  check("second boss form avoids previously seen held-out items", b2.reused === 0 && b2.items.every(i => !bossItems.includes(i)), `reused ${b2.reused}`);
  await page.evaluate(() => { const a = window.__studyBuddy; const d = a.data("d465"); d.sessions = d.sessions.filter(s => s.id !== d.activeBoss.id); d.activeBoss = null; a.save("d465", d); });

  // export → import into fresh context
  await page.goto(BASE + "#/settings"); await page.waitForTimeout(300);
  await page.fill("#cfg-quest-mix-due", "0.9"); await page.locator("#cfg-quest-mix-due").dispatchEvent("change"); await page.waitForTimeout(100);
  check("settings rejects due + weak shares above 1", (await page.evaluate(() => window.__studyBuddy.platform.settings?.config?.quest?.mix?.due)) === undefined && (await page.locator("#cfg-quest-mix-due[aria-invalid=true]").count()) === 1);
  await page.evaluate(() => { const a = window.__studyBuddy; a.platform.lastSeenRulesVersion = 1; a.savePlatform(); });
  await page.goto(BASE + "#/"); await page.waitForTimeout(300);
  check("dashboard explains the readiness-rules change once", (await page.getByText("Readiness rules updated").count()) === 1);
  await page.click("button:has-text('Got it')"); await page.goto(BASE + "#/settings"); await page.waitForTimeout(300);
  const [dl] = await Promise.all([page.waitForEvent("download"), page.click("button:has-text('Export all data')")]);
  const exportPath = await dl.path();
  await page.goto(BASE + "#/"); await page.waitForTimeout(300);
  check("backup reminder clears after an export", (await page.getByText("Back up your progress.").count()) === 0);
  const exported = JSON.parse(readFileSync(exportPath, "utf8"));
  check("export contains course data", !!exported.keys["studybuddy.course.d465.v2"] && exported.app === "study-buddy");
  const fresh = await newPage(browser);
  await fresh.page.goto(BASE + "#/settings"); await fresh.page.waitForTimeout(300);
  await fresh.page.setInputFiles("#importFile", exportPath); await fresh.page.waitForTimeout(500);
  const imported = await fresh.page.evaluate(() => window.__studyBuddy.data("d465").attempts.length);
  const orig = await page.evaluate(() => window.__studyBuddy.data("d465").attempts.length);
  check("import restores all attempts in a new browser", imported === orig, `${imported} vs ${orig}`);
  await fresh.page.setInputFiles("#importFile", exportPath); await fresh.page.waitForTimeout(400);
  check("re-import is idempotent", (await fresh.page.evaluate(() => window.__studyBuddy.data("d465").attempts.length)) === orig);
  check("import made an automatic backup", (await fresh.page.evaluate(() => window.__studyBuddy.store.listBackups().length)) >= 1);
  await fresh.ctx.close();

  // SB-04: a baseline saved under the old C1–C6 codes is flagged for re-mapping
  await page.evaluate(() => { const a = window.__studyBuddy; const d = a.data("d465"); d.baseline.levels = { C1: "weak", C4: "strong" }; a.save("d465", d); });
  await page.goto(BASE + "#/library"); await page.goto(BASE + "#/"); await page.waitForTimeout(300);
  check("old-code baseline shows a re-mapping notice", (await page.getByText("Your baseline needs re-mapping.").count()) === 1);

  // corrupted storage recovery
  await page.evaluate(() => localStorage.setItem("studybuddy.course.d465.v2", "{broken"));
  await page.goto(BASE + "#/c/d465"); await page.reload();
  await page.waitForFunction(() => document.querySelector("main h1")?.textContent === "Data Applications", null, { timeout: 15000 }).catch(() => {});
  check("corrupted data: app still loads", (await h1(page)) === "Data Applications");
  check("corrupted data: raw value kept aside", await page.evaluate(() => Object.keys(localStorage).some(k => k.startsWith("studybuddy.corrupt."))));

  // XSS-style content cannot inject markup (import a hostile baseline note)
  await page.evaluate(() => { const a = window.__studyBuddy; const d = a.data("d465"); d.baseline.notes = '<img src=x onerror="window.__pwned=1">'; d.baseline.overall = '<script>window.__pwned=2</script>'; a.save("d465", d); });
  await page.goto(BASE + "#/c/d465/baseline"); await page.waitForTimeout(300);
  check("security: stored text rendered inertly (no script execution)", !(await page.evaluate(() => window.__pwned)));
  const csp = await page.evaluate(() => document.querySelector('meta[http-equiv="Content-Security-Policy"]').content);
  check("security: CSP blocks inline script and objects", csp.includes("script-src 'self'") && !csp.includes("'unsafe-inline'") && csp.includes("object-src 'none'"));
  check("security: main app CSP forbids eval (WebR is isolated in lab-runner.html)", !csp.includes("unsafe-eval") && !csp.includes("wasm-unsafe-eval") && !csp.includes("r-wasm.org"));

  // library & course switching
  await page.goto(BASE + "#/library"); await page.waitForTimeout(300);
  check("library lists active, archived and planned courses", (await page.getByRole("heading", { name: "Archived" }).count()) === 1 && (await page.getByRole("heading", { name: "Planned" }).count()) === 1);
  await page.goto(BASE + "#/c/d469"); await page.waitForTimeout(200);
  check("planned course is labelled as having no content", (await page.getByText("No study content exists yet").count()) === 1);

  // accessibility smoke: every page has one h1, labelled inputs, images/controls named
  for (const r of ["#/", "#/c/d465/tree", "#/c/d465/concept/r-ggplot", "#/c/d465/baseline", "#/library", "#/profile", "#/settings", "#/releases", "#/method", "#/c/d465/boss", "#/c/d465/lab", "#/c/d465/lab/d465.lab.rgg.01", "#/c/d465/session/quick", "#/c/d465/plan", "#/c/d465/journal"]) {
    await page.goto(BASE + r); await page.waitForTimeout(250);
    const a = await page.evaluate(() => {
      const h1s = document.querySelectorAll("main h1").length;
      const unlabeled = [...document.querySelectorAll("main input:not([type=hidden]), main select, main textarea")].filter(el => !(el.labels && el.labels.length) && !el.getAttribute("aria-label") && !el.closest("label") && el.type !== "file").length;
      const unnamedBtns = [...document.querySelectorAll("main button, main a")].filter(b => !(b.textContent.trim() || b.getAttribute("aria-label"))).length;
      return { h1s, unlabeled, unnamedBtns };
    });
    check(`a11y ${r}: one h1, labelled fields, named controls`, a.h1s === 1 && a.unlabeled === 0 && a.unnamedBtns === 0, JSON.stringify(a));
  }
  // keyboard: skip link and focus visible on tab
  await page.goto(BASE); await page.waitForTimeout(300); await page.keyboard.press("Tab");
  check("a11y: first Tab reaches the skip link", (await page.evaluate(() => document.activeElement.className)) === "skip");
  check("no console errors during platform flows", errors.length === 0, errors.join(" | ").slice(0, 400));
  await ctx.close();

  // 2b. Slow network: a hash change during startup must not render against an empty registry
  {
    const { ctx, page, errors } = await newPage(browser);
    await page.route(/courses\/registry\.json/, async r => { await new Promise(res => setTimeout(res, 1500)); await r.continue(); });
    await page.goto(BASE + "#/c/d465/lab/d465.lab.rb.01");
    await page.waitForTimeout(100);
    await page.evaluate(() => { location.hash = "#/c/d465/tree"; });
    await page.waitForTimeout(2500);
    check("slow start: hash change during startup renders the latest route without errors", (await h1(page)) === "Skill tree" && errors.length === 0, errors.join(" | ").slice(0, 300));
    await ctx.close();
  }

  // 3. Mobile viewport
  {
    const { isMobile, ...phone } = devices["iPhone 13"];
    const ctx2 = await browser.newContext(BROWSER === "firefox" ? phone : { ...phone, isMobile });
    const p = await ctx2.newPage();
    await p.goto(BASE); await p.waitForTimeout(500);
    // On failure, name the elements that stick out past the viewport (helps debug other engines in CI).
    const wide = () => p.evaluate(() => {
      const w = window.innerWidth;
      const out = [...document.querySelectorAll("body *")].filter(e => { const r = e.getBoundingClientRect(); return r.right > w + 1 && r.width > 0 && !e.closest(".nav, .tablewrap, pre"); })
        .filter(e => ![...e.children].some(c => c.getBoundingClientRect().right > w + 1))
        .slice(0, 6).map(e => `${e.tagName.toLowerCase()}${e.className ? "." + String(e.className).split(" ").join(".") : ""} right=${Math.round(e.getBoundingClientRect().right)} "${(e.textContent || "").trim().slice(0, 40)}"`);
      return { overflow: document.documentElement.scrollWidth > w + 1, scrollWidth: document.documentElement.scrollWidth, w, out };
    });
    const ov = await wide();
    check("mobile: no horizontal overflow on dashboard", !ov.overflow, ov.overflow ? JSON.stringify(ov) : "");
    await p.goto(BASE + "#/c/d465/session/quick"); await p.waitForTimeout(400);
    const ov2 = await wide();
    check("mobile: session usable (no overflow)", !ov2.overflow, ov2.overflow ? JSON.stringify(ov2) : "");
    // Plain 390px window without mobile emulation: Chromium's emulation once hid an overflow that
    // Firefox and WebKit showed (long concept chips, fixed in 2.2.0).
    const narrow = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const np = await narrow.newPage(); await np.goto(BASE); await np.waitForTimeout(500);
    const nov = await np.evaluate(() => ({ sw: document.documentElement.scrollWidth, w: innerWidth }));
    check("narrow 390px window: no horizontal overflow on dashboard", nov.sw <= nov.w + 1, JSON.stringify(nov));
    await narrow.close();
    if (SHOTS) { await p.screenshot({ path: `${SHOTS}/mobile-quick.png` }); }
    await ctx2.close();
  }

  await browser.close();
  const failed = results.filter(r => !r.ok);
  console.log(`\nE2E (${BROWSER}): ${results.length - failed.length} passed, ${failed.length} failed`);
  process.exit(failed.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
