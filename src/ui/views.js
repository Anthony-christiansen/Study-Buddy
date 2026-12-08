// Page views. Each returns a DOM node. All text goes through h()/textContent.
import { h, pct, meter, statusChip, fmtDate, download, toast, announce } from "./dom.js";
import { STATUS, STATUS_LABEL } from "../engine/model.js";
import { correctAnswerText } from "./item.js";
import { ACHIEVEMENTS } from "../engine/achievements.js";
import { DEFAULT_CONFIG, ruleFor, configProblems, RULES_VERSION, RULES_HISTORY } from "../engine/config.js";
import { dayNumber } from "../engine/dates.js";
import { levelFor } from "../engine/xp.js";
import { studyPlan, dailySummary, misconceptionJournal } from "../engine/plan.js";
import { allConceptStates } from "../engine/model.js";
import { listenCard, conceptListenLine } from "./lectures.js";

const BASE_LEVELS = [["unknown", "Not assessed"], ["weak", "Weak (well below)"], ["approaching", "Approaching"], ["competent", "Competent"], ["strong", "Strong (exceeds)"]];
const levelLabel = v => (BASE_LEVELS.find(x => x[0] === v) || BASE_LEVELS[0])[1];

async function engineOrRedirect(app, id) {
  const entry = app.course(id);
  if (!entry) return { error: h("div", { class: "card" }, h("h1", {}, "Unknown course"), h("p", {}, h("a", { href: "#/library" }, "Open the course library"))) };
  if (entry.kind === "legacy") return { error: legacyCard(app, entry) };
  if (entry.kind === "planned") return { error: h("div", { class: "card" }, h("h1", {}, `${entry.code} · ${entry.title}`), h("p", {}, "This course is planned. No study content exists yet, so nothing here represents completed work."), h("p", {}, h("a", { href: "#/library" }, "Back to the library"))) };
  const mod = await app.module(id);
  return { entry, mod };
}

function legacyCard(app, entry) {
  return h("div", { class: "stack" },
    h("div", { class: "card hero" }, h("div", { class: "eyebrow" }, `Archived course · ${entry.code}`), h("h1", {}, entry.title),
      h("p", {}, "This is the original study guide, preserved exactly as it was deployed. Its notes, checklists and decision log are still stored in this browser, under the same key as before."),
      h("div", { class: "actions" }, h("a", { class: "btn primary", href: entry.entry }, "Open the D361 guide"), h("a", { class: "btn", href: "#/library" }, "Course library"))),
    h("p", { class: "small muted" }, `Content version ${entry.contentVersion} · source commit ${entry.sourceCommit.slice(0, 7)}`));
}

function provisionalBanner(mod) {
  if (!mod.course.provisional) return null;
  return h("div", { class: "banner", role: "note" }, h("strong", {}, "Unofficial practice content. "), mod.course.provisionalNote, " ", h("a", { href: "#/method" }, "How this is handled"));
}

// Shown once after the engine rules change, when the change affects this learner's evidence.
function rulesNotice(app, d) {
  const seen = app.platform.lastSeenRulesVersion || 1;
  if (seen >= RULES_VERSION) return null;
  const hadBoss = d.data.sessions.some(s => s.kind === "boss" && s.completedAt);
  if (!hadBoss) { app.platform.lastSeenRulesVersion = RULES_VERSION; app.savePlatform(); return null; }
  const latest = RULES_HISTORY.find(r => r.version === RULES_VERSION);
  const note = h("div", { class: "banner", role: "note" }, h("strong", {}, `Readiness rules updated (v${RULES_VERSION}). `), latest.summary, ` You now have ${d.ready.passes} counted pass(es). Your attempts are unchanged. `,
    h("a", { href: "#/method" }, "Details"), " ",
    h("button", { class: "btn small", type: "button", onclick: () => { app.platform.lastSeenRulesVersion = RULES_VERSION; app.savePlatform(); note.remove(); } }, "Got it"));
  return note;
}

// How many more boss battles the unseen held-out items can support under the reuse rule.
function freshBossForms(app, mod, data) {
  const cfg = app.config;
  const seen = new Set(data.attempts.filter(a => a.mode === "boss").map(a => a.itemId));
  const unseen = mod.assessment.filter(i => !seen.has(i.id)).length;
  const size = Math.min(cfg.boss.items, mod.assessment.length);
  return Math.floor(unseen / Math.max(1, Math.ceil(size * (1 - cfg.readiness.maxReusedShare))));
}

function planFor(app, mod, d) {
  const cfg = app.config;
  // Pace: new questions per day ≈ the daily quest's weak + transfer share (due reviews use the rest).
  const quest = Math.max(5, Math.round(cfg.quest.minutes * cfg.quest.itemsPerMinute));
  let dailyItems = Math.max(1, Math.round(quest * (1 - cfg.quest.mix.due)));
  if (d.data.plan?.accelerated) dailyItems = Math.max(dailyItems, Math.round(40 * (1 - cfg.quest.mix.due)));
  return studyPlan({ concepts: mod.course.concepts, states: d.states, config: cfg, today: app.today(), examDate: d.data.plan?.examDate || null, bossPasses: d.ready.passes, freshBossForms: freshBossForms(app, mod, d.data), dailyItems });
}

// SB-07: remind to export when there is real progress and no recent export.
function backupReminder(app, d) {
  if (d.data.attempts.length < 20) return null;
  const last = app.platform.lastExportAt || 0;
  const days = (app.now() - last) / 86400000;
  if (last && days < 7) return null;
  return h("div", { class: "banner", role: "note" }, h("strong", {}, "Back up your progress. "),
    last ? `Your last export was ${Math.floor(days)} days ago.` : "You haven't exported yet.", " Progress lives only in this browser; clearing site data would erase it. ",
    h("a", { href: "#/settings" }, "Export from Settings"));
}

// SB-04: baselines saved under the pre-2.1.0 competency codes no longer match the course.
function baselineMigration(mod, d, id) {
  const levels = d.data.baseline?.levels || {};
  const known = new Set(mod.course.competencies.map(k => k.id));
  const stale = Object.keys(levels).filter(k => !known.has(k) && levels[k] && levels[k] !== "unknown");
  if (!stale.length) return null;
  return h("div", { class: "banner", role: "note" }, h("strong", {}, "Your baseline needs re-mapping. "),
    `It was saved under earlier competency codes (${stale.join(", ")}) that this course version replaced with its 9 modules, so it no longer affects study priority. Nothing was deleted. `,
    h("a", { href: `#/c/${id}/baseline` }, "Re-enter your baseline"));
}

function reasonFor(r, baseline) {
  const s = r.state, b = baseline?.[r.concept.competency];
  if (s.lapsed) return "a mastered concept slipped on review";
  if (s.misconceptions > 0) return "you were confident but wrong here";
  if (s.status === STATUS.WEAK) return `first-attempt accuracy ${pct(s.accuracy)}`;
  if (s.status === STATUS.UNTESTED && (b === "weak" || b === "approaching")) return "pre-assessment flagged this competency";
  if (s.status === STATUS.UNTESTED) return "no evidence yet";
  if (s.isDue) return "review is due";
  return s.missing[0] ? `missing: ${s.missing[0]}` : "keep it fresh";
}

// ------------------------------------------------------------------ dashboard
export async function dashboard(app, id) {
  const r = await engineOrRedirect(app, id);
  if (r.error) return r.error;
  const { entry, mod } = r;
  const d = app.derive(id, mod);
  const { course } = mod;
  const base = `#/c/${id}`;
  const baselineSet = d.stats.baselineSet;
  const dueN = course.concepts.filter(c => d.states[c.id].isDue).length;
  const top = d.ranked.find(x => x.state.status !== STATUS.MASTERED) || d.ranked[0];
  const questToday = d.data.sessions.some(s => s.kind === "quest" && s.completedAt && s.day === app.today());
  const active = d.data.activeSession;
  const xpToday = d.ledger.filter(e => new Date(e.ts).toDateString() === new Date(app.now()).toDateString()).reduce((s, e) => s + e.amount, 0);

  // ---- the one thing to do next ----
  let headline, detail, primary, secondary = [];
  if (active && active.index < active.items.length) {
    headline = "Resume where you left off"; detail = `${active.items.length - active.index} item(s) left in your ${active.kind === "quest" ? "daily quest" : "mission"}.`;
    primary = h("a", { class: "btn primary", href: `${base}/session/resume` }, "Resume session");
  } else if (!baselineSet && d.data.attempts.length === 0) {
    headline = "Start with your baseline";
    detail = "Enter your official pre-assessment results so study time goes to your gaps. No results yet? Run the diagnostic instead.";
    primary = h("a", { class: "btn primary", href: `${base}/baseline` }, "Record pre-assessment baseline");
    secondary.push(h("a", { class: "btn", href: `${base}/session/diagnostic` }, "Diagnostic instead"));
  } else if (d.summary.tested === 0 || (d.data.attempts.length === 0)) {
    headline = "Run the diagnostic";
    detail = "One fresh question per concept outside your Strong areas, no hints. It finds what you already know so your study time skips it.";
    primary = h("a", { class: "btn primary", href: `${base}/session/diagnostic` }, "Start diagnostic");
    secondary.push(h("a", { class: "btn", href: `${base}/session/quest` }, "Skip to the daily quest"));
  } else if (d.ready.ready) {
    headline = "Every readiness check is met";
    detail = "Keep reviews fresh until your objective assessment. Readiness here is a checkpoint, not a prediction of your result.";
    primary = h("a", { class: "btn primary", href: `${base}/session/quest` }, "Maintenance quest");
  } else if (d.summary.mastered === course.concepts.length && !d.ready.checks.find(c => c.id === "boss").ok) {
    headline = "Ready for a boss battle";
    detail = "Every concept meets the mastery gate. Validate with a held-out comprehensive practice assessment.";
    primary = h("a", { class: "btn primary", href: `${base}/boss` }, "Start boss battle");
  } else {
    headline = questToday ? "Daily quest complete. Optional extra mission:" : "Today's quest";
    detail = `${dueN ? `${dueN} review${dueN === 1 ? "" : "s"} due, then ` : ""}focus on ${top.concept.title} (${reasonFor(top, d.data.baseline?.levels)}), then mixed transfer practice.`;
    primary = h("a", { class: "btn primary", href: `${base}/session/quest` }, `${questToday ? "Another" : "Start"} daily quest · ${app.config.quest.minutes} min`);
    secondary.push(h("a", { class: "btn", href: `${base}/session/quick` }, "Quick mission · 5 min"));
    secondary.push(h("a", { class: "btn ghost", href: `${base}/concept/${top.concept.id}` }, `Study: ${top.concept.title}`));
  }

  const today = app.today();
  const statesBefore = allConceptStates(course.concepts, d.data.attempts.filter(a => a.day !== today), app.config, today);
  const daily = dailySummary({ concepts: course.concepts, attempts: d.data.attempts, statesToday: d.states, statesBefore, today });
  const plan = planFor(app, mod, d);
  const cname = cid => (course.concepts.find(c => c.id === cid) || {}).title || cid;
  const statCard = (k, v, s, frac, cls) => h("div", { class: "card stat" }, h("div", { class: "k" }, k), h("div", { class: "v" }, v), frac != null ? meter(frac, cls) : null, h("div", { class: "s" }, s));
  const readyOk = d.ready.checks.filter(c => c.ok).length;
  const lis = await listenCard(app, id);

  return h("div", { class: "stack" },
    h("div", { class: "spread" }, h("div", {}, h("div", { class: "eyebrow" }, `${entry.institution} ${entry.code} · active course`), h("h1", {}, course.title)),
      h("span", { class: "tag" }, `Content ${course.contentVersion}`)),
    provisionalBanner(mod),
    rulesNotice(app, d),
    baselineMigration(mod, d, id),
    backupReminder(app, d),
    h("section", { class: "card hero", "aria-labelledby": "next-h" },
      h("div", { class: "eyebrow" }, "Next up"), h("h2", { id: "next-h" }, headline), h("p", {}, detail),
      h("div", { class: "actions" }, primary, ...secondary)),
    h("section", { class: "grid cols-4", "aria-label": "Progress, kept separate" },
      statCard("Coverage", `${d.summary.tested}/${d.summary.total}`, "concepts with evidence", d.summary.coverage),
      statCard("Mastery", `${d.summary.mastered}/${d.summary.total}`, "concepts meeting the gate", d.summary.masteryShare),
      statCard("Due reviews", String(dueN), dueN ? "scheduled retrieval today" : "nothing due today"),
      statCard("Readiness", `${readyOk}/${d.ready.checks.length}`, "checks met (not a pass prediction)", readyOk / d.ready.checks.length, "gold")),
    h("div", { class: "grid cols-2" },
      h("section", { class: "card", "aria-labelledby": "map-h" },
        h("div", { class: "spread" }, h("h2", { id: "map-h" }, "Mastery map"), h("a", { href: `${base}/tree` }, "Skill tree")),
        ...course.competencies.map(k => h("div", { class: "stack", style: { marginBottom: "14px" } },
          h("div", { class: "spread" }, h("h3", {}, `${k.id} · ${k.title}`), h("span", { class: "small muted" }, `Baseline: ${levelLabel(d.data.baseline?.levels?.[k.id])}`)),
          h("div", { class: "row" }, ...course.concepts.filter(c => c.competency === k.id).map(c => h("a", { href: `${base}/concept/${c.id}`, class: `status st-${d.states[c.id].status}`, title: STATUS_LABEL[d.states[c.id].status] }, c.title)))))),
      h("div", { class: "stack" },
        h("section", { class: "card", "aria-labelledby": "pri-h" }, h("h2", { id: "pri-h" }, "Priority queue"),
          h("ol", { class: "list" }, ...d.ranked.filter(x => x.state.status !== STATUS.MASTERED).slice(0, 5).map(x => h("li", {},
            h("div", { class: "spread" }, h("a", { href: `${base}/concept/${x.concept.id}` }, x.concept.title), statusChip(x.state.status, STATUS_LABEL[x.state.status])),
            h("div", { class: "small muted" }, reasonFor(x, d.data.baseline?.levels)))))),
        lis,
        h("section", { class: "card", "aria-labelledby": "plan-h" }, h("div", { class: "spread" }, h("h2", { id: "plan-h" }, "Plan"), h("a", { href: `${base}/plan` }, d.data.plan?.examDate ? "Edit plan" : "Set an exam date")),
          plan.daysLeft != null && plan.daysLeft >= 0 ? h("p", {}, `${plan.daysLeft} day(s) to your exam · earliest day every readiness check could be met: ${plan.earliestReady}.`) : h("p", {}, `Earliest day every readiness check could be met: ${plan.earliestReady} (at your current daily pace).`),
          plan.warnings.length ? h("p", { class: "small" }, plan.warnings[0]) : null,
          d.data.plan?.accelerated ? h("p", { class: "small muted" }, "Accelerated mode is on: longer daily quests, same mastery rules.") : null),
        h("section", { class: "card", "aria-labelledby": "today-h" }, h("h2", { id: "today-h" }, "Today"),
          daily.answered ? h("p", {}, `${daily.answered} question(s) · ${daily.correct} correct unassisted (${pct(daily.accuracy)}) · ${daily.newVariants} new · ${daily.conceptsTouched} concept(s).`) : h("p", { class: "muted" }, "No questions answered yet today."),
          daily.advanced.length ? h("p", { class: "small" }, `Moved up: ${daily.advanced.map(cname).join(", ")}.`) : null,
          daily.slipped.length ? h("p", { class: "small" }, `Slipped: ${daily.slipped.map(cname).join(", ")}. `, h("a", { href: `${base}/journal` }, "See the misconception journal")) : null,
          h("p", { class: "small muted" }, `${daily.dueTomorrow} concept(s) due for review by tomorrow.`),
          h("p", {}, h("span", { class: "xp-pop" }, `+${xpToday} XP`), " earned today · ", `${d.xp} XP in this course`),
          app.config.streaks.enabled ? h("p", {}, `Study streak: ${d.streak.current} day(s) (best ${d.streak.best}). Grace days apply; missing a day never removes progress.`) : h("p", { class: "small muted" }, "Streaks are off. Turn them on in Settings if you like them."),
          h("p", { class: "small muted" }, `Achievements: ${d.achievements.length} of ${ACHIEVEMENTS.length} · `, h("a", { href: "#/profile" }, "Profile"))))));
}

// ------------------------------------------------------------------ baseline
export async function baseline(app, id) {
  const r = await engineOrRedirect(app, id);
  if (r.error) return r.error;
  const { mod } = r;
  const data = app.data(id);
  const levels = { ...(data.baseline.levels || {}) };
  const form = h("form", { class: "stack", onsubmit: e => {
    e.preventDefault();
    const fresh = app.data(id);
    fresh.baseline = { ...fresh.baseline, levels, overall: form.querySelector("#bOverall").value.slice(0, 200), takenOn: form.querySelector("#bDate").value, notes: form.querySelector("#bNotes").value.slice(0, 4000), updatedAt: app.now() };
    app.save(id, fresh);
    toast("Baseline saved in this browser.");
    location.hash = `#/c/${id}`;
  } });
  form.append(
    h("div", { class: "banner info", role: "note" }, "Your pre-assessment results stay in this browser only. They are never uploaded or committed to the public repository. Use Settings → Export to back them up."),
    provisionalBanner(mod),
    h("div", { class: "card stack" }, h("h2", {}, "Competency results"),
      h("p", { class: "muted" }, "Pick the level your coaching report shows for each area. If your report uses different competency names, choose the closest match and note the mapping below. Baseline sets study priority only; it never counts as mastery."),
      ...mod.course.competencies.map(k => {
        const sel = h("select", { id: `lvl-${k.id}`, onchange: e => { levels[k.id] = e.target.value; } }, ...BASE_LEVELS.map(([v, t]) => h("option", { value: v, selected: (levels[k.id] || "unknown") === v }, t)));
        return h("div", { class: "field" }, h("label", { for: `lvl-${k.id}` }, `${k.id} · ${k.title}`), h("span", { class: "hint" }, k.desc), sel);
      })),
    h("div", { class: "card grid cols-2" },
      h("div", { class: "field" }, h("label", { for: "bOverall" }, "Overall result (optional)"), h("input", { type: "text", id: "bOverall", value: data.baseline.overall || "", placeholder: "e.g. Not passed / Competent", maxlength: "200" })),
      h("div", { class: "field" }, h("label", { for: "bDate" }, "Date taken"), h("input", { type: "date", id: "bDate", value: data.baseline.takenOn || "" })),
      h("div", { class: "field", style: { gridColumn: "1 / -1" } }, h("label", { for: "bNotes" }, "Notes and competency mapping (optional)"), h("textarea", { id: "bNotes", value: data.baseline.notes || "", maxlength: "4000" }))),
    h("div", { class: "actions" }, h("button", { class: "btn primary", type: "submit" }, "Save baseline"), h("a", { class: "btn", href: `#/c/${id}/session/testout` }, "Test out of strong areas"), h("a", { class: "btn ghost", href: `#/c/${id}` }, "Cancel")),
    h("p", { class: "small muted" }, "Test-out runs a quick unassisted check on concepts in competencies you marked Strong or Competent. It adds evidence like any other first attempt but cannot grant mastery by itself."));
  return h("div", { class: "stack" }, h("h1", {}, "Pre-assessment baseline"), form);
}

// ------------------------------------------------------------------ plan
export async function planPage(app, id) {
  const r = await engineOrRedirect(app, id);
  if (r.error) return r.error;
  const { mod } = r; const d = app.derive(id, mod); const cfg = app.config;
  const p = planFor(app, mod, d);
  const cname = c => c.title;
  const save = patch => { const fresh = app.data(id); fresh.plan = { ...(fresh.plan || {}), ...patch }; app.save(id, fresh); app.refresh(); };
  const dateIn = h("input", { type: "date", id: "examDate", value: d.data.plan?.examDate || "", onchange: e => save({ examDate: e.target.value || null }) });
  return h("div", { class: "stack" },
    h("h1", {}, "Study plan"),
    h("p", { class: "muted" }, "Pre-assessment first: baseline, diagnostic, then your weakest concepts, delayed reviews, and independent boss battles. The plan only reports what the rules need; it never lowers them."),
    h("section", { class: "card stack" }, h("h2", {}, "Exam date"),
      h("div", { class: "field" }, h("label", { for: "examDate" }, "Objective assessment date (optional, stays in this browser)"), dateIn),
      h("label", { class: "row" }, h("input", { type: "checkbox", id: "accel", checked: !!d.data.plan?.accelerated, onchange: e => save({ accelerated: e.target.checked }) }), "Accelerated mode: raise the daily quest to the item count this plan needs (up to 40)"),
      h("p", { class: "small muted" }, "Accelerated mode changes how much you practise per day. It does not skip delayed reviews, shorten intervals, or count anything as mastered sooner.")),
    h("section", { class: "card stack" }, h("h2", {}, "Where you stand"),
      h("ul", {},
        h("li", {}, `${p.open} of ${mod.course.concepts.length} concepts still need the mastery gate.`),
        h("li", {}, `At least ${p.variantsNeeded} more new questions answered correctly (misses add more).`),
        h("li", {}, `${p.passesNeeded} independent boss battle pass(es) still needed, on separate days.`),
        h("li", {}, h("strong", {}, `Earliest day every readiness check could be met: ${p.earliestReady}`), `, at about ${p.dailyItems} new questions a day, studying daily and answering well.`),
        p.daysLeft != null && p.daysLeft >= 0 ? h("li", {}, `${p.daysLeft} day(s) until your exam; aim for about ${p.itemsPerDay} question(s) a day.`) : null),
      ...p.warnings.map(w => h("div", { class: "banner", role: "note" }, w)),
      h("p", { class: "small muted" }, `This is a minimum under the current rules (mastery needs ${cfg.mastery.minDistinctDays}+ study days and a delayed review; readiness needs ${cfg.readiness.requiredPasses} separate-day passes). It is not a prediction of your result, and WGU does not publish a cut score.`)),
    h("section", { class: "card" }, h("h2", {}, "Concepts by earliest possible mastery day (rules floor)"), h("div", { class: "tablewrap" }, h("table", {},
      h("thead", {}, h("tr", {}, ...["Concept", "Status", "Earliest", "Still needed"].map(t => h("th", { scope: "col" }, t)))),
      h("tbody", {}, ...p.perConcept.slice().sort((a, b) => a.earliest.localeCompare(b.earliest) || a.concept.order - b.concept.order).map(x => h("tr", {},
        h("td", {}, h("a", { href: `#/c/${id}/concept/${x.concept.id}` }, cname(x.concept))), h("td", {}, statusChip(x.state.status, STATUS_LABEL[x.state.status])), h("td", { style: { whiteSpace: "nowrap" } }, x.earliest), h("td", { class: "small" }, x.state.missing.join("; ") || "–"))))))),
    h("div", { class: "actions" }, h("a", { class: "btn primary", href: `#/c/${id}/session/diagnostic` }, "Diagnostic"), h("a", { class: "btn", href: `#/c/${id}/session/quest` }, "Daily quest"), h("a", { class: "btn ghost", href: `#/c/${id}/journal` }, "Misconception journal")));
}

// ------------------------------------------------------------------ misconception journal
export async function journal(app, id) {
  const r = await engineOrRedirect(app, id);
  if (r.error) return r.error;
  const { mod } = r; const data = app.data(id);
  const entries = misconceptionJournal({ attempts: data.attempts, notes: data.notes || [], resolvedIds: data.journalResolved || [] });
  const open = entries.filter(e => !e.resolved);
  const cname = cid => (mod.course.concepts.find(c => c.id === cid) || {}).title || cid;
  const mark = (attemptId, on) => { const d = app.data(id); const set = new Set(d.journalResolved || []); on ? set.add(attemptId) : set.delete(attemptId); d.journalResolved = [...set]; app.save(id, d); app.refresh(); };
  const saveNote = (attemptId, text) => { const d = app.data(id); d.notes = (d.notes || []).filter(n => n.attemptId !== attemptId); if (text.trim()) d.notes.push({ attemptId, text: text.slice(0, 1000), ts: app.now() }); app.save(id, d); toast("Note saved."); };
  const row = e => {
    const it = app.findItem(mod, e.variantKey) || app.findItem(mod, e.itemId);
    const nid = `note-${e.attemptId}`;
    return h("li", { class: "card raised stack" },
      h("div", { class: "spread" }, h("strong", {}, cname(e.concept)), h("span", { class: "small muted" }, `${e.day}${e.mode === "boss" ? " · boss battle" : ""}${e.confident ? " · confident error" : ""}`)),
      it ? h("p", {}, it.stem.length > 220 ? it.stem.slice(0, 220) + "…" : it.stem) : h("p", { class: "muted" }, "(item no longer in the bank)"),
      it && e.mode !== "boss" ? h("p", { class: "small" }, h("strong", {}, "Correct answer: "), correctAnswerText(it)) : null,
      h("div", { class: "field" }, h("label", { for: nid }, "What went wrong, in your words"), h("textarea", { id: nid, value: e.note, maxlength: "1000", onchange: ev => saveNote(e.attemptId, ev.target.value) })),
      h("div", { class: "actions" },
        e.resolved ? h("span", { class: "small" }, e.resolvedBy === "marked" ? "Marked resolved by you" : `Resolved on ${e.resolvedOn} by a later correct answer ${e.resolvedBy === "family" ? "on the same problem type" : "in this concept"}`) : h("a", { class: "btn small primary", href: `#/c/${id}/session/focus/${e.concept}` }, "Practise this concept"),
        e.resolvedBy === "marked" ? h("button", { class: "btn small ghost", type: "button", onclick: () => mark(e.attemptId, false) }, "Reopen") : !e.resolved ? h("button", { class: "btn small ghost", type: "button", onclick: () => mark(e.attemptId, true) }, "Mark resolved") : null));
  };
  return h("div", { class: "stack" },
    h("h1", {}, "Misconception journal"),
    h("p", { class: "muted" }, "Every question you missed on the first try. An entry resolves itself when you later answer the same problem type (or a new question in that concept) correctly on a different day without a hint. Confident errors come first: they are the most worth fixing. Boss battle answers stay hidden so the held-out bank stays useful."),
    h("section", {}, h("h2", {}, `Open (${open.length})`), open.length ? h("ul", { class: "list stack" }, ...open.slice(0, 60).map(row)) : h("p", { class: "muted" }, "Nothing open.")),
    entries.length > open.length ? h("details", { class: "card" }, h("summary", {}, `Resolved (${entries.length - open.length})`), h("ul", { class: "list stack" }, ...entries.filter(e => e.resolved).slice(0, 60).map(row))) : null);
}

// ------------------------------------------------------------------ skill tree
export async function tree(app, id) {
  const r = await engineOrRedirect(app, id);
  if (r.error) return r.error;
  const { mod } = r; const d = app.derive(id, mod); const cfg = app.config.mastery;
  return h("div", { class: "stack" },
    h("h1", {}, "Skill tree"),
    h("p", { class: "muted" }, "Each branch is a competency; each node is a concept. Progress rings count evidence toward the mastery gate. Reading and time spent never fill them."),
    provisionalBanner(mod),
    h("div", { class: "tree" }, ...mod.course.competencies.map(k => {
      const cs = mod.course.concepts.filter(c => c.competency === k.id);
      const done = cs.filter(c => [STATUS.MASTERED, STATUS.REVIEW_DUE].includes(d.states[c.id].status)).length;
      return h("section", { class: "branch", "aria-label": k.title },
        h("div", { class: "branch-head" }, h("h2", {}, `${k.id} · ${k.title}`), h("span", { class: "small muted" }, `${done}/${cs.length}`)),
        meter(done / cs.length),
        h("ul", { class: "nodes", style: { marginTop: "12px" } }, ...cs.map(c => {
          const s = d.states[c.id];
          const ev = Math.min(1, s.distinctVariants / cfg.minDistinctVariants) * 0.6 + (s.delayedRetrieval ? 0.2 : 0) + (s.transferPassed ? 0.2 : 0);
          return h("li", {}, h("a", { class: `node ${s.status}`, href: `#/c/${id}/concept/${c.id}` },
            h("div", { class: "title" }, c.title),
            h("div", { class: "meta" }, statusChip(s.status, STATUS_LABEL[s.status]), h("span", { class: "small muted" }, `${s.distinctVariants}/${cfg.minDistinctVariants} variants`)),
            h("div", { style: { marginTop: "6px" } }, meter(ev))));
        })),
        done === cs.length ? h("p", { class: "small", style: { marginTop: "10px", color: "var(--teal)" } }, "Branch milestone reached") : null);
    })));
}

// ------------------------------------------------------------------ concept study card
export async function concept(app, id, cid) {
  const r = await engineOrRedirect(app, id);
  if (r.error) return r.error;
  const { mod } = r; const c = mod.course.concepts.find(x => x.id === cid);
  if (!c) return h("div", { class: "card" }, h("h1", {}, "Concept not found"));
  const d = app.derive(id, mod); const s = d.states[cid];
  const comp = mod.course.competencies.find(k => k.id === c.competency);
  const steps = c.worked.steps; let shown = 1;
  const stepList = h("ol", { class: "stack" });
  const nextBtn = h("button", { class: "btn small", type: "button", onclick: () => { shown++; renderSteps(); } }, "Reveal next step");
  const renderSteps = () => {
    stepList.replaceChildren(...steps.slice(0, shown).map(t => h("li", {}, h("code", {}, t))));
    if (shown >= steps.length) { nextBtn.replaceWith(h("p", { class: "small" }, h("strong", {}, "Result: "), c.worked.result)); }
    else announce(`Step ${shown} of ${steps.length}`);
  };
  renderSteps();
  const cfg = app.config.mastery;
  const criteria = [
    [s.distinctVariants >= cfg.minDistinctVariants, `${s.distinctVariants}/${cfg.minDistinctVariants} distinct variants answered unassisted on first attempt`],
    [s.distinctDays >= cfg.minDistinctDays, `${s.distinctDays}/${cfg.minDistinctDays} different study days`],
    [(s.accuracy ?? 0) >= cfg.minAccuracy, `First-attempt accuracy ${pct(s.accuracy)} (target ${pct(cfg.minAccuracy)}, last ${cfg.windowSize})`],
    [s.delayedRetrieval, "A successful scheduled review on a later day"],
    [s.transferPassed, "A correct transfer (applied) item"]
  ];
  const labs = mod.labs.filter(l => l.concept === cid);
  const listenLine = await conceptListenLine(app, id, cid);
  return h("div", { class: "stack" },
    h("div", { class: "spread" }, h("div", {}, h("div", { class: "eyebrow" }, `${comp.id} · ${comp.title}`), h("h1", {}, c.title)), statusChip(s.status, STATUS_LABEL[s.status])),
    h("div", { class: "grid cols-2" },
      h("div", { class: "stack" },
        h("section", { class: "card" }, h("h2", {}, "Core idea"), h("p", {}, c.summary), h("ul", {}, ...c.keyPoints.map(k => h("li", {}, k)))),
        h("section", { class: "card" }, h("h2", {}, `Worked example: ${c.worked.title}`), h("p", { class: "small muted" }, "Before revealing each step, predict it. Self-explaining the step is what makes worked examples effective."), stepList, nextBtn),
        h("section", { class: "card" }, h("h2", {}, "Common mistakes"), h("ul", {}, ...c.pitfalls.map(p => h("li", {}, p))))),
      h("div", { class: "stack" },
        h("section", { class: "card hero" }, h("h2", {}, "Practice"), h("p", { class: "small muted" }, "Reading this card does not count toward mastery. Retrieval does."),
          h("div", { class: "actions" }, h("a", { class: "btn primary", href: `#/c/${id}/session/focus/${cid}` }, "Practice this concept · 5 items"),
            ...labs.map(l => h("a", { class: "btn", href: `#/c/${id}/lab/${l.id}` }, `R Lab: ${l.title}`))), listenLine),
        h("section", { class: "card" }, h("h2", {}, "Mastery evidence"),
          h("ul", { class: "checklist" }, ...criteria.map(([ok, t]) => h("li", {}, h("span", { class: ok ? "ok" : "no", "aria-label": ok ? "met" : "not met" }), t))),
          h("p", { class: "small muted", style: { marginTop: "10px" } }, s.dueDay ? `Next scheduled review: ${s.dueDay}${s.isDue ? " (due now)" : ""}` : "No reviews scheduled yet."),
          s.misconceptions ? h("p", { class: "small", style: { color: "var(--red)" } }, `Confident-but-wrong answers here: ${s.misconceptions}. These are prioritized.`) : null),
        h("section", { class: "card" }, h("h2", {}, "Sources"), h("ul", {}, ...comp.sources.map(k => mod.course.sources[k]).filter(Boolean).map(src => h("li", { class: "small" }, h("a", { href: src.url, rel: "noopener noreferrer", target: "_blank" }, src.title))))))));
}

// ------------------------------------------------------------------ history
export async function history(app, id) {
  const r = await engineOrRedirect(app, id);
  if (r.error) return r.error;
  const { mod } = r; const d = app.derive(id, mod);
  const sessions = d.data.sessions.slice().sort((a, b) => b.startedAt - a.startedAt);
  const byDay = new Map();
  for (const a of d.data.attempts) { const x = byDay.get(a.day) || { n: 0, c: 0, first: 0, fc: 0 }; x.n++; if (a.correct) x.c++; byDay.set(a.day, x); }
  return h("div", { class: "stack" },
    h("h1", {}, "History"),
    h("p", { class: "muted" }, "Every answer is stored as an append-only event; mastery, XP and readiness are recalculated from these events."),
    h("section", { class: "card" }, h("h2", {}, "Sessions"), sessions.length ? h("div", { class: "tablewrap" }, h("table", {},
      h("thead", {}, h("tr", {}, ...["Date", "Type", "Answered", "Correct", "Score"].map(t => h("th", { scope: "col" }, t)))),
      h("tbody", {}, ...sessions.slice(0, 60).map(s => h("tr", {}, h("td", {}, fmtDate(s.startedAt)), h("td", {}, s.kind), h("td", {}, String(s.answered ?? "–")), h("td", {}, String(s.correct ?? "–")), h("td", {}, s.kind === "boss" && s.completedAt ? pct(s.score) : s.completedAt ? "" : "in progress")))))) : h("p", { class: "muted" }, "No sessions yet.")),
    h("section", { class: "card" }, h("h2", {}, "XP ledger (latest 30)"), h("p", { class: "small muted" }, "XP rewards effort and demonstrated recall. It is shown separately from mastery and never changes it."),
      d.ledger.length ? h("ul", { class: "list" }, ...d.ledger.slice(-30).reverse().map(e => h("li", { class: "spread" }, h("span", {}, `${e.reason}`), h("span", { class: "xp-pop" }, `+${e.amount}`)))) : h("p", { class: "muted" }, "No XP yet.")),
    h("section", { class: "card" }, h("h2", {}, "Accuracy by day"), byDay.size ? h("div", { class: "tablewrap" }, h("table", {}, h("thead", {}, h("tr", {}, h("th", {}, "Day"), h("th", {}, "Answers"), h("th", {}, "Correct"))), h("tbody", {}, ...[...byDay.entries()].sort().reverse().slice(0, 30).map(([day, x]) => h("tr", {}, h("td", {}, day), h("td", {}, String(x.n)), h("td", {}, pct(x.c / x.n))))))) : h("p", { class: "muted" }, "No answers yet.")));
}

// ------------------------------------------------------------------ library
export async function library(app) {
  const groups = [["active", "Active"], ["completed", "Completed"], ["archived", "Archived"], ["planned", "Planned"]];
  const completions = app.platform.completions || {};
  const activeId = app.activeCourseId();
  const card = c => {
    const done = completions[c.id];
    const open = c.kind === "legacy" ? h("a", { class: "btn primary small", href: c.entry }, "Open guide") : c.kind === "engine" ? h("a", { class: "btn primary small", href: `#/c/${c.id}` }, "Open") : null;
    const setActive = c.kind === "engine" && c.id !== activeId ? h("button", { class: "btn small", type: "button", onclick: () => { app.setActiveCourse(c.id); toast(`${c.code} is now your active course.`); app.refresh(); } }, "Make active") : null;
    const markDone = c.kind !== "planned" && !done ? h("button", { class: "btn ghost small", type: "button", onclick: () => {
      const date = prompt(`Record ${c.code} as completed? Enter the completion date (YYYY-MM-DD). Only do this for a completion you have confirmed.`, app.today());
      if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
      app.platform.completions = { ...(app.platform.completions || {}), [c.id]: { date, recordedAt: app.now() } }; app.savePlatform(); app.refresh();
    } }, "Record completion") : null;
    return h("article", { class: `card ${done ? "trophy" : ""}` },
      h("div", { class: "spread" }, h("h3", {}, `${c.code} · ${c.title}`), h("span", { class: "tag" }, c.id === activeId ? "active" : c.status)),
      h("p", { class: "small muted" }, c.notes),
      c.contentVersion ? h("p", { class: "small" }, `Content version ${c.contentVersion}`) : null,
      done ? h("p", { class: "small", style: { color: "var(--gold)" } }, `🏆 Completion recorded: ${done.date}`) : null,
      h("div", { class: "actions" }, open, setActive, markDone));
  };
  return h("div", { class: "stack" },
    h("h1", {}, "Course library"),
    h("p", { class: "muted" }, "Every course keeps its own content, progress and history. Archiving never deletes anything."),
    ...groups.map(([status, label]) => {
      const list = app.registry.courses.filter(c => (status === "active" ? c.id === activeId : c.id !== activeId && (completions[c.id] ? status === "completed" : c.status === status)));
      return list.length ? h("section", { class: "stack" }, h("h2", {}, label), h("div", { class: "grid cols-2" }, ...list.map(card))) : null;
    }));
}

// ------------------------------------------------------------------ profile
export async function profile(app) {
  const g = await app.globalXp();
  const courses = app.registry.courses.filter(c => c.kind === "engine");
  const derived = [];
  for (const c of courses) { const mod = await app.module(c.id); derived.push([c, app.derive(c.id, mod)]); }
  const completions = app.platform.completions || {};
  return h("div", { class: "stack" },
    h("h1", {}, "Profile"),
    h("section", { class: "card hero" }, h("div", { class: "eyebrow" }, "Player"), h("h2", {}, `Level ${g.level} · ${g.title}`),
      h("p", {}, `${g.xp} XP across all courses · ${g.next - g.xp} XP to level ${g.level + 1}`), meter(g.progress, "gold"),
      h("p", { class: "small muted", style: { marginTop: "8px" } }, "Levels reflect effort and demonstrated recall. Mastery and readiness are tracked separately per course.")),
    h("section", { class: "card" }, h("h2", {}, "Trophies"),
      Object.keys(completions).length ? h("div", { class: "grid cols-3" }, ...Object.entries(completions).map(([id, v]) => { const c = app.course(id); return h("div", { class: "badge on" }, h("div", { class: "ico", "aria-hidden": "true" }, "🏆"), h("div", {}, h("div", { class: "t" }, `${c ? c.code : id} complete`), h("div", { class: "small muted" }, v.date))); })) : h("p", { class: "muted" }, "Record a course completion in the Library to place its trophy here.")),
    ...derived.map(([c, d]) => h("section", { class: "card stack" },
      h("h2", {}, `${c.code} · ${c.title}`),
      h("h3", {}, "Personal records"),
      h("div", { class: "grid cols-4" },
        rec("Best boss score", d.stats.bossBest == null ? "–" : pct(d.stats.bossBest)),
        rec("First-attempt accuracy", pct(d.stats.firstAttemptAccuracy)),
        rec("Best quest accuracy (10+ items)", pct(d.stats.bestQuestAccuracy)),
        rec("Study days", String(d.stats.studyDays)),
        rec("Scheduled recalls", String(d.stats.delayedRetrievals)),
        rec("Concepts mastered", `${d.stats.mastered}/${d.stats.total}`),
        rec("Best 14-day cadence", `${d.stats.bestCadence} days`),
        rec("Longest streak", `${d.streak.best} days`)),
      h("h3", {}, "Achievements"),
      h("div", { class: "grid cols-3" }, ...ACHIEVEMENTS.map(a => { const on = d.achievements.includes(a.id); return h("div", { class: `badge ${on ? "on" : "off"}` }, h("div", { class: "ico", "aria-hidden": "true" }, on ? "★" : "☆"), h("div", {}, h("div", { class: "t" }, a.title, h("span", { class: "sr-only" }, on ? " (unlocked)" : " (locked)")), h("div", { class: "small muted" }, a.desc))); })))));
}
const rec = (k, v) => h("div", { class: "card raised stat" }, h("div", { class: "k" }, k), h("div", { class: "v" }, v));

// ------------------------------------------------------------------ settings
export async function settings(app) {
  const cfg = app.config;
  const num = (path, label, value, attrs = {}) => {
    const id = `cfg-${path.replace(/\./g, "-")}`;
    const rule = ruleFor(path) || {};
    const lim = { min: rule.min, max: rule.max, step: attrs.step || (rule.int ? 1 : 0.05) };
    return h("div", { class: "field" }, h("label", { for: id }, label), h("input", { type: "number", id, value: String(value), ...lim, onchange: e => {
      const v = Number(e.target.value);
      const candidate = structuredClone(app.platform.settings?.config || {});
      let o = candidate; const keys = path.split(".");
      for (const k of keys.slice(0, -1)) o = (o[k] ||= {});
      o[keys.at(-1)] = v;
      const probs = Number.isFinite(v) ? configProblems(candidate) : [{ path, reason: "must be a number" }];
      if (probs.length) { e.target.setAttribute("aria-invalid", "true"); toast(`Not saved: ${probs.map(p => `${p.path} ${p.reason}`).join("; ")}.`, 6000); return; }
      e.target.removeAttribute("aria-invalid"); app.setConfig(path, v); toast("Saved.");
    } }));
  };
  const toggle = (path, label, value) => h("label", { class: "row" }, h("input", { type: "checkbox", checked: !!value, onchange: e => { app.setConfig(path, e.target.checked); toast("Saved."); app.refresh(); } }), label);
  const fileInput = h("input", { type: "file", accept: "application/json,.json", id: "importFile", class: "sr-only", onchange: async e => {
    const f = e.target.files[0]; if (!f) return;
    if (f.size > 20 * 1024 * 1024) { toast("That file is too large to be a Study Buddy export."); return; }
    let payload; try { payload = JSON.parse(await f.text()); } catch { toast("That file is not valid JSON."); return; }
    const rep = app.store.importAll(payload, { mode: "merge" });
    if (!rep.ok) { toast(rep.error); return; }
    app.platform = app.store.loadPlatform(); app.modules.clear();
    toast(`Imported. ${rep.merged.length + rep.added.length} record(s) merged, ${rep.conflicts.length} conflict(s) kept as-is. A backup was made first.`, 6000);
    app.refresh();
  } });
  const backups = app.store.listBackups();
  return h("div", { class: "stack" },
    h("h1", {}, "Settings"),
    h("section", { class: "card stack" }, h("h2", {}, "Your data"),
      h("p", { class: "muted" }, "All progress lives in this browser (localStorage). Export regularly; import merges by event ID and never deletes. Differing legacy D361 data is kept, not overwritten."),
      h("div", { class: "actions" },
        h("button", { class: "btn primary", type: "button", onclick: () => { download(`study-buddy-backup-${app.today()}.json`, JSON.stringify(app.store.exportAll(), null, 1)); app.platform.lastExportAt = app.now(); app.savePlatform(); } }, "Export all data"),
        h("label", { class: "btn", for: "importFile" }, "Import (merge)"), fileInput,
        h("button", { class: "btn ghost", type: "button", onclick: () => { app.store.backup("manual"); toast("Backup saved in this browser."); app.refresh(); } }, "Make in-browser backup")),
      backups.length ? h("div", {}, h("h3", {}, "In-browser backups (newest 5)"), h("ul", { class: "list" }, ...backups.map(b => h("li", { class: "spread" }, h("span", {}, `${fmtDate(b.createdAt)} ${new Date(b.createdAt).toLocaleTimeString()} · ${b.reason} · ${b.count} key(s)`),
        h("button", { class: "btn small", type: "button", onclick: () => { if (confirm("Restore this backup? Your current data is backed up first.")) { const r = app.store.restoreBackup(b.key); app.platform = app.store.loadPlatform(); toast(r.ok ? "Restored." : r.error); app.refresh(); } } }, "Restore"))))) : null),
    h("section", { class: "card stack" }, h("h2", {}, "Study session"),
      h("div", { class: "grid cols-3" },
        num("quest.minutes", "Daily quest length (minutes, about 1 item per minute)", cfg.quest.minutes),
        num("quest.mix.due", "Share for due reviews (0–1)", cfg.quest.mix.due, { step: 0.05 }),
        num("quest.mix.weak", "Share for weak-area focus (0–1)", cfg.quest.mix.weak, { step: 0.05 })),
      h("p", { class: "small muted" }, "The remainder goes to mixed transfer practice. The defaults (40/40/20) are an adjustable starting point, not a proven optimum.")),
    h("section", { class: "card stack" }, h("h2", {}, "Mastery and readiness thresholds"),
      h("p", { class: "small muted" }, "Engineering defaults from the specification, not WGU criteria. Raising them is safer than lowering them."),
      h("div", { class: "grid cols-3" },
        num("mastery.minDistinctVariants", "Distinct variants required", cfg.mastery.minDistinctVariants),
        num("mastery.minDistinctDays", "Different study days required", cfg.mastery.minDistinctDays),
        num("mastery.minAccuracy", "First-attempt accuracy required (0–1)", cfg.mastery.minAccuracy, { step: 0.05 }),
        num("readiness.targetScore", "Boss battle target (0–1)", cfg.readiness.targetScore, { step: 0.01 }),
        num("readiness.requiredPasses", "Boss passes required", cfg.readiness.requiredPasses),
        num("boss.items", "Boss battle length (items)", cfg.boss.items),
        num("readiness.maxReusedShare", "Max share of a battle already seen (0–0.5)", cfg.readiness.maxReusedShare, { step: 0.05 }),
        num("readiness.maxOverlapShare", "Max problem-family overlap with a counted pass (0–0.5)", cfg.readiness.maxOverlapShare, { step: 0.05 }),
        num("readiness.minFormItems", "Minimum items for a battle to count", cfg.readiness.minFormItems))),
    h("section", { class: "card stack" }, h("h2", {}, "Game layer"),
      toggle("streaks.enabled", "Show study streaks (with grace days, never punitive)", cfg.streaks.enabled),
      toggle("effects.enabled", "Small visual effects (always off when your system asks for reduced motion)", cfg.effects.enabled),
      h("p", { class: "small muted" }, "No ads, loot boxes, leaderboards or speed bonuses. XP never affects mastery.")),
    h("section", { class: "card stack" }, h("h2", {}, "Reset"),
      h("button", { class: "btn small", type: "button", onclick: () => { app.setSetting("config", {}); toast("Thresholds reset to defaults."); app.refresh(); } }, "Reset thresholds to defaults"),
      h("p", { class: "small muted" }, "Course progress cannot be deleted from here by design. Use the browser's site-data controls if you truly want a clean slate, after exporting.")));
}

// ------------------------------------------------------------------ releases & registry
export async function releases(app) {
  const rel = app.releases?.releases || [];
  return h("div", { class: "stack" },
    h("h1", {}, "Release history"),
    h("p", { class: "muted" }, "Technical source of truth: CHANGELOG.md in the repository. Planned work is labelled as planned."),
    ...rel.map(r => h("article", { class: "card stack" },
      h("div", { class: "spread" }, h("h2", {}, `v${r.version} · ${r.title}`), h("span", { class: "tag" }, r.status)),
      h("p", { class: "small muted" }, `${r.date}${r.commit ? ` · commit ${r.commit}` : ""}${r.courseVersions ? ` · ${Object.entries(r.courseVersions).map(([k, v]) => `${k} ${v}`).join(", ")}` : ""}`),
      h("ul", {}, ...(r.changes || []).map(x => h("li", {}, x))),
      r.limitations?.length ? h("details", {}, h("summary", {}, "Known limitations"), h("ul", {}, ...r.limitations.map(x => h("li", {}, x)))) : null,
      r.rollback ? h("p", { class: "small" }, h("strong", {}, "Rollback: "), r.rollback) : null)),
    h("section", { class: "card" }, h("h2", {}, "Course registry"), h("div", { class: "tablewrap" }, h("table", {},
      h("thead", {}, h("tr", {}, ...["Course", "Status", "Content version", "Added in", "Notes"].map(t => h("th", { scope: "col" }, t)))),
      h("tbody", {}, ...app.registry.courses.map(c => h("tr", {}, h("td", {}, `${c.code} ${c.title}`), h("td", {}, c.status), h("td", {}, c.contentVersion || "–"), h("td", {}, c.addedIn || "–"), h("td", { class: "small" }, c.notes))))))));
}

// ------------------------------------------------------------------ method
export async function method(app) {
  const c = app.config;
  const li = (...x) => h("li", {}, ...x);
  return h("div", { class: "stack" },
    h("h1", {}, "How Study Buddy decides"),
    h("p", { class: "muted" }, "The rules below are the actual algorithm settings in use (adjustable in Settings). They are engineering defaults informed by research, not guarantees."),
    h("section", { class: "card" }, h("h2", {}, "Your study loop"),
      h("ol", {}, li("Baseline: record official pre-assessment results. Unassessed areas stay unknown."), li("Gaps first: priority = baseline weight × evidence gap, plus boosts for lapses and confident errors."), li("Daily quest: due reviews, then weak areas, then mixed transfer."), li("Every item: answer first, optional confidence, then corrective feedback and option-by-option explanations."), li("Retention: concepts return on a schedule; same-session retries teach but do not count as retention."), li("Validation: held-out boss battles that are never used in practice."))),
    h("section", { class: "card" }, h("h2", {}, "Mastery gate (per concept)"),
      h("ul", {}, li(`At least ${c.mastery.minDistinctVariants} distinct variants answered unassisted on the first attempt`), li(`Across at least ${c.mastery.minDistinctDays} different days`), li(`First-attempt accuracy ≥ ${pct(c.mastery.minAccuracy)} over the last ${c.mastery.windowSize}`), li("A successful delayed (scheduled) review"), li("A correct transfer item"), li("A failed review after mastery marks it as a lapse until recovered.")),
      h("p", { class: "small muted" }, "Hints, repeated items, reading and time spent never count as evidence. Repeating one memorized question cannot raise mastery: only first exposures to new variants count.")),
    h("section", { class: "card" }, h("h2", {}, "Spacing"), h("p", {}, `Review intervals after successful scheduled reviews: ${c.reviewIntervalsDays.join(", ")} days. A miss resets the concept to review tomorrow; a hint-assisted answer steps back one interval.`)),
    h("section", { class: "card" }, h("h2", {}, "Readiness"), h("p", {}, `All concepts tested and mastered, no weak or lapsed concepts, and ${c.readiness.requiredPasses} independent held-out boss battles at ${pct(c.readiness.targetScore)}+ on separate days. Readiness is never shown as a probability of passing.`),
      h("p", {}, `A passing battle counts as independent evidence only if it has at least ${c.readiness.minFormItems} items, at most ${pct(c.readiness.maxReusedShare)} of its items appeared in any earlier battle (passed or failed), and at most ${pct(c.readiness.maxOverlapShare)} of its problem families overlap a pass that already counted. Re-taking the same questions measures memory of those questions, not the skill.`),
      h("p", { class: "small muted" }, "Each boss battle records the rules version and course content version it was taken under, so old results stay interpretable.")),
    h("section", { class: "card" }, h("h2", {}, `Rule versions (current: v${RULES_VERSION})`), h("ul", {}, ...RULES_HISTORY.map(r => li(h("strong", {}, `v${r.version}`), ` (since ${r.since}): ${r.summary}`)))),
    h("section", { class: "card" }, h("h2", {}, "XP and levels"), h("p", {}, `XP: ${c.xp.newVariantCorrect} for a new variant answered correctly, ${c.xp.dueReviewCorrect} for a due review recalled, ${c.xp.transferCorrect} for a transfer challenge, ${c.xp.misconceptionRecovery} for correcting a missed problem type, ${c.xp.questComplete} per daily quest, ${c.xp.bossComplete}+${c.xp.bossAtTarget} per boss battle. At most one award per problem family per session, capped at ${c.xp.maxPerSession} per session. XP never changes mastery.`)),
    h("section", { class: "card" }, h("h2", {}, "Lectures (listening)"), h("p", {}, `Lectures are for exposure and understanding. Finishing one earns ${c.lecture.firstCompleteXp} XP the first time; a re-listen earns ${c.lecture.repeatXp} XP only after ${c.lecture.repeatMinGapDays} days, at most ${c.lecture.maxRepeatAwards} times, and lecture XP is capped at ${c.lecture.dailyXpCap} a day. A chapter counts as heard only if ${pct(c.lecture.minHeardShare)} of it was actually played. Listening never changes mastery, review scheduling or readiness: only answering questions does. Speeds: 1× is 150 words per minute, 1.25× is 187.5 and 1.5× is 225; recorded audio is measured to match, and the device voice shows its measured pace separately.`)),
    h("section", { class: "card" }, h("h2", {}, "Content integrity"), h("ul", {}, li("All questions are original practice items, not official WGU assessment items."), li("Answer order is shuffled per session; tests check that answer length doesn't give the key away."), li("R and SQL answers are verified by running them in real R and SQLite."), li("Generated variants create new numbers each time, so answers can't be memorized."))),
    h("section", { class: "card" }, h("h2", {}, "Research basis"), h("ul", { class: "small" },
      li("Dunlosky, J., et al. (2013). Improving students' learning with effective learning techniques. Psychological Science in the Public Interest, 14(1), 4–58. ", h("a", { href: "https://doi.org/10.1177/1529100612453266", rel: "noopener noreferrer" }, "doi:10.1177/1529100612453266")),
      li("Roediger, H. L., & Karpicke, J. D. (2006). Test-enhanced learning. Psychological Science, 17(3), 249–255. ", h("a", { href: "https://doi.org/10.1111/j.1467-9280.2006.01693.x", rel: "noopener noreferrer" }, "doi:10.1111/j.1467-9280.2006.01693.x")),
      li("Cepeda, N. J., et al. (2006). Distributed practice in verbal recall tasks. Psychological Bulletin, 132(3), 354–380. ", h("a", { href: "https://doi.org/10.1037/0033-2909.132.3.354", rel: "noopener noreferrer" }, "doi:10.1037/0033-2909.132.3.354")),
      li("Rohrer, D., & Taylor, K. (2007). The shuffling of mathematics problems improves learning. Instructional Science, 35, 481–498. ", h("a", { href: "https://doi.org/10.1007/s11251-007-9015-8", rel: "noopener noreferrer" }, "doi:10.1007/s11251-007-9015-8")),
      li("Sweller, J., & Cooper, G. A. (1985). The use of worked examples as a substitute for problem solving. Cognition and Instruction, 2(1), 59–89. ", h("a", { href: "https://doi.org/10.1207/s1532690xci0201_3", rel: "noopener noreferrer" }, "doi:10.1207/s1532690xci0201_3")),
      li("Chi, M. T. H., et al. (1994). Eliciting self-explanations improves understanding. Cognitive Science, 18(3), 439–477. ", h("a", { href: "https://doi.org/10.1207/s15516709cog1803_3", rel: "noopener noreferrer" }, "doi:10.1207/s15516709cog1803_3")),
      li("Butterfield, B., & Metcalfe, J. (2001). Errors committed with high confidence are hypercorrected. JEP: Learning, Memory, and Cognition, 27(6), 1491–1494. ", h("a", { href: "https://doi.org/10.1037/0278-7393.27.6.1491", rel: "noopener noreferrer" }, "doi:10.1037/0278-7393.27.6.1491")),
      li("Hattie, J., & Timperley, H. (2007). The power of feedback. Review of Educational Research, 77(1), 81–112. ", h("a", { href: "https://doi.org/10.3102/003465430298487", rel: "noopener noreferrer" }, "doi:10.3102/003465430298487")),
      li("Sailer, M., & Homner, L. (2020). The gamification of learning: A meta-analysis. Educational Psychology Review, 32, 77–112. ", h("a", { href: "https://doi.org/10.1007/s10648-019-09498-w", rel: "noopener noreferrer" }, "doi:10.1007/s10648-019-09498-w"))),
      h("p", { class: "small muted" }, "See docs/LEARNING_SCIENCE.md for how each study maps to a feature and what remains a hypothesis.")));
}
