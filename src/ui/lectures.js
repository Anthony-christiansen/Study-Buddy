// Lecture Mode pages: the lecture hub (playlists, progress, search), a lecture page (controls,
// chapters, transcript with the spoken paragraph highlighted) and the persistent mini-player.
// Views only render and subscribe; playback lives in src/lecture/player.js.
import { h, $, meter, toast, announce, pct, fmtDate } from "./dom.js";
import { SPEEDS, speedFor, secondsFor, fmtDuration, fmtClock, listenChapters, retrievalPrompts } from "../lecture/text.js";
import { progress, courseStats, exposure, playlist, playlistSeconds, PLAYLISTS, remainingSeconds } from "../lecture/model.js";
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

function statusOf(p, lec) {
  if (!p) return ["none", "Not started"];
  if (p.complete) return ["done", "Completed"];
  if (p.heard.size || p.resume) return ["part", "In progress"];
  return ["none", "Not started"];
}
const ICON = { done: "✓", part: "◐", none: "○" };

function startQueue(app, id, cat, ids, index, playlistInfo, from = "resume") {
  if (!ids.length) { toast("Nothing to play in this playlist yet."); return; }
  app.player.start({ courseId: id, cat, ids, index, playlist: playlistInfo, from });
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

  // ---- continue listening ----
  const pos = data.listening.pos;
  const posLec = pos && cat.byId.get(pos.lecId);
  let cont;
  if (posLec) {
    const p = prog.get(posLec.id);
    const ids = pos.playlist?.ids?.filter(x => cat.byId.has(x)) || playlist(cat, "course");
    const idx = Math.max(0, ids.indexOf(posLec.id));
    const ch = listenChapters(posLec)[pos.ch];
    cont = h("section", { class: "card hero lec-continue", "aria-labelledby": "cont-h" },
      h("div", { class: "eyebrow" }, "Continue listening"),
      h("h2", { id: "cont-h" }, posLec.title),
      h("p", {}, `Chapter ${pos.ch + 1} of ${posLec.chapterCount}${ch ? `: ${ch.title}` : ""} · about ${fmtDuration(remainingSeconds(posLec, prog, rate) || secondsFor(posLec.words, rate))} left at ${sp.rate}×${p?.complete ? " · completed before" : ""}`),
      h("div", { class: "actions" },
        h("button", { class: "btn primary big", type: "button", onclick: () => startQueue(app, id, cat, ids, idx, pos.playlist ? { mode: pos.playlist.mode, key: pos.playlist.key } : { mode: "course", key: "" }, "resume") }, "▶ Resume listening"),
        h("a", { class: "btn", href: `${base}/lecture/${posLec.id}` }, "Open transcript")));
  } else {
    const ids = playlist(cat, "course");
    cont = h("section", { class: "card hero lec-continue", "aria-labelledby": "cont-h" },
      h("div", { class: "eyebrow" }, "Start listening"),
      h("h2", { id: "cont-h" }, "The whole course, in order"),
      h("p", {}, `${cat.lectures.length} lectures · ${fmtDuration(stats.total)} at ${sp.rate}× (${sp.wpm} WPM). Lectures play one after another; your place is saved automatically.`),
      h("div", { class: "actions" }, h("button", { class: "btn primary big", type: "button", onclick: () => startQueue(app, id, cat, ids, 0, { mode: "course", key: "" }, null) }, "▶ Start the course")));
  }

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
    const refreshInfo = () => { const ids = idsFor(); info.textContent = ids.length ? `${ids.length} lecture(s) · ${fmtDuration(playlistSeconds(cat, ids, rate))} at ${sp.rate}× (${sp.wpm} WPM)` : (pl.mode === "misconceptions" ? "No open misconceptions yet. Answer some practice questions first." : "Nothing to play yet."); };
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

  // ---- lecture list with search and filters ----
  const q = h("input", { type: "search", id: "lecSearch", placeholder: "Search titles, objectives and transcripts", "aria-label": "Search lectures" });
  const fStatus = h("select", { "aria-label": "Filter by status" }, h("option", { value: "" }, "All lectures"), h("option", { value: "none" }, "Not started"), h("option", { value: "part" }, "In progress"), h("option", { value: "done" }, "Completed"));
  const fMod = h("select", { "aria-label": "Filter by module" }, h("option", { value: "" }, "All modules"), ...cat.modules.map(m => h("option", { value: m.id }, m.id)));
  const fKind = h("select", { "aria-label": "Filter by type" }, h("option", { value: "" }, "All types"), h("option", { value: "concept" }, "Lectures"), h("option", { value: "review" }, "Exam reviews"), h("option", { value: "orientation" }, "Orientation"));
  const list = h("ol", { class: "list lec-list", id: "lecList" });
  const count = h("p", { class: "small muted", "aria-live": "polite" });
  const text = l => [l.title, ...l.objectives, ...l.chapters.flatMap(c => c.title), ...l.chapters.flatMap(c => c.blocks.map(b => typeof b === "string" ? b : (b.prompt ? `${b.prompt} ${b.answer}` : b.code || "")))].join(" ").toLowerCase();
  const allIds = playlist(cat, "course");
  const renderList = () => {
    const words = q.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const rows = cat.lectures.filter(l => {
      const [st] = statusOf(prog.get(l.id), l);
      return (!fStatus.value || st === fStatus.value) && (!fMod.value || l.module === fMod.value) && (!fKind.value || l.kind === fKind.value) && words.every(w => text(l).includes(w));
    });
    count.textContent = `${rows.length} of ${cat.lectures.length} lectures`;
    list.replaceChildren(...rows.map(l => {
      const [st, label] = statusOf(prog.get(l.id), l);
      return h("li", { class: `lec-row st-${st}` },
        h("span", { class: `lec-mark ${st}`, "aria-hidden": "true" }, ICON[st]),
        h("div", { class: "lec-row-main" },
          h("a", { href: `${base}/lecture/${l.id}` }, l.title),
          h("div", { class: "small muted" }, `${l.module} · ${KIND[l.kind]} · ${fmtDuration(secondsFor(l.words, rate))} · `, h("span", {}, label))),
        h("button", { class: "btn small", type: "button", "aria-label": `Play ${l.title}`, onclick: () => startQueue(app, id, cat, allIds, allIds.indexOf(l.id), { mode: "course", key: "" }, "resume") }, "▶"));
    }));
  };
  [q, fStatus, fMod, fKind].forEach(el => el.addEventListener("input", renderList));
  renderList();

  return h("div", { class: "stack" },
    h("div", { class: "spread" }, h("div", {}, h("div", { class: "eyebrow" }, `${entry.code} · Lecture Mode`), h("h1", {}, "Lectures")), speedPicker(app)),
    cont,
    h("section", { class: "grid cols-4", "aria-label": "Listening progress" },
      h("div", { class: "card stat" }, h("div", { class: "k" }, "Course length"), h("div", { class: "v" }, fmtDuration(stats.total)), h("div", { class: "s" }, `at ${sp.rate}× · ${stats.words.toLocaleString()} words`)),
      h("div", { class: "card stat" }, h("div", { class: "k" }, "Completed"), h("div", { class: "v" }, `${stats.done}/${stats.lectures}`), meter(stats.completion), h("div", { class: "s" }, `${pct(stats.completion)} of lectures`)),
      h("div", { class: "card stat" }, h("div", { class: "k" }, "Remaining"), h("div", { class: "v" }, fmtDuration(stats.remaining)), h("div", { class: "s" }, `at ${sp.rate}× (${sp.wpm} WPM)`)),
      h("div", { class: "card stat" }, h("div", { class: "k" }, "Heard"), h("div", { class: "v" }, pct(stats.heardShare)), meter(stats.heardShare, "gold"), h("div", { class: "s" }, "exposure, not mastery"))),
    h("p", { class: "small muted" }, "Listening is tracked as exposure. It earns a little XP but never counts toward mastery or readiness; only practice answers do. ", h("a", { href: "#/method" }, "Why")),
    recs.length ? h("section", { class: "card", "aria-labelledby": "rec-h" }, h("h2", { id: "rec-h" }, "Recommended for you"),
      h("ol", { class: "list" }, ...recs.map(l => h("li", { class: "spread" }, h("div", {}, h("a", { href: `${base}/lecture/${l.id}` }, l.title), h("div", { class: "small muted" }, `${fmtDuration(secondsFor(l.words, rate))} · ${l.concepts.map(cid => d.states[cid]?.status || "").filter(Boolean).join(", ")}`)),
        h("button", { class: "btn small", type: "button", "aria-label": `Play ${l.title}`, onclick: () => { const ids = playlist(cat, "personal", ctx); startQueue(app, id, cat, ids, Math.max(0, ids.indexOf(l.id)), { mode: "personal", key: "" }, "resume"); } }, "▶"))))) : null,
    h("section", { "aria-labelledby": "pl-h" }, h("h2", { id: "pl-h" }, "Playlists"), h("div", { class: "grid cols-3 lec-pls" }, ...PLAYLISTS.map(plCard))),
    h("section", { class: "card", "aria-labelledby": "mods-h" }, h("h2", { id: "mods-h" }, "By module"),
      h("ol", { class: "list" }, ...stats.modules.map(m => h("li", {},
        h("div", { class: "spread" }, h("span", {}, `${m.id} · ${m.title}`), h("span", { class: "small muted" }, `${m.done}/${m.total} done · ${fmtDuration(m.remaining)} left`)),
        meter(m.total ? m.done / m.total : 0))))),
    h("section", { class: "card", "aria-labelledby": "hist-h", id: "lecHistory" }, h("h2", { id: "hist-h" }, "Listening history"),
      histRows.length ? h("ol", { class: "list" }, ...histRows.map(r => h("li", { class: "spread" },
        h("a", { href: `${base}/lecture/${r.lecId}` }, cat.byId.get(r.lecId).title),
        h("span", { class: "small muted" }, `${fmtDate(r.ts)} · ${r.chapters.size} chapter(s) heard${r.complete ? " · completed" : ""}`))))
        : h("p", { class: "small muted" }, "Nothing yet. Chapters you listen to (at least 60% of each) appear here.")),
    h("section", { class: "card", "aria-labelledby": "all-h" }, h("h2", { id: "all-h" }, "All lectures"),
      h("div", { class: "row lec-filters" }, q, fStatus, fMod, fKind), count, list),
    listenSettings(app, cat));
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
  const [st, stLabel] = statusOf(p, lec);
  const chs = listenChapters(lec);
  const conceptTitle = cid => mod.course.concepts.find(x => x.id === cid)?.title || cid;
  const allIds = playlist(cat, "course");
  const isMine = s => s.loaded && s.courseId === id && s.lecture?.id === lec.id;
  const am = cat.audio?.lectures?.[lec.id];

  // ---- controls (live) ----
  const btn = (label, aria, fn, cls = "") => h("button", { type: "button", class: `btn lec-ctl ${cls}`, "aria-label": aria, onclick: fn }, label);
  const playBtn = btn("▶ Play", "Play", () => {
    const s = app.player.state;
    if (isMine(s)) app.player.toggle();
    else startQueue(app, id, cat, allIds, allIds.indexOf(lec.id), { mode: "course", key: "" }, "resume");
  }, "primary big");
  const bar = h("div", { class: "meter lec-bar", role: "progressbar", "aria-label": "Lecture progress", "aria-valuemin": "0", "aria-valuemax": "100" }, h("span", {}));
  const times = h("div", { class: "spread small" }, h("span", { class: "lec-el" }, "0:00 elapsed"), h("span", { class: "lec-wpm muted" }), h("span", { class: "lec-rem" }));
  const status = h("p", { class: "small lec-status", role: "status" });
  const chapterBtns = chs.map((ch, i) => h("li", {}, h("button", { type: "button", class: "lec-chap", "data-ch": String(i),
    onclick: () => { const s = app.player.state; if (isMine(s)) app.player.gotoChapter(i); else startQueue(app, id, cat, allIds, allIds.indexOf(lec.id), { mode: "course", key: "" }, { ch: i, t: 0, seg: 0 }); } },
    h("span", { class: "lec-mark", "aria-hidden": "true" }, p?.heard.has(i) ? "✓" : "○"), ` ${i + 1}. ${ch.title}`, h("span", { class: "small muted" }, ` · ${fmtClock(secondsFor(lec.chapterWords[i], app.player.settings().rate))}`))));
  const controls = h("section", { class: "card lec-player", "aria-label": "Player" },
    h("div", { class: "lec-ctls" },
      btn("⏮", "Previous chapter", () => app.player.prevChapter()),
      btn("↺ 15", "Back 15 seconds", () => app.player.skip(-15)),
      playBtn,
      btn("30 ↻", "Forward 30 seconds", () => app.player.skip(30)),
      btn("⏭", "Next chapter", () => app.player.nextChapter())),
    bar, times, status,
    h("div", { class: "spread" }, speedPicker(app, () => {}), h("button", { type: "button", class: "btn small", onclick: () => { const s = app.player.state; if (isMine(s)) app.player.restart(); else startQueue(app, id, cat, allIds, allIds.indexOf(lec.id), { mode: "course", key: "" }, null); } }, "Restart lecture")),
    h("ol", { class: "list lec-chaps", "aria-label": "Chapters" }, ...chapterBtns));

  // ---- transcript ----
  const follow = h("input", { type: "checkbox", id: "lecFollow", checked: true });
  const transcript = h("div", { class: "lec-transcript", id: "transcript" },
    ...chs.map((ch, ci) => h("section", { "data-ch": String(ci), "aria-labelledby": `tch-${ci}` },
      h("h3", { id: `tch-${ci}` }, `${ci + 1}. ${ch.title}`),
      ...ch.blocks.map((b, bi) => {
        if (typeof b === "string") return h(ch.summary && bi > 0 ? "li" : "p", { "data-ch": String(ci), "data-para": String(bi) }, b);
        if (b.prompt) return h("div", { class: "lec-prompt", "data-ch": String(ci), "data-para": String(bi) },
          h("p", {}, h("strong", {}, "Quick check: "), b.prompt), h("details", {}, h("summary", {}, "Answer"), h("p", {}, b.answer)));
        if (b.code) return h("pre", { class: "lec-code", "aria-label": "Code shown in the transcript only (not read aloud)" }, h("code", {}, b.code));
        return null;
      }))));
  // wrap summary bullets in a list
  transcript.querySelectorAll("section").forEach(sec => { const lis = sec.querySelectorAll(":scope > li"); if (lis.length) { const ul = h("ul", {}); lis[0].before(ul); lis.forEach(li => ul.append(li)); } });

  let lastMark = null;
  const page = h("div", { class: "stack" },
    h("p", { class: "small" }, h("a", { href: `${base}/lectures` }, "← All lectures")),
    h("div", {}, h("div", { class: "eyebrow" }, `${entry.code} · ${lec.module} · ${KIND[lec.kind]}`), h("h1", {}, lec.title)),
    h("p", { class: "small muted" }, `${lec.words.toLocaleString()} words · ${SPEEDS.map(s => `${fmtDuration(secondsFor(lec.words, s.rate))} at ${s.rate}×`).join(" · ")} · difficulty ${lec.difficulty}/3 · `, h("span", { class: `lec-mark ${st}` }, `${ICON[st]} ${stLabel}`),
      am ? ` · recorded audio, measured ${Math.round(am.chapters.reduce((a, c) => a + c.words, 0) / am.chapters.reduce((a, c) => a + c.duration, 0) * 600) / 10} WPM at 1×` : " · device voice only"),
    controls,
    h("div", { class: "grid cols-2" },
      h("section", { class: "card" }, h("h2", {}, "Objectives"), h("ul", {}, ...lec.objectives.map(o => h("li", {}, o))),
        lec.prerequisites.length ? h("p", { class: "small" }, "Builds on: ", ...lec.prerequisites.flatMap((cid, i) => [i ? ", " : "", h("a", { href: `${base}/concept/${cid}` }, conceptTitle(cid))])) : null,
        h("p", { class: "small muted" }, "Sources: ", lec.sources.map(s => mod.course.sources[s]?.title || s).join(" · "))),
      h("section", { class: "card" }, h("h2", {}, "After listening"),
        h("p", {}, "A short quiz right after listening, and again in a few days, does more than replaying the lecture."),
        lec.concepts.length ? h("div", { class: "actions" }, ...lec.concepts.map(cid => h("a", { class: "btn", href: `${base}/session/focus/${cid}` }, `Quiz: ${conceptTitle(cid)}`))) : h("a", { class: "btn", href: `${base}/session/quick` }, "Quick mission · 5 questions"),
        h("p", { class: "small muted" }, `${retrievalPrompts(lec).length} quick-check question(s) inside this lecture. Listening counts as exposure only; quizzes produce the evidence that counts toward mastery.`))),
    h("section", { class: "card" }, h("div", { class: "spread" }, h("h2", {}, "Transcript"), h("label", { class: "small" }, follow, " Follow along")), transcript));

  const lecTotal = chs.reduce((a, _, i) => a + (am?.chapters?.[i]?.duration ?? secondsFor(lec.chapterWords[i], 1)), 0);
  return live(app, page, (s, type) => {
    const mine = isMine(s);
    playBtn.textContent = mine && s.playing ? "Pause" : "▶ Play";
    playBtn.setAttribute("aria-label", mine && s.playing ? "Pause" : "Play");
    const r = app.player.settings().rate;
    const frac = mine ? s.progress : 0;
    bar.firstChild.style.width = `${Math.round(frac * 1000) / 10}%`;
    bar.setAttribute("aria-valuenow", String(Math.round(frac * 100)));
    times.children[0].textContent = `${fmtClock(mine ? s.elapsed : 0)} elapsed`;
    times.children[2].textContent = `${fmtClock(mine ? s.remaining : lecTotal / r)} left`;
    const sp = speedFor(r);
    times.children[1].textContent = `${sp.rate}× · target ${sp.wpm} WPM${mine && s.measuredWpm ? ` · measured ${Math.round(s.measuredWpm)} WPM (${s.engine === "audio" ? "recording" : "device voice"})` : ""}`;
    status.textContent = mine ? (s.error || (s.thinking ? "Thinking pause… answer in your head." : s.ended ? "Lecture finished." : `Chapter ${s.ch + 1} of ${s.chapters.length}: ${s.chapters[s.ch]?.title || ""}`)) : (app.player.state.loaded ? `Now playing elsewhere: ${app.player.state.lecture.title}. Press play to switch to this lecture.` : "");
    chapterBtns.forEach((li, i) => li.firstChild.setAttribute("aria-current", mine && s.ch === i ? "true" : "false"));
    if (type === "complete" && mine) { toast(`Lecture completed · +XP (engagement only)`); chapterBtns.forEach(li => { li.querySelector(".lec-mark").textContent = "✓"; }); }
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
export function mountMiniPlayer(app) {
  const root = $("#miniplayer");
  if (!root) return;
  const title = h("a", { class: "mp-title" });
  const sub = h("span", { class: "mp-sub small muted" });
  const play = h("button", { type: "button", class: "btn primary mp-play", "aria-label": "Play", onclick: () => app.player.toggle() }, "▶ Play");
  const back = h("button", { type: "button", class: "btn mp-btn", "aria-label": "Back 15 seconds", onclick: () => app.player.skip(-15) }, "↺15");
  const fwd = h("button", { type: "button", class: "btn mp-btn", "aria-label": "Forward 30 seconds", onclick: () => app.player.skip(30) }, "30↻");
  const next = h("button", { type: "button", class: "btn mp-btn", "aria-label": "Next chapter", onclick: () => app.player.nextChapter() }, "⏭");
  const bar = h("div", { class: "mp-bar", "aria-hidden": "true" }, h("span", {}));
  root.replaceChildren(bar, h("div", { class: "mp-inner" }, h("div", { class: "mp-text" }, title, sub), back, play, fwd, next));
  root.setAttribute("aria-label", "Lecture player");
  app.player.subscribe(s => {
    const show = s.loaded;
    root.hidden = !show;
    document.body.classList.toggle("has-mini", show);
    if (!show) return;
    title.textContent = s.lecture.title;
    title.href = `#/c/${s.courseId}/lecture/${s.lecture.id}`;
    sub.textContent = `${app.course(s.courseId)?.code || ""} · Ch ${s.ch + 1}/${s.chapters.length} · ${s.speed.rate}× · ${fmtClock(s.remaining)} left${s.thinking ? " · thinking pause" : ""}`;
    play.textContent = s.playing ? "Pause" : "▶ Play";
    play.setAttribute("aria-label", s.playing ? "Pause" : "Play");
    bar.firstChild.style.width = `${Math.round(s.progress * 1000) / 10}%`;
  });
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
    pos ? h("p", {}, "Continue: ", h("a", { href: `#/c/${id}/lecture/${pos.id}` }, pos.title)) : h("p", {}, `${cat.lectures.length} audio lectures cover the whole course (${fmtDuration(stats.total)} at ${speedFor(rate).rate}×).`),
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
  return h("p", { class: "small" }, ex?.conceptLecture ? "✓ Lecture heard (exposure only). " : "○ Lecture not yet heard. ", h("a", { href: `#/c/${id}/lecture/${l.id}` }, `Listen: ${l.title}`), ` · ${fmtDuration(secondsFor(l.words, app.player.settings().rate))}`);
}
