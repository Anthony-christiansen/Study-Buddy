// Study Buddy shell: boot, routing, top bar.
import { createApp } from "./app/state.js";
import { h, $, announce } from "./ui/dom.js";
import * as views from "./ui/views.js";
import { runSession } from "./ui/session.js";
import { bossView } from "./ui/boss.js";
import { labView } from "./ui/lab.js";
import { lectureHub, lecturePage, mountMiniPlayer, restoreListening } from "./ui/lectures.js";
import { createPlayer } from "./lecture/player.js";

const app = createApp({ storage: window.localStorage, baseUrl: document.baseURI });
window.__studyBuddy = app; // debugging aid for the owner (local only)
app.player = createPlayer(app); // one player for the whole session: playback survives navigation

const ROUTES = [
  [/^\/?$/, () => views.dashboard(app, app.activeCourseId())],
  [/^\/c\/([a-z0-9-]+)$/, (m) => views.dashboard(app, m[1])],
  [/^\/c\/([a-z0-9-]+)\/baseline$/, (m) => views.baseline(app, m[1])],
  [/^\/c\/([a-z0-9-]+)\/tree$/, (m) => views.tree(app, m[1])],
  [/^\/c\/([a-z0-9-]+)\/concept\/([a-z0-9-]+)$/, (m) => views.concept(app, m[1], m[2])],
  [/^\/c\/([a-z0-9-]+)\/session\/([a-z]+)(?:\/([a-z0-9.-]+))?$/, (m) => runSession(app, m[1], m[2], m[3])],
  [/^\/c\/([a-z0-9-]+)\/boss$/, (m) => bossView(app, m[1])],
  [/^\/c\/([a-z0-9-]+)\/lab(?:\/([a-z0-9.-]+))?$/, (m) => labView(app, m[1], m[2])],
  [/^\/c\/([a-z0-9-]+)\/lectures$/, (m) => lectureHub(app, m[1])],
  [/^\/c\/([a-z0-9-]+)\/lecture\/([a-z0-9.-]+)$/, (m) => lecturePage(app, m[1], m[2])],
  [/^\/c\/([a-z0-9-]+)\/history$/, (m) => views.history(app, m[1])],
  [/^\/c\/([a-z0-9-]+)\/plan$/, (m) => views.planPage(app, m[1])],
  [/^\/c\/([a-z0-9-]+)\/journal$/, (m) => views.journal(app, m[1])],
  [/^\/library$/, () => views.library(app)],
  [/^\/profile$/, () => views.profile(app)],
  [/^\/settings$/, () => views.settings(app)],
  [/^\/releases$/, () => views.releases(app)],
  [/^\/method$/, () => views.method(app)]
];

function navLinks(cid) {
  const base = `#/c/${cid}`;
  return [
    ["Dashboard", `${base}`], ["Lectures", `${base}/lectures`], ["Plan", `${base}/plan`], ["Skill tree", `${base}/tree`], ["Daily quest", `${base}/session/quest`], ["Boss battle", `${base}/boss`],
    ["Journal", `${base}/journal`], ["R Lab", `${base}/lab`], ["History", `${base}/history`], ["Library", "#/library"], ["Profile", "#/profile"], ["Settings", "#/settings"], ["Method", "#/method"]
  ];
}

async function renderChrome(route) {
  const cid = (/^\/c\/([a-z0-9-]+)/.exec(route) || [])[1] || app.activeCourseId();
  const entry = app.course(cid) || app.course(app.activeCourseId());
  const nav = $("#nav");
  nav.replaceChildren(...navLinks(entry.id).map(([label, href]) => {
    const target = href.slice(1);
    const current = target === `/c/${entry.id}` ? (route === "/" || route === target) : (route === target || route.startsWith(target + "/"));
    return h("a", { href, "aria-current": current ? "page" : null }, label);
  }));
  const chip = $("#courseChip");
  chip.textContent = `${entry.code} · ${entry.title}`;
  chip.setAttribute("title", "Open course library");
  const g = await app.globalXp();
  $("#player").replaceChildren(
    h("span", { class: "lvl", title: `${g.xp} XP total` }, `Lv ${g.level}`),
    h("span", { class: "small muted" }, g.title),
    h("div", { class: "xpbar", role: "progressbar", "aria-label": "Experience toward next level", "aria-valuemin": "0", "aria-valuemax": String(g.span), "aria-valuenow": String(g.into) }, h("span", { style: { width: `${Math.round(g.progress * 100)}%` } })),
    h("span", { class: "small muted" }, `${g.into}/${g.span} XP`)
  );
  document.body.classList.toggle("no-fx", app.config.effects.enabled === false);
}

let renderSeq = 0;
let ready = null; // resolves once the registry and releases are loaded
async function route() {
  const seq = ++renderSeq;
  if (location.hash.length > 1 && location.hash[1] !== "/") { location.replace(`courses/d361/legacy/index.html${location.hash}`); return; }
  // A hash change can fire before startup finishes (slow network); wait for it instead of
  // rendering against an empty registry.
  try { await ready; } catch { return; }
  if (seq !== renderSeq) return;
  const raw = location.hash.replace(/^#/, "") || "/";
  const path = raw.split("?")[0];
  const main = $("#main");
  let view = null;
  try {
    for (const [re, fn] of ROUTES) { const m = re.exec(path); if (m) { view = await fn(m); break; } }
    if (!view) view = h("div", { class: "card" }, h("h1", {}, "Page not found"), h("p", {}, h("a", { href: "#/" }, "Back to your dashboard")));
  } catch (e) {
    console.error(e);
    view = h("div", { class: "banner error", role: "alert" }, h("h1", {}, "Something went wrong"), h("p", {}, String(e && e.message || e)), h("p", {}, "Your saved progress is unaffected. ", h("a", { href: "#/" }, "Return to the dashboard"), " or export a backup from Settings."));
  }
  if (seq !== renderSeq) return; // a newer navigation won
  await renderChrome(path);
  main.replaceChildren(view);
  const h1 = main.querySelector("h1");
  document.title = `${h1 ? h1.textContent + " · " : ""}Study Buddy`;
  if (location.hash && !raw.includes("nofocus")) { main.focus({ preventScroll: true }); window.scrollTo(0, 0); }
  for (const n of app.store.notices.splice(0)) announce(n.text);
}

// Storage problems (e.g. a full quota while listening) are announced as they happen.
app.store.onNotice = n => announce(n.text);
window.addEventListener("hashchange", route);
// Another tab saved settings: adopt them, so this tab's next save (for example the listening place,
// every few seconds) cannot write its older copy of the settings back over them (SB25-08).
window.addEventListener("storage", e => { if (e.key === "studybuddy.platform.v2") { try { app.platform = app.store.loadPlatform(); } catch { /* ignore */ } } });
app.refresh = route;

(async () => {
  try {
    ready = app.init();
    await ready;
    $("#footer").replaceChildren(h("span", {}, `Study Buddy v${app.version} · progress is stored only in this browser · `), h("a", { href: "#/releases" }, "Release history"), " · ", h("a", { href: "courses/d361/legacy/index.html" }, "Original D361 guide"));
    mountMiniPlayer(app);
    await route();
    restoreListening(app).catch(e => console.error(e)); // reopen at the saved place, paused
  } catch (e) {
    console.error(e);
    $("#main").replaceChildren(h("div", { class: "banner error", role: "alert" }, h("h1", {}, "Study Buddy could not start"), h("p", {}, String(e.message || e)), h("p", {}, "The original D361 guide is still available: ", h("a", { href: "courses/d361/legacy/index.html" }, "open it"), ".")));
  }
})();
