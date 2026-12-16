// Boss battles: held-out comprehensive practice assessments. No feedback until submission.
import { h, announce, uid, pct, fmtDate } from "./dom.js";
import { renderItem, correctAnswerText } from "./item.js";
import { normalizeItem } from "../core/content.js";
import { buildBossForm } from "../engine/selector.js";
import { scoreAssessment } from "../engine/scoring.js";
import { RULES_VERSION } from "../engine/config.js";

export async function bossView(app, id) {
  const entry = app.course(id);
  if (!entry || entry.kind !== "engine") { location.hash = "#/library"; return h("p", {}, "Redirecting…"); }
  const mod = await app.module(id);
  const data = app.data(id);
  if (data.activeBoss) return runBoss(app, id, mod);
  return intro(app, id, mod);
}

function intro(app, id, mod) {
  const d = app.derive(id, mod); const cfg = app.config;
  const past = d.data.sessions.filter(s => s.kind === "boss" && s.completedAt).sort((a, b) => b.completedAt - a.completedAt);
  const seen = new Set(d.data.attempts.filter(a => a.mode === "boss").map(a => a.itemId));
  for (const s of d.data.sessions) if (s.kind === "boss" && Array.isArray(s.shown)) for (const i of s.shown) seen.add(i);
  const fresh = mod.assessment.filter(i => !seen.has(i.id)).length;
  const evals = new Map((d.ready.bossEvaluations || []).map(e => [e.id, e]));
  const start = () => {
    const data = app.data(id);
    const sid = uid();
    const bank = mod.assessment.map(r => normalizeItem(r, mod.course, null));
    const form = buildBossForm(bank, data.attempts, Math.min(cfg.boss.items, bank.length), sid, data.sessions);
    data.activeBoss = { id: sid, items: form.items.map(i => i.id), responses: {}, flags: {}, index: 0, startedAt: app.now(), reused: form.reused, shown: [] };
    data.sessions.push({ id: sid, courseId: id, kind: "boss", startedAt: app.now(), day: app.today(), planned: form.items.length, answered: 0, correct: 0, rulesVersion: RULES_VERSION, contentVersion: mod.course.contentVersion || null });
    app.save(id, data);
    app.refresh();
  };
  return h("div", { class: "stack" },
    h("h1", {}, "Boss battle"),
    h("section", { class: "card hero stack" },
      h("div", { class: "eyebrow" }, "Comprehensive practice assessment"),
      h("p", {}, `${Math.min(cfg.boss.items, mod.assessment.length)} items drawn from a held-out bank that never appears in practice, spread across every concept. No hints and no feedback until you submit. Untimed; elapsed time is shown only for your own pacing.`),
      h("p", { class: "small muted" }, `Target: ${pct(cfg.readiness.targetScore)}. Readiness needs ${cfg.readiness.requiredPasses} independent passes on separate days: a pass counts only if at most ${pct(cfg.readiness.maxReusedShare)} of its items were seen in earlier battles and at most ${pct(cfg.readiness.maxOverlapShare)} of its problem families overlap a counted pass. This is original practice material, not the official objective assessment, and scores here do not predict your official result.`),
      fresh < Math.min(cfg.boss.items, mod.assessment.length) ? h("div", { class: "banner", role: "note" }, `Only ${fresh} of ${mod.assessment.length} held-out items are still unseen. A new form will reuse some items you've already met, which makes the score less trustworthy as independent evidence.`) : null,
      h("div", { class: "actions" }, h("button", { class: "btn primary", type: "button", onclick: start }, "Begin boss battle"), h("a", { class: "btn ghost", href: `#/c/${id}` }, "Not yet"))),
    h("section", { class: "card" }, h("h2", {}, "Readiness checks"), h("ul", { class: "checklist" }, ...d.ready.checks.map(c => h("li", {}, h("span", { class: c.ok ? "ok" : "no", role: "img", "aria-label": c.ok ? "met" : "not met" }), h("span", {}, h("strong", {}, c.label), ` · ${c.detail}`)))),
      h("ul", { class: "small muted", style: { marginTop: "10px" } }, ...d.ready.limitations.map(l => h("li", {}, l)))),
    h("section", { class: "card" }, h("h2", {}, "Previous battles"), past.length ? h("div", { class: "tablewrap" }, h("table", {},
      h("thead", {}, h("tr", {}, ...["Date", "Score", "Result", "Reused items", "Counts toward readiness"].map(t => h("th", { scope: "col" }, t)))),
      h("tbody", {}, ...past.map(s => { const ev = evals.get(s.id); return h("tr", {}, h("td", {}, fmtDate(s.completedAt)), h("td", {}, `${pct(s.score)} (${s.correct}/${s.planned})`), h("td", {}, s.score >= cfg.readiness.targetScore ? "At target" : "Below target"), h("td", {}, String(ev ? ev.reused : (s.reused ?? 0))), h("td", {}, countsText(ev))); })))) : h("p", { class: "muted" }, "None yet.")));
}

export function countsText(ev) {
  if (!ev) return "No";
  if (ev.counts) return "Yes";
  return `No: ${ev.reasons.join("; ")}`;
}

function runBoss(app, id, mod) {
  const data = app.data(id); const ab = data.activeBoss;
  const items = ab.items.map(i => app.findItem(mod, i)).filter(Boolean);
  const wrap = h("div", { class: "q-wrap stack" });
  const area = h("div", { class: "card" });
  const navRow = h("div", { class: "row", role: "navigation", "aria-label": "Boss battle items" });
  const timer = h("span", { class: "small muted", "aria-live": "off" });
  let view = null;
  const tick = setInterval(() => { if (!document.body.contains(wrap)) return clearInterval(tick); const s = Math.floor((app.now() - ab.startedAt) / 1000); timer.textContent = `Elapsed ${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; }, 1000);
  ab.shown = Array.isArray(ab.shown) ? ab.shown : [];
  // Every item shown is recorded on the session as seen, submitted or not, so an abandoned battle's
  // items count as exposure for later forms and readiness (SB25-09).
  const save = () => { const d = app.data(id); d.activeBoss = ab; const s = d.sessions.find(x => x.id === ab.id); if (s) s.shown = ab.shown.slice(); app.save(id, d); };
  const capture = () => { if (!view) return; const r = view.response(); if (r === undefined) delete ab.responses[items[ab.index].id]; else ab.responses[items[ab.index].id] = r; save(); };

  function renderNav() {
    navRow.replaceChildren(...items.map((it, i) => h("button", { class: "btn small" + (i === ab.index ? " primary" : ""), type: "button", "aria-label": `Item ${i + 1}${ab.responses[it.id] !== undefined ? ", answered" : ", not answered"}${ab.flags[it.id] ? ", flagged" : ""}`, "aria-current": i === ab.index ? "step" : null, onclick: () => { capture(); ab.index = i; show(); } }, `${i + 1}${ab.flags[it.id] ? "⚑" : ""}${ab.responses[it.id] !== undefined ? "" : "·"}`)));
  }
  function show() {
    const it = items[ab.index];
    if (!ab.shown.includes(it.id)) ab.shown.push(it.id);
    view = renderItem(it, { seed: ab.id, number: ab.index + 1, total: items.length, mode: "boss", onChange: capture });
    view.setResponse(ab.responses[it.id]);
    const flag = h("label", { class: "row small" }, h("input", { type: "checkbox", checked: !!ab.flags[it.id], onchange: e => { ab.flags[it.id] = e.target.checked; save(); renderNav(); } }), "Flag for review");
    area.replaceChildren(view.el, flag, h("div", { class: "actions" },
      h("button", { class: "btn", type: "button", disabled: ab.index === 0, onclick: () => { capture(); ab.index--; show(); } }, "Previous"),
      ab.index < items.length - 1 ? h("button", { class: "btn primary", type: "button", onclick: () => { capture(); ab.index++; show(); } }, "Next") : h("button", { class: "btn primary", type: "button", onclick: submit }, "Submit battle"),
      ab.index < items.length - 1 ? h("button", { class: "btn ghost", type: "button", onclick: submit }, "Submit now") : null,
      h("button", { class: "btn ghost", type: "button", onclick: abandon }, "Abandon battle")));
    renderNav(); save(); view.focus();
  }
  // Leave without a score. The items already shown stay recorded as seen, so a later battle draws
  // fresh items first and readiness discounts any repeats.
  function abandon() {
    capture();
    if (!confirm(`Abandon this battle? It won't be scored. The ${ab.shown.length} item(s) you've seen will count as seen, so later battles use fresh items first.`)) return;
    clearInterval(tick);
    const d = app.data(id); const s = d.sessions.find(x => x.id === ab.id);
    if (s) Object.assign(s, { abandonedAt: app.now(), shown: ab.shown.slice() });
    d.activeBoss = null; app.save(id, d);
    app.refresh();
  }
  function submit() {
    capture();
    const unanswered = items.filter(it => ab.responses[it.id] === undefined).length;
    if (unanswered && !confirm(`${unanswered} item(s) unanswered. They will be scored as incorrect. Submit anyway?`)) return;
    clearInterval(tick);
    const res = scoreAssessment(items, ab.responses);
    const d = app.data(id); const now = app.now();
    for (const it of items) {
      const r = ab.responses[it.id];
      d.attempts.push({ id: uid(), courseId: id, itemId: it.id, itemVersion: it.version || 1, variantKey: it.variantKey, family: it.family, concept: it.concept, role: "assessment", mode: "boss", sessionId: ab.id, ts: now, day: app.today(), correct: res.results.find(x => x.itemId === it.id).correct, assisted: false, confidence: null, response: r ?? null, difficulty: it.difficulty });
    }
    const s = d.sessions.find(x => x.id === ab.id);
    if (s) Object.assign(s, { completedAt: now, answered: items.length - unanswered, correct: res.correct, score: res.score, byConcept: res.byConcept, reused: ab.reused, durationMs: now - ab.startedAt });
    const responses = ab.responses;
    d.activeBoss = null; app.save(id, d);
    results(res, responses);
  }
  function results(res, responses) {
    const cfg = app.config; const atTarget = res.score >= cfg.readiness.targetScore;
    const ev = (app.derive(id, mod).ready.bossEvaluations || []).find(e => e.id === ab.id);
    const weakConcepts = Object.entries(res.byConcept).filter(([, b]) => b.correct < b.total);
    wrap.replaceChildren(
      h("h1", {}, atTarget ? "Boss defeated" : "Battle complete"),
      h("section", { class: "card hero" }, h("div", { class: "eyebrow" }, "Held-out score"), h("h2", {}, `${pct(res.score)} · ${res.correct} of ${res.total}`),
        h("p", {}, atTarget ? `At or above your ${pct(cfg.readiness.targetScore)} target. ${ev && ev.counts ? "This battle counts as one independent pass toward readiness." : `This battle does not count toward readiness: ${ev ? ev.reasons.join("; ") : "not evaluated"}.`}` : `Below your ${pct(cfg.readiness.targetScore)} target. The concepts you missed are now prioritized; held-out results don't change practice mastery.`),
        h("div", { class: "actions" }, h("a", { class: "btn primary", href: `#/c/${id}/session/quest` }, "Targeted quest"), h("a", { class: "btn", href: `#/c/${id}/boss` }, "Boss overview"))),
      h("section", { class: "card" }, h("h2", {}, "By concept"), h("div", { class: "tablewrap" }, h("table", {}, h("thead", {}, h("tr", {}, h("th", {}, "Concept"), h("th", {}, "Correct"))),
        h("tbody", {}, ...Object.entries(res.byConcept).map(([cid, b]) => h("tr", {}, h("td", {}, h("a", { href: `#/c/${id}/concept/${cid}` }, (mod.course.concepts.find(c => c.id === cid) || {}).title || cid)), h("td", {}, `${b.correct}/${b.total}${b.correct < b.total ? " · review" : ""}`))))))),
      h("section", { class: "card stack" }, h("h2", {}, "Item review"), h("p", { class: "small muted" }, `${weakConcepts.length} concept(s) had misses. Corrective feedback is shown below.`),
        ...items.map((it, i) => { const r = res.results[i]; return h("details", { class: "card raised" }, h("summary", {}, `${r.correct ? "✔" : "✖"} Item ${i + 1}: ${it.stem.slice(0, 90)}${it.stem.length > 90 ? "…" : ""}`),
          it.code ? h("pre", { class: "code", tabindex: "0" }, h("code", {}, it.code)) : null,
          h("p", {}, h("strong", {}, "Correct answer: "), correctAnswerText(it)),
          h("p", {}, h("strong", {}, "Your answer: "), responses[it.id] === undefined ? "(blank)" : Array.isArray(responses[it.id]) ? responses[it.id].map(x => (it.options.find(o => o.id === x) || {}).text).join("; ") : it.options ? (it.options.find(o => o.id === responses[it.id]) || {}).text : String(responses[it.id])),
          h("p", {}, it.explanation),
          it.options ? h("ul", { class: "small" }, ...it.options.map(o => h("li", {}, `${o.correct ? "✔" : "✖"} ${o.text}: ${o.why}`))) : null); })));
    announce(`Boss battle scored ${pct(res.score)}.`);
  }

  wrap.append(h("div", { class: "spread" }, h("h1", {}, "Boss battle"), timer), h("p", { class: "small muted" }, "Answers save as you go; you can leave and resume. No feedback until you submit."), navRow, area);
  show();
  return wrap;
}
