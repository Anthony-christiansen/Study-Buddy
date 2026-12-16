// Lecture Mode pages: the lecture hub (playlists, progress, search), a lecture page (controls,
// chapters, transcript with the spoken paragraph highlighted) and the persistent mini-player.
// Views only render and subscribe; playback lives in src/lecture/player.js.
import { h, $, meter, toast, announce, pct, fmtDate } from "./dom.js";
import { SPEEDS, speedFor, fmtDuration, fmtClock, listenChapters, retrievalPrompts } from "../lecture/text.js";
import { progress, courseStats, exposure, playlist, playlistSeconds, playlistRemaining, PLAYLISTS, remainingSeconds, lectureStatus, lectureSeconds } from "../lecture/model.js";
import { misconceptionJournal } from "../engine/plan.js";

const KIND = { orientation: "Orientation", concept: "Lecture", review: "Exam review" };

async function context(app, id) {
  const entry = app.course(id);
  if (!entry) return { error: h("div", { class: "card" }, h("h1", {}, "Unknown course"), h("p", {}, h("a", { href: "#/library" }, "Open the course library"))) };
  if (entry.kind !== "engine") return { error: h("div", { class: "card" }, h("h1", {}, `${entry.code} · Lectures`), h("p", {}, entry.kind === "legacy" ? "This archived course is the original study guide and has no lectures." : "This course is planned. No lecture content exists yet."), h("p", {}, h("a", { href: "#/library" }, "Back to the library"))) };
  const cat = await app.lectures(id);
  if (!cat) return { error: h("div", { class: "card" }, h("h1", {}, `${entry.code} · Lectures`), h("p", {}, "No lecture content has been added for this course yet. Lecture Mode turns on automatically once a lecture collection is registered in the course manifest."), h("p", {}, h("a", { href: `#/c/${id}` }, "Back to the dashboard"))) };
  const mod = await app.module(id);
  const data = app.data(id);
  const prog = progress(cat, data.listening);
  return { entry, cat, mod, data, prog };
}

// Live-updating helper: re-runs `fn` on player changes until `node` leaves the page.
function live(app, node, fn, types) {
  const un = app.player.subscribe((s, type) => {
    if (!node.isConnected) { un(); return; }
    if (types && !types.includes(type)) return;
    fn(s, type);
  });
  fn(app.player.state, "init");
  return node;
}

function speedPicker(app, onChange) {
  const cur = app.player.settings().rate;
  const wrap = h("div", { class: "lec-speeds", role: "group", "aria-label": "Playback speed" });
  for (const s of SPEEDS) {
    wrap.append(h("button", { type: "button", class: `btn small${s.rate === cur ? " primary" : ""}`, "aria-pressed": String(s.rate === cur),
      onclick: () => { app.player.setRate(s.rate); announce(`Speed ${s.rate}× · ${s.wpm} words per minute`); onChange ? onChange() : app.refresh(); } },
      `${s.rate}× · ${s.wpm} WPM`));
  }
  return wrap;
}

const STATUS_LABEL = { done: "Completed", part: "In progress", none: "Not started" };
function statusOf(p) { const st = lectureStatus(p); return [st, STATUS_LABEL[st]]; }
const ICON = { done: "✓", part: "◐", none: "○" };

function startQueue(app, id, cat, ids, index, playlistInfo, from = "resume") {
  if (!ids.length) { toast("Nothing to play in this playlist yet."); return; }
  app.player.start({ courseId: id, cat, ids, index, playlist: playlistInfo, from });
}

// ------------------------------------------------------------------ shared: status and position
// Status of a lecture for the learner. "now" = loaded in the player (playing or paused there).
const LABEL = { now: "Now playing", done: "Completed", part: "In progress", none: "Not started" };
const ICON2 = { now: "▶", done: "✓", part: "◐", none: "○" };
function isLoaded(app, id, lecId) { const s = app.player.state; return s.loaded && s.courseId === id && s.lecture.id === lecId && !s.ended; }
function lecStatus(app, id, p, lec) {
  if (isLoaded(app, id, lec.id)) return ["now", app.player.state.playing ? "Now playing" : "Paused here"];
  return statusOf(p);
}
function chapterStatus(app, id, p, lec, i) {
  const s = app.player.state;
  if (isLoaded(app, id, lec.id) && s.ch === i) return "now";
  if (p?.complete || p?.heard.has(i)) return "done";
  const r = p?.resume;
  if (r && r.ch === i && (r.t || 0) > 5) return "part";
  return "none";
}
// Where a lecture stands: the live player position if it is loaded, otherwise its saved resume point.
// Times are in recording seconds at 1×; divide by the speed to show listening time.
function placeOf(app, id, cat, lec) {
  const durs = listenChapters(lec).map((_, i) => app.player.chapterSeconds(lec, i, cat));
  let ch = 0, t = 0, live = false, saved = false;
  if (isLoaded(app, id, lec.id)) { const s = app.player.state; ch = s.ch; t = s.chapterT || 0; live = true; }
  else { const r = app.player.positionOf(id, lec.id); if (r && r.ch < durs.length) { ch = r.ch; t = r.t || 0; saved = r.ch > 0 || t > 0; } }
  const before = durs.slice(0, ch).reduce((a, b) => a + b, 0), total = durs.reduce((a, b) => a + b, 0);
  return { ch, t, live, saved, durs, chDur: durs[ch] || 0, elapsed: before + t, total, frac: total ? Math.min(1, (before + t) / total) : 0 };
}
// Run fn once the node is in the document (pages are built before they are attached).
function whenConnected(node, fn, tries = 120) { if (node.isConnected) { fn(); return; } if (tries > 0) requestAnimationFrame(() => whenConnected(node, fn, tries - 1)); }
const moduleOf = (cat, lec) => cat.modules.find(m => m.id === lec.module);

// ------------------------------------------------------------------ shared: course tree
// Module > lecture > chapter, collapsible. One tap plays a lecture (from its saved place) or a chapter.
// Status marks: ▶ now playing, ✓ completed, ◐ in progress, ○ not started (text labels for screen readers).
function courseTree(app, id, cat) {
  const base = `#/c/${id}`;
  const allIds = playlist(cat, "course");
  const box = h("div", { class: "lec-tree", id: "lecTree" });
  const list = h("ol", { class: "lec-mods", id: "lecList", "aria-label": "Course playlist" });
  box.append(list);
  const rows = new Map(), mods = new Map();
  const playLecture = lec => {
    if (isLoaded(app, id, lec.id)) { app.player.toggle(); return; }
    startQueue(app, id, cat, allIds, allIds.indexOf(lec.id), { mode: "course", key: "" }, "resume");
  };
  const playChapter = (lec, i) => {
    if (isLoaded(app, id, lec.id)) { const s = app.player.state; if (s.ch === i) { if (!s.playing) app.player.play(); } else app.player.gotoChapter(i); return; }
    const saved = app.player.positionOf(id, lec.id);
    startQueue(app, id, cat, allIds, allIds.indexOf(lec.id), { mode: "course", key: "" }, saved && saved.ch === i ? "resume" : { ch: i, t: 0, seg: 0 });
  };
  const setOpen = (lid, open) => {
    const R = rows.get(lid); if (!R) return;
    R.chList.hidden = !open; R.toggle.setAttribute("aria-expanded", String(open)); R.toggle.textContent = open ? "▴" : "▾"; R.li.classList.toggle("open", open);
  };
  for (const m of cat.modules) {
    const ls = cat.lectures.filter(l => l.module === m.id);
    if (!ls.length) continue;
    const mark = h("span", { class: "lec-mark", "aria-hidden": "true" });
    const info = h("span", { class: "small muted lec-mod-info" });
    const bar = meter(0);
    const det = h("details", { class: "lec-mod-d" }, h("summary", {}, h("span", { class: "lec-mod-title" }, mark, h("span", {}, `${m.id} · ${m.title}`)), info, bar));
    const ol = h("ol", { class: "lec-lecs" });
    det.append(ol);
    const mli = h("li", { class: "lec-mod", "data-module": m.id }, det);
    list.append(mli);
    mods.set(m.id, { li: mli, det, mark, info, bar, ids: ls.map(l => l.id) });
    for (const l of ls) {
      const lmark = h("span", { class: "lec-mark", "aria-hidden": "true" });
      const label = h("span", { class: "lec-status-label" });
      const dur = h("span", { class: "lec-dur" });
      const hint = h("span", { class: "sr-only" });
      const main = h("button", { type: "button", class: "lec-rowplay", onclick: () => playLecture(l) }, lmark,
        h("span", { class: "lec-rowtext" }, h("span", { class: "lec-rowtitle" }, l.title), h("span", { class: "small muted lec-rowmeta" }, `${KIND[l.kind]} · `, dur, " · ", label, hint)));
      const chList = h("ol", { class: "lec-chlist", id: `chl-${l.id}`, hidden: true, "aria-label": `Chapters of ${l.title}` });
      const toggle = h("button", { type: "button", class: "lec-expand", "aria-expanded": "false", "aria-controls": `chl-${l.id}`, "aria-label": `Show chapters of ${l.title}`, onclick: () => setOpen(l.id, chList.hidden) }, "▾");
      const chRows = listenChapters(l).map((c, i) => {
        const cm = h("span", { class: "lec-mark", "aria-hidden": "true" });
        const cl = h("span", { class: "sr-only" });
        const cd = h("span", { class: "small muted lec-dur" });
        const b = h("button", { type: "button", class: "lec-chrow", "data-ch": String(i), onclick: () => playChapter(l, i) }, cm, h("span", { class: "lec-chname" }, `${i + 1}. ${c.title}`), cd, cl);
        chList.append(h("li", {}, b));
        return { b, cm, cl, cd };
      });
      const li = h("li", { class: "lec-row", "data-lec": l.id },
        h("div", { class: "lec-row-head" }, main, h("a", { class: "lec-open small", href: `${base}/lecture/${l.id}`, "aria-label": `Open ${l.title} (transcript)` }, "Open"), toggle), chList);
      ol.append(li);
      rows.set(l.id, { li, main, mark: lmark, label, dur, chList, toggle, chRows, hint });
    }
  }
  // Scroll inside the tree so the lecture row sits just under its module header (sticky) with its
  // chapters below; if the active chapter would still be hidden, centre it instead.
  const scrollToRow = (rowEl, chEl, det) => {
    whenConnected(box, () => {
      if (box.scrollHeight <= box.clientHeight + 2) return;
      const head = det.querySelector("summary").getBoundingClientRect().height;
      const b = box.getBoundingClientRect();
      let r = rowEl.getBoundingClientRect();
      box.scrollTop += r.top - b.top - head - 4;
      if (chEl) { const c = chEl.getBoundingClientRect(); if (c.bottom > b.bottom - 8) box.scrollTop += c.bottom - b.bottom + b.height / 3; }
    });
  };
  // Expand the module and lecture and bring the chapter into view inside the tree (the page does not jump).
  const reveal = (lid, ch) => {
    const R = rows.get(lid); if (!R) return;
    const l = cat.byId.get(lid);
    const det = mods.get(l.module).det;
    det.open = true;
    setOpen(lid, true);
    scrollToRow(R.li, R.chRows[ch]?.b, det);
  };
  const refresh = () => {
    const prog = progress(cat, app.data(id).listening);
    const rate = app.player.settings().rate;
    const s = app.player.state;
    for (const [lid, R] of rows) {
      const l = cat.byId.get(lid), p = prog.get(lid);
      const [st, lab] = lecStatus(app, id, p, l);
      R.li.dataset.status = st;
      R.mark.textContent = ICON2[st]; R.mark.className = `lec-mark ${st}`;
      R.label.textContent = lab;
      if (st === "now") R.li.setAttribute("aria-current", "true"); else R.li.removeAttribute("aria-current");
      const pl = placeOf(app, id, cat, l);
      R.dur.textContent = st === "now" || (st === "part" && pl.saved) ? `${fmtDuration((pl.total - pl.elapsed) / rate)} left` : fmtDuration(pl.total / rate);
      R.hint.textContent = ` (${st === "now" && s.playing ? "tap to pause" : st === "now" || st === "part" ? "tap to resume" : "tap to play"})`;
      R.chRows.forEach((c, i) => {
        const cs = chapterStatus(app, id, p, l, i);
        c.b.dataset.status = cs; c.cm.textContent = ICON2[cs]; c.cm.className = `lec-mark ${cs}`;
        c.cl.textContent = ` (${LABEL[cs]})`;
        if (cs === "now") c.b.setAttribute("aria-current", "true"); else c.b.removeAttribute("aria-current");
        c.cd.textContent = fmtClock(pl.durs[i] / rate);
      });
    }
    for (const [, M] of mods) {
      const sts = M.ids.map(x => rows.get(x).li.dataset.status);
      const done = sts.filter(x => x === "done").length;
      const ms = sts.includes("now") ? "now" : done === sts.length ? "done" : sts.some(x => x !== "none") ? "part" : "none";
      M.mark.textContent = ICON2[ms]; M.mark.className = `lec-mark ${ms}`;
      M.li.dataset.status = ms;
      const left = M.ids.reduce((a, x) => { const l = cat.byId.get(x); const pl = placeOf(app, id, cat, l); return a + (rows.get(x).li.dataset.status === "done" ? 0 : pl.total - pl.elapsed); }, 0);
      M.info.textContent = `${done}/${sts.length} done · ${fmtDuration(left / rate)} left${ms === "now" ? " · now playing" : ""}`;
      M.bar.firstChild.style.width = `${Math.round(done / sts.length * 100)}%`;
      M.bar.setAttribute("aria-label", `${done} of ${sts.length} lectures completed`);
    }
  };
  // Filters (hub only): hide non-matching lectures and empty modules; open modules that match.
  const filter = (match, active) => {
    let n = 0;
    for (const [lid, R] of rows) { const ok = match(cat.byId.get(lid), R.li.dataset.status); R.li.hidden = !ok; if (ok) n++; }
    for (const [, M] of mods) { const any = M.ids.some(x => !rows.get(x).li.hidden); M.li.hidden = !any; if (active && any) M.det.open = true; }
    return n;
  };
  refresh();
  // Follow the player: refresh marks on every change except time ticks; reveal a newly playing chapter.
  const keyOf = s => s.loaded && s.courseId === id && s.lecture ? `${s.lecture.id}|${s.ch}` : "";
  let lastKey = keyOf(app.player.state), seen = false;
  const un = app.player.subscribe((s, type) => {
    if (box.isConnected) seen = true; else if (seen) { un(); return; }
    if (type === "time") return;
    refresh();
    const key = keyOf(s);
    if (key && key !== lastKey) reveal(s.lecture.id, s.ch);
    lastKey = key;
  });
  return { node: box, reveal, refresh, filter, rows, setOpen };
}
// Lecture to bring into view: the one loaded in the player, else the saved "continue" lecture.
function activePlace(app, id, cat) {
  const s = app.player.state;
  if (s.loaded && s.courseId === id && cat.byId.has(s.lecture.id)) return { lecId: s.lecture.id, ch: s.ch };
  const pos = app.data(id).listening.pos;
  if (pos && cat.byId.has(pos.lecId)) return { lecId: pos.lecId, ch: pos.ch || 0 };
  return null;
}

// ------------------------------------------------------------------ shared: progress block
// Two separate indicators: the current lecture and the whole course.
function progressBlock(app, id, cat) {
  const lecBar = meter(0), courseBar = meter(0, "gold");
  const lecText = h("span", { class: "small" }), courseText = h("span", { class: "small" });
  const node = h("div", { class: "lec-progress" },
    h("div", { class: "lec-prog-row", id: "lecProg" }, h("div", { class: "spread" }, h("span", { class: "small muted" }, "This lecture"), lecText), lecBar),
    h("div", { class: "lec-prog-row", id: "courseProg" }, h("div", { class: "spread" }, h("span", { class: "small muted" }, "Course"), courseText), courseBar));
  let stats = null;
  const update = (lec, type) => {
    const rate = app.player.settings().rate;
    if (lec) {
      const pl = placeOf(app, id, cat, lec);
      lecBar.firstChild.style.width = `${Math.round(pl.frac * 1000) / 10}%`; lecBar.setAttribute("aria-label", `This lecture ${Math.round(pl.frac * 100)} percent`);
      lecText.textContent = `${Math.round(pl.frac * 100)}% · ${fmtDuration((pl.total - pl.elapsed) / rate)} left`;
    }
    if (!stats || type !== "time" || (lec && app.player.state.loaded && app.player.state.lecture?.id === lec.id)) {
      const prog = progress(cat, app.data(id).listening);
      const ps = app.player.state;
      stats = courseStats(cat, prog, rate, ps.loaded && ps.courseId === id && !ps.ended ? { lecId: ps.lecture.id, ch: ps.ch, t: ps.chapterT } : null);
      courseBar.firstChild.style.width = `${Math.round(stats.completion * 1000) / 10}%`; courseBar.setAttribute("aria-label", `Course ${Math.round(stats.completion * 100)} percent of lectures completed`);
      courseText.textContent = `${stats.done} of ${stats.lectures} lectures · ${fmtDuration(stats.remaining)} left`;
    }
  };
  return { node, update };
}

// ------------------------------------------------------------------ hub
export async function lectureHub(app, id) {
  const c = await context(app, id);
  if (c.error) return c.error;
  const { entry, cat, mod, data, prog } = c;
  const rate = app.player.settings().rate;
  const sp = speedFor(rate);
  const stats = courseStats(cat, prog, rate);
  const base = `#/c/${id}`;
  const d = app.derive(id, mod);
  const journal = misconceptionJournal({ attempts: data.attempts, resolvedIds: data.journalResolved });
  const ctx = { progress: prog, ranked: d.ranked, journal };
  const allIds = playlist(cat, "course");

  // ---- continue listening (the main action; live) ----
  const eyebrow = h("div", { class: "eyebrow" });
  const modLine = h("div", { class: "lec-cont-mod small" });
  const title = h("h2", { id: "cont-h" });
  const chLine = h("p", { class: "lec-cont-ch" });
  const timeLine = h("p", { class: "lec-cont-time small" });
  const prg = progressBlock(app, id, cat);
  const mainBtn = h("button", { class: "btn primary big lec-cont-btn", type: "button", id: "lecContinue" });
  const openLink = h("a", { class: "btn" }, "Open lecture");
  const cont = h("section", { class: "card hero lec-continue", "aria-labelledby": "cont-h" }, eyebrow, modLine, title, chLine, timeLine, h("div", { class: "actions" }, mainBtn, openLink), prg.node);
  const target = () => {
    const s = app.player.state;
    if (s.loaded && s.courseId === id) return { lec: s.lecture, live: true };
    const pos = app.data(id).listening.pos;
    const lec = pos && cat.byId.get(pos.lecId);
    return lec ? { lec, live: false, pos } : null;
  };
  mainBtn.onclick = () => {
    const tg = target();
    if (tg?.live && !app.player.state.ended) { app.player.toggle(); return; }
    if (tg?.live && app.player.state.ended) { app.player.play(); return; }
    if (tg) {
      const ids = tg.pos.playlist?.ids?.filter(x => cat.byId.has(x)) || allIds;
      startQueue(app, id, cat, ids.includes(tg.lec.id) ? ids : allIds, Math.max(0, (ids.includes(tg.lec.id) ? ids : allIds).indexOf(tg.lec.id)), tg.pos.playlist ? { mode: tg.pos.playlist.mode, key: tg.pos.playlist.key } : { mode: "course", key: "" }, "resume");
    } else startQueue(app, id, cat, allIds, 0, { mode: "course", key: "" }, null);
  };
  const fillContinue = (s, type) => {
    const r = app.player.settings().rate;
    const tg = target();
    if (!tg) {
      eyebrow.textContent = "Start listening"; modLine.textContent = `${cat.modules.length} modules · ${cat.lectures.length} lectures`;
      title.textContent = "The whole course, in order";
      chLine.textContent = `${fmtDuration(stats.total)} at ${speedFor(r).rate}× (${speedFor(r).wpm} WPM). Lectures play one after another and your place is saved automatically.`;
      timeLine.textContent = ""; mainBtn.textContent = "▶ Start the course"; openLink.hidden = true;
      prg.update(null, type); return;
    }
    const { lec } = tg;
    const pl = placeOf(app, id, cat, lec);
    const chs = listenChapters(lec);
    const m = moduleOf(cat, lec);
    const playing = tg.live && s.playing;
    eyebrow.textContent = playing ? "Now playing" : "Continue listening";
    modLine.textContent = `${lec.module} · ${m?.title || ""}`;
    title.textContent = lec.title;
    chLine.textContent = `Chapter ${pl.ch + 1} of ${chs.length}: ${chs[pl.ch]?.title || ""}`;
    timeLine.textContent = `${pl.elapsed > 0 ? `At ${fmtClock(pl.t / r)} of ${fmtClock(pl.chDur / r)} in this chapter` : "From the beginning"} · ${fmtDuration((pl.total - pl.elapsed) / r)} left in the lecture at ${speedFor(r).rate}×`;
    mainBtn.textContent = playing ? "❚❚ Pause" : tg.live && s.ended ? "▶ Play next" : pl.elapsed > 0 ? `▶ Resume at ${fmtClock(pl.t / r)}` : "▶ Play";
    mainBtn.setAttribute("aria-label", playing ? "Pause" : `${pl.elapsed > 0 ? "Resume" : "Play"} ${lec.title}, chapter ${pl.ch + 1}`);
    openLink.hidden = false; openLink.href = `${base}/lecture/${lec.id}`;
    prg.update(lec, type);
  };

  // ---- course playlist tree, with search and filters ----
  const tree = courseTree(app, id, cat);
  const q = h("input", { type: "search", id: "lecSearch", placeholder: "Search titles, objectives and transcripts", "aria-label": "Search lectures" });
  const fStatus = h("select", { "aria-label": "Filter by status" }, h("option", { value: "" }, "All lectures"), h("option", { value: "none" }, "Not started"), h("option", { value: "part" }, "In progress"), h("option", { value: "done" }, "Completed"));
  const fKind = h("select", { "aria-label": "Filter by type" }, h("option", { value: "" }, "All types"), h("option", { value: "concept" }, "Lectures"), h("option", { value: "review" }, "Exam reviews"), h("option", { value: "orientation" }, "Orientation"));
  const count = h("p", { class: "small muted", "aria-live": "polite" });
  const text = l => [l.title, ...l.objectives, ...l.chapters.flatMap(c => c.title), ...l.chapters.flatMap(c => c.blocks.map(b => typeof b === "string" ? b : (b.prompt ? `${b.prompt} ${b.answer}` : b.code || "")))].join(" ").toLowerCase();
  const applyFilter = () => {
    const words = q.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const active = !!(words.length || fStatus.value || fKind.value);
    const n = tree.filter((l, st) => (!fStatus.value || st === fStatus.value || (fStatus.value === "part" && st === "now")) && (!fKind.value || l.kind === fKind.value) && words.every(w => text(l).includes(w)), active);
    count.textContent = active ? `${n} of ${cat.lectures.length} lectures match` : `${cat.lectures.length} lectures in ${cat.modules.length} modules`;
  };
  [q, fStatus, fKind].forEach(el => el.addEventListener("input", applyFilter));
  applyFilter();
  const act = activePlace(app, id, cat);
  if (act) tree.reveal(act.lecId, act.ch);
  else { const first = tree.node.querySelector("details.lec-mod-d"); if (first) first.open = true; } // nothing played yet: show where the course starts
  const expandAll = open => { tree.node.querySelectorAll("details.lec-mod-d").forEach(dd => { dd.open = open; }); if (!open) for (const lid of tree.rows.keys()) tree.setOpen(lid, false); };

  // ---- playlists ----
  const moduleSel = h("select", { id: "lecModule", "aria-label": "Module" }, ...cat.modules.map(m => h("option", { value: m.id }, `${m.id} · ${m.title}`)));
  const conceptBoxes = mod.course.concepts.filter(cc => cat.lectures.some(l => l.kind === "concept" && l.concepts.includes(cc.id)))
    .map(cc => h("label", { class: "lec-check" }, h("input", { type: "checkbox", value: cc.id }), ` ${cc.title}`));
  const plCard = pl => {
    const extra = pl.mode === "module" ? h("div", { class: "stack" }, h("label", { class: "field" }, h("span", { class: "small muted" }, "Module"), moduleSel),
      h("details", {}, h("summary", {}, "Or pick concepts"), h("div", { class: "lec-checks" }, ...conceptBoxes))) : null;
    const idsFor = () => {
      if (pl.mode !== "module") return playlist(cat, pl.mode, ctx);
      const picked = conceptBoxes.map(l => l.querySelector("input")).filter(i => i.checked).map(i => i.value);
      return picked.length ? playlist(cat, "module", { concepts: picked }) : playlist(cat, "module", { module: moduleSel.value });
    };
    const info = h("p", { class: "small muted" });
    const refreshInfo = () => { const ids = idsFor(); info.textContent = ids.length ? `${ids.length} lecture(s) · ${fmtDuration(playlistSeconds(cat, ids, rate))} at ${sp.rate}× (${sp.wpm} WPM) · ${fmtDuration(playlistRemaining(cat, ids, prog, rate))} left` : (pl.mode === "misconceptions" ? "No open misconceptions yet. Answer some practice questions first." : "Nothing to play yet."); };
    refreshInfo();
    if (pl.mode === "module") { moduleSel.addEventListener("change", refreshInfo); conceptBoxes.forEach(l => l.querySelector("input").addEventListener("change", refreshInfo)); }
    return h("div", { class: "card lec-pl", "data-mode": pl.mode },
      h("h3", {}, pl.label), h("p", { class: "small" }, pl.desc), extra, info,
      h("button", { class: "btn primary", type: "button", onclick: () => startQueue(app, id, cat, idsFor(), 0, { mode: pl.mode, key: pl.mode === "module" ? moduleSel.value : "" }, null) }, `▶ Play ${pl.label.toLowerCase()}`));
  };

  // ---- listening history: one row per lecture per day, newest first ----
  const hist = new Map();
  for (const e of data.listening.events) {
    if (!cat.byId.has(e.lecId)) continue;
    const k = `${e.day}|${e.lecId}`;
    const r = hist.get(k) || { day: e.day, lecId: e.lecId, ts: 0, chapters: new Set(), complete: false };
    if (e.kind === "chapter") r.chapters.add(e.ch); else r.complete = true;
    r.ts = Math.max(r.ts, e.ts);
    hist.set(k, r);
  }
  const histRows = [...hist.values()].sort((a, b) => b.ts - a.ts).slice(0, 10);

  // ---- recommendations ----
  const recs = playlist(cat, "personal", { ...ctx, limit: 3 }).map(lid => cat.byId.get(lid));

  const page = h("div", { class: "stack" },
    h("div", {}, h("div", { class: "eyebrow" }, `${entry.code} · Lecture Mode`), h("h1", {}, "Lectures")),
    cont,
    h("div", { class: "spread lec-speedrow" }, h("span", { class: "small muted" }, "Speed (applies everywhere, and keeps your place)"), speedPicker(app)),
    h("section", { class: "card lec-tree-card", "aria-labelledby": "all-h" },
      h("div", { class: "spread" }, h("h2", { id: "all-h" }, "Course playlist"),
        h("div", { class: "row" }, h("button", { type: "button", class: "btn small", onclick: () => expandAll(true) }, "Expand all"), h("button", { type: "button", class: "btn small", onclick: () => expandAll(false) }, "Collapse all"))),
      h("p", { class: "small muted" }, "Tap a lecture to play it from where you left off, or tap ▾ to see its chapters and jump straight to one. ▶ now playing · ✓ completed · ◐ in progress · ○ not started."),
      h("div", { class: "row lec-filters" }, q, fStatus, fKind), count, tree.node),
    h("section", { class: "grid cols-4", "aria-label": "Listening progress" },
      h("div", { class: "card stat" }, h("div", { class: "k" }, "Course length"), h("div", { class: "v" }, fmtDuration(stats.total)), h("div", { class: "s" }, `at ${sp.rate}× · ${stats.words.toLocaleString()} words`)),
      h("div", { class: "card stat" }, h("div", { class: "k" }, "Completed"), h("div", { class: "v" }, `${stats.done}/${stats.lectures}`), meter(stats.completion), h("div", { class: "s" }, `${pct(stats.completion)} of lectures`)),
      h("div", { class: "card stat" }, h("div", { class: "k" }, "Remaining"), h("div", { class: "v" }, fmtDuration(stats.remaining)), h("div", { class: "s" }, `at ${sp.rate}× (${sp.wpm} WPM)`)),
      h("div", { class: "card stat" }, h("div", { class: "k" }, "Heard"), h("div", { class: "v" }, pct(stats.heardShare)), meter(stats.heardShare, "gold"), h("div", { class: "s" }, "exposure, not mastery"))),
    h("p", { class: "small muted" }, "Listening is tracked as exposure. It earns a little XP but never counts toward mastery or readiness; only practice answers do. ", h("a", { href: "#/method" }, "Why")),
    recs.length ? h("section", { class: "card", "aria-labelledby": "rec-h" }, h("h2", { id: "rec-h" }, "Recommended for you"),
      h("ol", { class: "list" }, ...recs.map(l => h("li", { class: "spread" }, h("div", {}, h("a", { href: `${base}/lecture/${l.id}` }, l.title), h("div", { class: "small muted" }, `${fmtDuration(lectureSeconds(cat, l, rate))} · ${l.concepts.map(cid => d.states[cid]?.status || "").filter(Boolean).join(", ")}`)),
        h("button", { class: "btn small", type: "button", "aria-label": `Play ${l.title}`, onclick: () => { const ids = playlist(cat, "personal", ctx); startQueue(app, id, cat, ids, Math.max(0, ids.indexOf(l.id)), { mode: "personal", key: "" }, "resume"); } }, "▶"))))) : null,
    h("section", { "aria-labelledby": "pl-h" }, h("h2", { id: "pl-h" }, "Playlists"), h("div", { class: "grid cols-3 lec-pls" }, ...PLAYLISTS.map(plCard))),
    h("section", { class: "card", "aria-labelledby": "hist-h", id: "lecHistory" }, h("h2", { id: "hist-h" }, "Listening history"),
      histRows.length ? h("ol", { class: "list" }, ...histRows.map(r => h("li", { class: "spread" },
        h("a", { href: `${base}/lecture/${r.lecId}` }, cat.byId.get(r.lecId).title),
        h("span", { class: "small muted" }, `${fmtDate(r.ts)} · ${r.chapters.size} chapter(s) heard${r.complete ? " · completed" : ""}`))))
        : h("p", { class: "small muted" }, "Nothing yet. Chapters you listen to (at least 60% of each) appear here.")),
    listenSettings(app, cat));
  return live(app, page, fillContinue);
}

// ------------------------------------------------------------------ settings panel
function listenSettings(app, cat) {
  const s = app.player.settings();
  const voices = app.player.voices();
  const audioCount = cat.audio ? Object.keys(cat.audio.lectures || {}).length : 0;
  const voiceSel = h("select", { id: "lecVoice", "aria-label": "Device voice", onchange: e => app.player.setVoice(e.target.value) },
    h("option", { value: "" }, "Default device voice"), ...voices.map(v => h("option", { value: v.voiceURI, selected: v.voiceURI === s.voiceURI }, `${v.name} (${v.lang})`)));
  return h("details", { class: "card", id: "lecSettings" }, h("summary", {}, h("strong", {}, "Listening settings")),
    h("div", { class: "stack" },
      h("fieldset", {}, h("legend", {}, "Voice source"),
        h("label", {}, h("input", { type: "radio", name: "lecEngine", value: "auto", checked: s.engine !== "speech", onchange: () => app.player.setEngine("auto") }), " Recorded audio when available (recommended for iPhone, Bluetooth and car audio)"),
        h("label", {}, h("input", { type: "radio", name: "lecEngine", value: "speech", checked: s.engine === "speech", onchange: () => app.player.setEngine("speech") }), " Device voice (speech synthesis; lets you choose a voice, usually stops when the screen locks)")),
      h("p", { class: "small muted" }, audioCount ? `Recorded audio: ${audioCount} of ${cat.lectures.length} lectures, generated offline with an open-source voice and measured at 150 WPM at 1×.` : "No recorded audio is available; the device voice is used."),
      app.player.hasSpeech ? h("label", { class: "field" }, h("span", { class: "small muted" }, "Device voice (used when the device voice is selected, or when a chapter has no recording)"), voiceSel) : h("p", { class: "small muted" }, "This browser has no speech synthesis."),
      h("label", { class: "field" }, h("span", { class: "small muted" }, "Extra thinking pause after quick-check questions"),
        h("select", { id: "lecThink", onchange: e => app.player.setThinkPause(e.target.value) }, ...[[0, "Off (a 2-second gap is built in)"], [5, "5 more seconds"], [10, "10 more seconds"]].map(([v, l]) => h("option", { value: v, selected: s.thinkPause === v }, l)))),
      h("label", {}, h("input", { type: "checkbox", id: "lecAuto", checked: s.autoAdvance, onchange: e => app.player.setAutoAdvance(e.target.checked) }), " Play the next lecture automatically"),
      h("p", { class: "small muted" }, "Speed, voice and these settings are saved in this browser and apply to every course. Extra thinking pauses use a timer, which a locked phone may delay.")));
}

// ------------------------------------------------------------------ lecture page
export async function lecturePage(app, id, lecId) {
  const c = await context(app, id);
  if (c.error) return c.error;
  const { entry, cat, mod, prog } = c;
  const lec = cat.byId.get(lecId);
  if (!lec) return h("div", { class: "card" }, h("h1", {}, "Lecture not found"), h("p", {}, h("a", { href: `#/c/${id}/lectures` }, "All lectures")));
  const base = `#/c/${id}`;
  const p = prog.get(lec.id);
  const [st, stLabel] = statusOf(p);
  const chs = listenChapters(lec);
  const conceptTitle = cid => mod.course.concepts.find(x => x.id === cid)?.title || cid;
  const allIds = playlist(cat, "course");
  const isMine = s => s.loaded && s.courseId === id && s.lecture?.id === lec.id;
  const am = cat.audio?.lectures?.[lec.id];
  // Start this lecture (in course order) unless it is already in the player.
  const startHere = from => startQueue(app, id, cat, allIds, allIds.indexOf(lec.id), { mode: "course", key: "" }, from);

  // ---- controls (live) ----
  const btn = (label, aria, fn, cls = "") => h("button", { type: "button", class: `btn lec-ctl ${cls}`, "aria-label": aria, title: aria, onclick: fn }, label);
  const ifMine = (fn, from = "resume") => () => { if (isMine(app.player.state)) fn(); else startHere(from); };
  const playBtn = btn("▶ Play", "Play", () => { const s = app.player.state; if (isMine(s)) app.player.toggle(); else startHere("resume"); }, "primary big");
  // Draggable chapter scrubber (native range input: works with touch, mouse and keyboard).
  const seek = h("input", { type: "range", id: "lecSeek", class: "lec-seek", min: "0", max: "1", step: "0.1", value: "0", "aria-label": "Position in chapter" });
  const elapsedEl = h("span", { class: "lec-el" }, "0:00");
  const remainEl = h("span", { class: "lec-rem" }, "-0:00");
  const chLabel = h("div", { class: "lec-chlabel" });
  const wpm = h("div", { class: "lec-wpm small muted" });
  const status = h("p", { class: "small lec-status", role: "status" });
  let dragging = false;
  const shownPlace = () => placeOf(app, id, cat, lec);
  const showSeekLabels = (t, dur) => {
    const r = app.player.settings().rate;
    elapsedEl.textContent = fmtClock(t / r); remainEl.textContent = `-${fmtClock(Math.max(0, dur - t) / r)}`;
    seek.setAttribute("aria-valuetext", `${fmtClock(t / r)} of ${fmtClock(dur / r)}`);
  };
  const startDrag = () => { dragging = true; };
  seek.addEventListener("pointerdown", startDrag); seek.addEventListener("touchstart", startDrag, { passive: true }); seek.addEventListener("keydown", startDrag);
  seek.addEventListener("input", () => { dragging = true; showSeekLabels(Number(seek.value), Number(seek.max)); });
  seek.addEventListener("change", () => {
    const t = Number(seek.value);
    dragging = false;
    const s = app.player.state;
    if (isMine(s)) app.player.seekTo(t);
    else startHere({ ch: shownPlace().ch, t, seg: 0 });
  });
  const controls = h("section", { class: "card lec-player", "aria-label": "Player" },
    chLabel,
    h("div", { class: "lec-seekwrap" }, seek, h("div", { class: "spread small lec-times" }, elapsedEl, remainEl)),
    h("div", { class: "lec-ctls" },
      btn("⏮", "Previous chapter", ifMine(() => app.player.prevChapter())),
      btn("↺15", "Back 15 seconds", ifMine(() => app.player.skip(-15))),
      playBtn,
      btn("30↻", "Forward 30 seconds", ifMine(() => app.player.skip(30))),
      btn("⏭", "Next chapter", ifMine(() => app.player.nextChapter()))),
    status,
    h("div", { class: "lec-ctls2" },
      h("button", { type: "button", class: "btn small", id: "lecPrevLec", onclick: () => { const s = app.player.state; if (isMine(s)) app.player.prevLecture(); else { const i = allIds.indexOf(lec.id); if (i > 0) location.hash = `${base}/lecture/${allIds[i - 1]}`; } } }, "⏮ Previous lecture"),
      h("button", { type: "button", class: "btn small", id: "lecSkipLec", title: "Skip to the next lecture. This lecture is not marked as heard; your place in it is kept.", onclick: () => { const s = app.player.state; if (isMine(s)) app.player.nextLecture(); else { const i = allIds.indexOf(lec.id); if (i + 1 < allIds.length) startQueue(app, id, cat, allIds, i + 1, { mode: "course", key: "" }, "resume"); } } }, "Skip lecture ⏭"),
      h("button", { type: "button", class: "btn small", onclick: () => { const s = app.player.state; if (isMine(s)) app.player.restart(); else startHere(null); } }, "Restart lecture")),
    h("div", { class: "spread" }, speedPicker(app, () => {}), wpm));
  const prg = progressBlock(app, id, cat);
  controls.append(prg.node);

  // ---- chapters and the course playlist (replaces the separate chapter list) ----
  const tree = courseTree(app, id, cat);
  const pl0 = shownPlace();
  tree.reveal(lec.id, pl0.ch);
  const drawer = h("details", { class: "card lec-drawer", id: "lecDrawer", open: true },
    h("summary", {}, h("strong", {}, "Chapters and course playlist"), h("span", { class: "small muted" }, " · tap to jump")), tree.node);

  // ---- transcript ----
  const follow = h("input", { type: "checkbox", id: "lecFollow", checked: true });
  const transcript = h("div", { class: "lec-transcript", id: "transcript" },
    ...chs.map((ch, ci) => h("section", { "data-ch": String(ci), "aria-labelledby": `tch-${ci}` },
      h("h3", { id: `tch-${ci}` }, `${ci + 1}. ${ch.title}`),
      ...ch.blocks.map((b, bi) => {
        if (typeof b === "string") return h(ch.summary && bi > 0 ? "li" : "p", { "data-ch": String(ci), "data-para": String(bi) }, b);
        if (b.prompt) return h("div", { class: "lec-prompt", "data-ch": String(ci), "data-para": String(bi) },
          h("p", {}, h("strong", {}, "Quick check: "), b.prompt), h("details", {}, h("summary", {}, "Answer"), h("p", {}, b.answer)));
        if (b.code) return h("pre", { class: "lec-code", tabindex: "0", "aria-label": "Code shown in the transcript only (not read aloud)" }, h("code", {}, b.code));
        return null;
      }))));
  transcript.querySelectorAll("section").forEach(sec => { const lis = sec.querySelectorAll(":scope > li"); if (lis.length) { const ul = h("ul", {}); lis[0].before(ul); lis.forEach(li => ul.append(li)); } });

  let lastMark = null;
  const m = moduleOf(cat, lec);
  // SB25-11: the step from listening to recall. A few closed-book questions on this lecture's concepts,
  // weakest first, skipping what practice already shows you know.
  const checkCta = h("div", { class: "actions" }, h("a", { class: "btn primary", href: `${base}/session/lecture/${lec.id}` }, "Lecture check · 3–5 questions"));
  const page = h("div", { class: "stack" },
    h("p", { class: "small" }, h("a", { href: `${base}/lectures` }, "← All lectures")),
    h("div", {}, h("div", { class: "eyebrow" }, `${entry.code} · ${lec.module} ${m ? `· ${m.title}` : ""} · ${KIND[lec.kind]}`), h("h1", {}, lec.title)),
    h("p", { class: "small muted" }, `${lec.words.toLocaleString()} words · ${SPEEDS.map(s => `${fmtDuration(lectureSeconds(cat, lec, s.rate))} at ${s.rate}×`).join(" · ")} · difficulty ${lec.difficulty}/3 · `, h("span", { class: `lec-mark ${st}` }, `${ICON[st]} ${stLabel}`),
      am ? ` · recorded audio, measured ${Math.round(am.chapters.reduce((a, c) => a + c.words, 0) / am.chapters.reduce((a, c) => a + c.duration, 0) * 600) / 10} WPM at 1×` : " · device voice only"),
    controls,
    drawer,
    h("div", { class: "grid cols-2" },
      h("section", { class: "card" }, h("h2", {}, "Objectives"), h("ul", {}, ...lec.objectives.map(o => h("li", {}, o))),
        lec.prerequisites.length ? h("p", { class: "small" }, "Builds on: ", ...lec.prerequisites.flatMap((cid, i) => [i ? ", " : "", h("a", { href: `${base}/concept/${cid}` }, conceptTitle(cid))])) : null,
        h("p", { class: "small muted" }, "Sources: ", lec.sources.map(s => mod.course.sources[s]?.title || s).join(" · "))),
      h("section", { class: "card" }, h("h2", {}, "After listening"),
        h("p", {}, "A short quiz right after listening, and again in a few days, does more than replaying the lecture."),
        lec.concepts.length ? checkCta : null,
        lec.concepts.length ? h("p", { class: "small muted" }, "Or practice one concept: ", ...lec.concepts.flatMap((cid, i) => [i ? " · " : "", h("a", { href: `${base}/session/focus/${cid}` }, conceptTitle(cid))])) : h("a", { class: "btn", href: `${base}/session/quick` }, "Quick mission · 5 questions"),
        h("p", { class: "small muted" }, `${retrievalPrompts(lec).length} quick-check question(s) inside this lecture. Listening counts as exposure only; quizzes produce the evidence that counts toward mastery.`))),
    h("section", { class: "card" }, h("div", { class: "spread" }, h("h2", {}, "Transcript"), h("label", { class: "small" }, follow, " Follow along")), transcript));

  return live(app, page, (s, type) => {
    const mine = isMine(s);
    const r = app.player.settings().rate;
    const pl = shownPlace();
    playBtn.textContent = mine && s.playing ? "❚❚ Pause" : pl.elapsed > 0 ? "▶ Resume" : "▶ Play";
    playBtn.setAttribute("aria-label", mine && s.playing ? "Pause" : pl.elapsed > 0 ? `Resume at ${fmtClock(pl.t / r)}` : "Play");
    chLabel.textContent = `Chapter ${pl.ch + 1} of ${chs.length}: ${chs[pl.ch]?.title || ""}`;
    if (!dragging) {
      seek.max = String(Math.max(1, Math.round(pl.chDur * 10) / 10));
      seek.value = String(Math.min(pl.t, pl.chDur));
      showSeekLabels(pl.t, pl.chDur);
    }
    const sp = speedFor(r);
    wpm.textContent = `${sp.rate}× · target ${sp.wpm} WPM${mine && s.measuredWpm ? ` · measured ${Math.round(s.measuredWpm)} WPM (${s.engine === "audio" ? "recording" : "device voice"})` : ""}`;
    status.textContent = mine ? (s.error || s.notice || (s.thinking ? "Thinking pause… answer in your head." : s.ended ? "Lecture finished." : "")) : (s.loaded && !s.ended ? `Now playing elsewhere: ${s.lecture.title}. Press play to switch to this lecture.` : pl.elapsed > 0 ? `Saved place: chapter ${pl.ch + 1}, ${fmtClock(pl.t / r)}.` : "");
    prg.update(lec, type);
    if (type === "complete" && mine) {
      toast(`Lecture completed · +XP (engagement only)`);
      if (lec.concepts.length) { checkCta.classList.add("pulse-once"); checkCta.querySelector("a").textContent = "Lecture check now · 3–5 questions"; announce("Lecture completed. A short lecture check is ready under After listening."); }
    }
    // highlight the spoken paragraph
    const key = mine ? `${s.ch}|${s.para}` : null;
    if (key !== lastMark) {
      lastMark = key;
      transcript.querySelectorAll(".speaking").forEach(n => { n.classList.remove("speaking"); n.removeAttribute("aria-current"); });
      if (mine) {
        const n = s.para >= 0 ? transcript.querySelector(`[data-ch="${s.ch}"][data-para="${s.para}"]`) : transcript.querySelector(`section[data-ch="${s.ch}"] h3`);
        if (n) { n.classList.add("speaking"); n.setAttribute("aria-current", "true"); if (follow.checked && s.playing && document.visibilityState === "visible") n.scrollIntoView({ block: "center", behavior: "smooth" }); }
      }
    }
  });
}

// ------------------------------------------------------------------ mini-player
// Persistent on every page except the open lecture's own page (which has the full player).
// Controls: previous chapter, back 15 s, play/pause, forward 30 s, next chapter.
export function mountMiniPlayer(app) {
  const root = $("#miniplayer");
  if (!root) return;
  const title = h("a", { class: "mp-title" });
  const sub = h("span", { class: "mp-sub small muted" });
  const b = (label, aria, fn, cls = "mp-btn") => h("button", { type: "button", class: `btn ${cls}`, "aria-label": aria, title: aria, onclick: fn }, label);
  const play = b("▶", "Play", () => app.player.toggle(), "primary mp-play");
  const bar = h("div", { class: "mp-bar", "aria-hidden": "true" }, h("span", {}));
  root.replaceChildren(bar, h("div", { class: "mp-inner" }, h("div", { class: "mp-text" }, title, sub),
    h("div", { class: "mp-ctls" },
      b("⏮", "Previous chapter", () => app.player.prevChapter()),
      b("↺15", "Back 15 seconds", () => app.player.skip(-15)),
      play,
      b("30↻", "Forward 30 seconds", () => app.player.skip(30)),
      b("⏭", "Next chapter", () => app.player.nextChapter()))));
  root.setAttribute("aria-label", "Lecture player");
  let last = null;
  const render = s => {
    last = s;
    const onOwnPage = s.loaded && location.hash.replace(/^#/, "") === `/c/${s.courseId}/lecture/${s.lecture.id}`;
    const show = s.loaded && !onOwnPage;
    root.hidden = !show;
    document.body.classList.toggle("has-mini", show);
    if (!show) return;
    const r = s.speed.rate;
    title.textContent = s.lecture.title;
    title.href = `#/c/${s.courseId}/lecture/${s.lecture.id}`;
    sub.textContent = `${s.lecture.module} · Ch ${s.ch + 1}/${s.chapters.length} · ${fmtClock((s.chapterT || 0) / r)} / ${fmtClock((s.chapterDuration || 0) / r)} · ${r}×${s.thinking ? " · thinking pause" : s.ended ? " · finished" : ""}`;
    play.textContent = s.playing ? "❚❚" : "▶";
    play.setAttribute("aria-label", s.playing ? "Pause" : "Play"); play.title = s.playing ? "Pause" : "Play";
    bar.firstChild.style.width = `${Math.round(s.progress * 1000) / 10}%`;
  };
  app.player.subscribe(render);
  window.addEventListener("hashchange", () => { if (last) render(app.player.state); });
}

// Reopening the app: load the last lecture at its saved place, paused, so one tap resumes it.
// (Browsers, iOS Safari included, do not allow audio to start without a tap.)
export async function restoreListening(app) {
  if (app.player.state.loaded) return false;
  const last = app.platform.lastListen;
  const ids = [last?.courseId, app.activeCourseId?.()].filter(Boolean);
  for (const cid of [...new Set(ids)]) {
    const entry = app.course(cid);
    if (!entry || entry.kind !== "engine") continue;
    let cat; try { cat = await app.lectures(cid); } catch { cat = null; }
    if (!cat) continue;
    const pos = app.data(cid).listening.pos;
    if (!pos || !cat.byId.has(pos.lecId)) continue;
    if (app.player.state.loaded) return false; // the learner started something meanwhile
    const plIds = pos.playlist?.ids?.filter(x => cat.byId.has(x));
    const queue = plIds && plIds.includes(pos.lecId) ? plIds : playlist(cat, "course");
    app.player.start({ courseId: cid, cat, ids: queue, index: queue.indexOf(pos.lecId), playlist: pos.playlist ? { mode: pos.playlist.mode, key: pos.playlist.key } : { mode: "course", key: "" }, from: "resume", autoplay: false });
    return true;
  }
  return false;
}

// Dashboard card: continue listening, or a pointer to Lecture Mode.
export async function listenCard(app, id) {
  let cat; try { cat = await app.lectures(id); } catch { return null; }
  if (!cat) return null;
  const data = app.data(id);
  const prog = progress(cat, data.listening);
  const rate = app.player.settings().rate;
  const stats = courseStats(cat, prog, rate);
  const pos = data.listening.pos && cat.byId.get(data.listening.pos.lecId);
  return h("section", { class: "card", "aria-labelledby": "lis-h" },
    h("div", { class: "spread" }, h("h2", { id: "lis-h" }, "Lectures"), h("a", { href: `#/c/${id}/lectures` }, "Lecture Mode")),
    pos ? h("p", {}, "Continue: ", h("a", { href: `#/c/${id}/lectures` }, pos.title), h("span", { class: "small muted" }, ` · chapter ${(data.listening.pos.ch || 0) + 1}${data.listening.pos.t ? `, at ${fmtClock(data.listening.pos.t / rate)}` : ""}`)) : h("p", {}, `${cat.lectures.length} audio lectures cover the whole course (${fmtDuration(stats.total)} at ${speedFor(rate).rate}×).`),
    meter(stats.completion),
    h("p", { class: "small muted" }, `${stats.done}/${stats.lectures} completed · ${fmtDuration(stats.remaining)} left · exposure only, separate from mastery`));
}

// Concept page line: has the learner heard this concept's lecture?
export async function conceptListenLine(app, id, cid) {
  let cat; try { cat = await app.lectures(id); } catch { return null; }
  if (!cat) return null;
  const l = cat.lectures.find(x => x.kind === "concept" && x.concepts.includes(cid));
  if (!l) return null;
  const ex = exposure(cat, progress(cat, app.data(id).listening))[cid];
  return h("p", { class: "small" }, ex?.conceptLecture ? "✓ Lecture heard (exposure only). " : "○ Lecture not yet heard. ", h("a", { href: `#/c/${id}/lecture/${l.id}` }, `Listen: ${l.title}`), ` · ${fmtDuration(lectureSeconds(cat, l, app.player.settings().rate))}`);
}
