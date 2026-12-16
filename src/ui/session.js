// Practice sessions: daily quest, quick mission, concept focus, test-out, resume.
import { h, announce, toast, uid, pct, statusChip } from "./dom.js";
import { renderItem, correctAnswerText } from "./item.js";
import { practicePool } from "../core/content.js";
import { buildSession, pickItem, rankConcepts, targetDifficulty } from "../engine/selector.js";
import { studyPlan } from "../engine/plan.js";
import { allConceptStates, STATUS, STATUS_LABEL } from "../engine/model.js";
import { checkAnswer } from "../engine/scoring.js";
import { deriveXp } from "../engine/xp.js";
import { rng } from "../engine/rng.js";

const KIND_LABEL = { quest: "Daily quest", quick: "Quick mission", focus: "Focused practice", testout: "Test-out check", diagnostic: "Diagnostic", lecture: "Lecture check" };
// Checks measure what you already know: no hints, so every answer is independent evidence.
const NO_HINTS = new Set(["testout", "diagnostic", "lecture"]); // a lecture check is closed-book recall

export async function runSession(app, id, kind, conceptId) {
  const entry = app.course(id);
  if (!entry || entry.kind !== "engine") { location.hash = "#/library"; return h("p", {}, "Redirecting…"); }
  const mod = await app.module(id);
  const course = mod.course;
  let data = app.data(id);

  if (kind === "resume") {
    if (!data.activeSession || data.activeSession.index >= data.activeSession.items.length) return h("div", { class: "card" }, h("h1", {}, "Nothing to resume"), h("p", {}, h("a", { href: `#/c/${id}` }, "Back to the dashboard")));
  } else {
    if (!KIND_LABEL[kind]) return h("div", { class: "card" }, h("h1", {}, "Unknown session type"));
    if (kind === "focus" && !course.concepts.some(c => c.id === conceptId)) return h("div", { class: "card" }, h("h1", {}, "Unknown concept"));
    let lecture = null;
    if (kind === "lecture") {
      const cat = await app.lectures(id).catch(() => null);
      lecture = cat?.byId.get(conceptId) || null;
      if (!lecture) return h("div", { class: "card" }, h("h1", {}, "Unknown lecture"), h("p", {}, h("a", { href: `#/c/${id}/lectures` }, "Back to the lectures")));
    }
    const plan = planSession(app, mod, data, kind, kind === "lecture" ? null : conceptId, lecture);
    if (!plan.items.length) return h("div", { class: "card stack" }, h("h1", {}, KIND_LABEL[kind]), h("p", {}, plan.empty || "No items are available for this session."), h("a", { class: "btn", href: `#/c/${id}` }, "Back"));
    data.activeSession = plan;
    data.sessions.push({ id: plan.id, courseId: id, kind: plan.kind, startedAt: app.now(), day: app.today(), planned: plan.items.length, answered: 0, correct: 0, concept: kind === "lecture" ? null : conceptId || null, ...(lecture ? { lecture: lecture.id } : {}) });
    app.save(id, data);
    history.replaceState(null, "", `#/c/${id}/session/resume`);
  }
  return runner(app, id, mod);
}

function planSession(app, mod, data, kind, conceptId, lecture = null) {
  const cfg = app.config; const course = mod.course; const today = app.today();
  const sid = uid();
  const pool = practicePool(mod, sid);
  const states = allConceptStates(course.concepts, data.attempts, cfg, today);
  const baseline = data.baseline?.levels || {};
  let picked = [];
  let empty = null;
  if (kind === "testout") {
    const strongComps = course.competencies.filter(k => ["strong", "competent"].includes(baseline[k.id])).map(k => k.id);
    if (!strongComps.length) empty = "Mark at least one competency as Strong or Competent on the baseline page to test out of it.";
    const rand = rng(sid);
    const ctx = { usedFamilies: new Set(), seenVariants: new Set(data.attempts.map(a => a.variantKey)), recentCorrect: new Set() };
    for (const c of course.concepts.filter(c => strongComps.includes(c.competency))) {
      for (let i = 0; i < 2; i++) { const it = pickItem(pool.filter(p => !p.generator), c.id, ctx, rand); if (it) { picked.push({ item: it, slot: "testout" }); ctx.usedFamilies.add(it.family); } }
    }
    picked = picked.slice(0, 24);
  } else if (kind === "diagnostic") {
    // One fresh authored item per concept that has no evidence yet, weakest baseline areas first.
    // Concepts in competencies marked Strong are left to the test-out check.
    const rand = rng(sid);
    const ctx = { usedFamilies: new Set(), seenVariants: new Set(data.attempts.map(a => a.variantKey)), recentCorrect: new Set() };
    const order = { weak: 0, unknown: 1, approaching: 2, competent: 3, strong: 4 };
    const targets = course.concepts.filter(c => states[c.id].status === STATUS.UNTESTED && baseline[c.competency] !== "strong")
      .sort((a, b) => (order[baseline[a.competency] || "unknown"] - order[baseline[b.competency] || "unknown"]) || a.order - b.order);
    for (const c of targets) { const it = pickItem(pool.filter(p => !p.generator), c.id, ctx, rand, { targetDifficulty: 2 }); if (it) { picked.push({ item: it, slot: "diagnostic" }); ctx.usedFamilies.add(it.family); } }
    if (!targets.length) empty = "Every concept outside your Strong areas already has evidence, so there is nothing left to diagnose. Use the daily quest.";
  } else if (kind === "lecture") {
    // SB25-11: retrieval right after listening. 3–5 practice items on the lecture's concepts, closed
    // book. Concepts practice already shows as mastered are skipped (unless that is all of them), the
    // weakest concept by baseline and evidence comes first, and difficulty follows the evidence.
    const rand = rng(sid);
    const ctx = { usedFamilies: new Set(), seenVariants: new Set(data.attempts.map(a => a.variantKey)), recentCorrect: new Set() };
    const ranked = rankConcepts(course.concepts, states, baseline, cfg).map(r => r.concept.id).filter(cid => lecture.concepts.includes(cid));
    const open = ranked.filter(cid => states[cid].status !== STATUS.MASTERED);
    const targets = open.length ? open : ranked;
    const want = Math.min(5, Math.max(3, targets.length * 2));
    let progressMade = true;
    while (picked.length < want && progressMade) {
      progressMade = false;
      for (const cid of targets) {
        if (picked.length >= want) break;
        const it = pickItem(pool, cid, ctx, rand, { targetDifficulty: targetDifficulty(states[cid]) });
        if (it) { picked.push({ item: it, slot: "lecture" }); ctx.usedFamilies.add(it.family); ctx.seenVariants.add(it.variantKey); progressMade = true; }
      }
    }
    if (!targets.length) empty = "This lecture has no concepts with practice questions.";
    else if (!picked.length) empty = "No practice questions are left for this lecture's concepts right now.";
  } else {
    const plan = data.plan || {};
    let count = kind === "quest" ? Math.max(5, Math.round(cfg.quest.minutes * cfg.quest.itemsPerMinute)) : 5;
    // Accelerated mode raises the daily quest to the plan's item floor (capped). It never changes the gate.
    if (kind === "quest" && plan.accelerated) {
      const sp = studyPlan({ concepts: course.concepts, states, config: cfg, today, examDate: plan.examDate || null });
      if (sp.itemsPerDay) count = Math.min(40, Math.max(count, sp.itemsPerDay));
    }
    picked = buildSession({ concepts: course.concepts, states, baseline, pool, attempts: data.attempts, config: cfg, seed: sid, count, today, focusConcept: kind === "focus" ? conceptId : null });
  }
  return { id: sid, kind, concept: conceptId || null, ...(lecture ? { lecture: lecture.id } : {}), items: picked.map(p => p.item.variantKey), slots: picked.map(p => p.slot), index: 0, startedAt: app.now(), empty };
}

function runner(app, id, mod) {
  const course = mod.course;
  const wrap = h("div", { class: "q-wrap stack" });
  let data = app.data(id);
  const plan = data.activeSession;
  const sessionId = plan.id;
  const xpBefore = xpFor(app, data, sessionId);
  let stage = "answer"; // answer | feedback
  let current = null, currentItem = null, hintUsed = false, confidence = null, startXp = xpBefore;

  const header = h("div", { class: "q-head" });
  const area = h("div", { class: "card" });
  const footer = h("p", { class: "small muted" }, `Keys: 1–9 choose · Enter submit / next${NO_HINTS.has(plan.kind) ? "" : " · H hint"}`);
  wrap.append(h("h1", {}, KIND_LABEL[plan.kind] || "Session"), header, area, footer);

  const onKey = e => {
    if (!document.body.contains(wrap)) { document.removeEventListener("keydown", onKey); return; }
    const t = e.target; const typing = t && (t.tagName === "TEXTAREA" || (t.tagName === "INPUT" && t.type === "text"));
    if (e.key === "Enter" && !(t && t.tagName === "TEXTAREA") && !(t && (t.tagName === "A" || t.tagName === "BUTTON"))) { e.preventDefault(); stage === "answer" ? submit() : next(); }
    else if (!typing && stage === "answer" && /^[1-9]$/.test(e.key) && current) { current.selectIndex(Number(e.key) - 1); }
    else if (!typing && stage === "answer" && (e.key === "h" || e.key === "H")) { showHint(); }
  };
  document.addEventListener("keydown", onKey);

  function progressBar() {
    const n = plan.items.length, i = Math.min(plan.index, n);
    header.replaceChildren(
      h("div", { class: "q-progress" }, h("div", { class: "meter gold", role: "progressbar", "aria-label": "Session progress", "aria-valuemin": "0", "aria-valuemax": String(n), "aria-valuenow": String(i) }, h("span", { style: { width: `${(i / n) * 100}%` } }))),
      h("span", { class: "small muted" }, `${i}/${n}`),
      h("a", { class: "btn ghost small", href: `#/c/${id}` }, "Pause"));
  }

  const hintBox = h("div");
  function showHint() {
    if (!currentItem || hintUsed || stage !== "answer" || NO_HINTS.has(plan.kind)) return;
    hintUsed = true;
    const concept = course.concepts.find(c => c.id === currentItem.concept);
    hintBox.replaceChildren(h("div", { class: "banner info", role: "note" }, h("strong", {}, "Hint (this attempt will count as assisted): "), currentItem.hint || (concept ? concept.keyPoints[0] : "Re-read the stem carefully.")));
    announce("Hint shown. This attempt will be marked assisted.");
  }

  function show() {
    progressBar();
    if (plan.index >= plan.items.length) return finish();
    currentItem = app.findItem(mod, plan.items[plan.index]);
    if (!currentItem) { plan.index++; persist(); return show(); }
    hintUsed = false; confidence = null; stage = "answer";
    const submitBtn = h("button", { class: "btn primary", type: "button", disabled: true, onclick: () => submit(false) }, "Check answer");
    current = renderItem(currentItem, { seed: sessionId, number: plan.index + 1, total: plan.items.length, onChange: () => { submitBtn.disabled = current.response() === undefined; } });
    const conf = h("fieldset", { class: "conf" }, h("legend", {}, "Confidence (optional):"),
      ...[[1, "Guess"], [2, "Unsure"], [3, "Sure"]].map(([v, t]) => h("label", {}, h("input", { type: "radio", name: "conf", value: String(v), onchange: () => { confidence = v; } }), h("span", {}, t))));
    hintBox.replaceChildren();
    area.replaceChildren(current.el, conf, hintBox, h("div", { class: "actions" }, submitBtn, NO_HINTS.has(plan.kind) ? null : h("button", { class: "btn ghost", type: "button", onclick: showHint }, "Hint"), h("button", { class: "btn ghost", type: "button", onclick: () => { if (confirm("Skip this item? It will be recorded as not answered correctly.")) submit(true); } }, "Skip")));
    current.focus();
  }

  function persist() { const d = app.data(id); d.activeSession = plan; app.save(id, d); }

  function submit(skipped = false) {
    if (stage !== "answer" || !currentItem) return;
    const response = skipped ? undefined : current.response();
    if (response === undefined && !skipped) { announce("Choose or enter an answer first."); return; }
    stage = "feedback";
    const correct = !skipped && checkAnswer(currentItem, response);
    const now = app.now();
    const attempt = {
      id: uid(), courseId: id, itemId: currentItem.id, itemVersion: currentItem.version || 1, variantKey: currentItem.variantKey,
      family: currentItem.family, concept: currentItem.concept, role: currentItem.role || "practice", mode: plan.kind, sessionId,
      ts: now, day: app.today(), correct, assisted: hintUsed, confidence, response: response ?? null, difficulty: currentItem.difficulty, skipped: skipped || undefined
    };
    data = app.data(id);
    const before = allConceptStates(course.concepts, data.attempts, app.config, app.today())[currentItem.concept];
    data.attempts.push(attempt);
    plan.index++;
    data.activeSession = plan;
    const srec = data.sessions.find(s => s.id === sessionId);
    if (srec) { srec.answered = (srec.answered || 0) + 1; srec.correct = (srec.correct || 0) + (correct ? 1 : 0); srec.planned = plan.items.length; }
    app.save(id, data);
    const after = allConceptStates(course.concepts, data.attempts, app.config, app.today())[currentItem.concept];
    const xpNow = xpFor(app, data, sessionId);
    const gained = xpNow - startXp; startXp = xpNow;

    current.lock();
    if (currentItem.options) current.reveal(response);
    const concept = course.concepts.find(c => c.id === currentItem.concept);
    const confidentWrong = !correct && confidence === 3;
    const fb = h("div", { class: `feedback ${correct ? "ok" : "bad"}`, role: "status" },
      h("h3", {}, correct ? (hintUsed ? "Correct, with a hint" : "Correct") : skipped ? "Skipped" : "Not quite"),
      !correct ? h("p", {}, h("strong", {}, "Answer: "), correctAnswerText(currentItem)) : null,
      h("p", {}, currentItem.explanation),
      confidentWrong ? h("p", { class: "small" }, "You were sure, so this is worth a closer look: confident errors are flagged and come back sooner. They are also among the easiest to fix once corrected.") : null,
      h("p", { class: "small muted" }, gained > 0 ? h("span", { class: "xp-pop" }, `+${gained} XP · `) : null,
        `${concept.title}: `, statusChip(after.status, STATUS_LABEL[after.status]), before.status !== after.status ? ` (was ${STATUS_LABEL[before.status]})` : "",
        currentItem.sourceRef ? h("span", {}, " · Source: ", h("a", { href: currentItem.sourceRef.url, target: "_blank", rel: "noopener noreferrer" }, currentItem.sourceRef.title)) : null));
    const explain = !correct ? h("div", { class: "field", style: { marginTop: "12px" } }, h("label", { for: "selfx" }, "Self-explanation (optional): in one sentence, why is the correct answer right?"), h("textarea", { id: "selfx", maxlength: "1000", onchange: e => saveNote(attempt.id, e.target.value) })) : null;
    const nextBtn = h("button", { class: "btn primary", type: "button", onclick: next }, plan.index >= plan.items.length ? "Finish" : "Next");
    const variantBtn = !correct ? h("button", { class: "btn", type: "button", onclick: () => { addVariant(); variantBtn.disabled = true; variantBtn.textContent = "Variant added to this session"; nextBtn.textContent = "Next"; } }, "Try an independent variant") : null;
    area.append(fb, explain || "", h("div", { class: "actions" }, nextBtn, variantBtn, h("a", { class: "btn ghost", href: `#/c/${id}/concept/${currentItem.concept}` }, "Review the study card")));
    announce(correct ? "Correct." : "Incorrect. Explanation shown.");
    progressBar();
    nextBtn.focus();
  }

  function saveNote(attemptId, text) {
    const d = app.data(id); d.notes = (d.notes || []).filter(n => n.attemptId !== attemptId);
    if (text.trim()) d.notes.push({ attemptId, text: text.slice(0, 1000), ts: app.now() });
    app.save(id, d);
  }

  function addVariant() {
    const d = app.data(id);
    const pool = practicePool(mod, `${sessionId}-v${plan.items.length}`);
    const used = new Set(plan.items.map(k => (app.findItem(mod, k) || {}).family));
    const ctx = { usedFamilies: used, seenVariants: new Set(d.attempts.map(a => a.variantKey)), recentCorrect: new Set() };
    const it = pickItem(pool, currentItem.concept, ctx, rng(`${sessionId}|${plan.items.length}`));
    if (!it) { toast("No independent variant left for this concept in this session."); return; }
    plan.items.push(it.variantKey); plan.slots.push("variant");
    persist(); progressBar();
  }

  function next() {
    if (stage !== "feedback") return;
    show();
  }

  function finish() {
    document.removeEventListener("keydown", onKey);
    data = app.data(id);
    const srec = data.sessions.find(s => s.id === sessionId);
    if (srec && !srec.completedAt) { srec.completedAt = app.now(); }
    data.activeSession = null;
    app.save(id, data);
    const xpAll = xpFor(app, data, sessionId);
    const atts = data.attempts.filter(a => a.sessionId === sessionId);
    const firsts = new Map(); for (const a of atts) if (!firsts.has(a.variantKey)) firsts.set(a.variantKey, a);
    const list = [...firsts.values()];
    const conceptsTouched = [...new Set(list.map(a => a.concept))];
    const states = allConceptStates(course.concepts, data.attempts, app.config, app.today());
    const ledger = deriveXp(data.attempts, data.sessions, app.config).filter(e => e.sessionId === sessionId);
    header.replaceChildren();
    footer.remove();
    area.replaceChildren(
      h("h2", {}, "Session complete"),
      h("div", { class: "grid cols-3" },
        h("div", { class: "card raised stat" }, h("div", { class: "k" }, "First-attempt accuracy"), h("div", { class: "v" }, pct(list.length ? list.filter(a => a.correct).length / list.length : 0)), h("div", { class: "s" }, `${list.filter(a => a.correct).length} of ${list.length}`)),
        h("div", { class: "card raised stat" }, h("div", { class: "k" }, "XP earned"), h("div", { class: "v xp-pop" }, `+${xpAll - xpBefore}`), h("div", { class: "s" }, `${ledger.length} award(s)`)),
        h("div", { class: "card raised stat" }, h("div", { class: "k" }, "Assisted"), h("div", { class: "v" }, String(list.filter(a => a.assisted).length)), h("div", { class: "s" }, "hinted answers don't count as evidence"))),
      ledger.length ? h("details", {}, h("summary", {}, "XP breakdown"), h("ul", {}, ...ledger.map(e => h("li", {}, `+${e.amount} ${e.reason}`)))) : null,
      h("h3", { style: { marginTop: "16px" } }, "Concepts touched"),
      h("ul", { class: "list" }, ...conceptsTouched.map(cid => { const c = course.concepts.find(x => x.id === cid); const s = states[cid]; return h("li", { class: "spread" }, h("a", { href: `#/c/${id}/concept/${cid}` }, c.title), h("span", { class: "row" }, statusChip(s.status, STATUS_LABEL[s.status]), h("span", { class: "small muted" }, s.dueDay ? `next review ${s.dueDay}` : ""))); })),
      h("div", { class: "actions" }, h("a", { class: "btn primary", href: `#/c/${id}` }, "Back to dashboard"), h("a", { class: "btn", href: `#/c/${id}/session/quick` }, "Another quick mission")));
    announce("Session complete.");
    app.refresh && setTimeout(() => {}, 0);
  }

  show();
  return wrap;
}

function xpFor(app, data, sessionId) {
  return deriveXp(data.attempts, data.sessions, app.config).filter(e => e.sessionId === sessionId).reduce((s, e) => s + e.amount, 0);
}
