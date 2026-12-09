// R Lab: real R in the browser via WebR, graded by trusted R checks. Falls back gracefully.
import { h, uid, announce, toast } from "./dom.js";
import { getWebR, ensurePackages, runInR, WEBR_VERSION } from "./webr.js";

export async function labView(app, id, labId) {
  const entry = app.course(id);
  if (!entry || entry.kind !== "engine") { location.hash = "#/library"; return h("p", {}, "Redirecting…"); }
  const mod = await app.module(id);
  if (!labId) return list(app, id, mod);
  const lab = mod.labs.find(l => l.id === labId);
  if (!lab) return h("div", { class: "card" }, h("h1", {}, "Lab not found"));
  return detail(app, id, mod, lab);
}

function list(app, id, mod) {
  const data = app.data(id);
  return h("div", { class: "stack" },
    h("h1", {}, "R Lab"),
    h("p", { class: "muted" }, `Write and run real R code in your browser (WebR ${WEBR_VERSION}). Each lab is graded automatically by an R check. Your first submission in each visit counts as evidence; retries are for learning.`),
    h("div", { class: "banner info", role: "note" }, "Needs a modern desktop or mobile browser and a one-time download of about 20–40 MB, plus a few MB per package. If R can't start, the code-interpretation and output-prediction items in your quests cover the same skills."),
    h("div", { class: "grid cols-2" }, ...mod.labs.map(l => {
      const c = mod.course.concepts.find(x => x.id === l.concept);
      const passed = data.attempts.some(a => a.variantKey === l.id && a.correct && !a.assisted);
      return h("article", { class: "card" }, h("div", { class: "spread" }, h("h2", {}, l.title), passed ? h("span", { class: "status st-mastered" }, "Passed") : h("span", { class: "status st-untested" }, "Not passed")),
        h("p", { class: "small muted" }, c ? c.title : ""), h("p", {}, l.prompt), h("a", { class: "btn primary small", href: `#/c/${id}/lab/${l.id}` }, "Open lab"));
    })));
}

function detail(app, id, mod, lab) {
  const sessionId = `lab-${uid()}`;
  let hinted = false, submittedOnce = false;
  const status = h("p", { class: "small muted", role: "status" }, "R is not started yet.");
  const editor = h("textarea", { class: "lab-editor", id: "labCode", spellcheck: "false", autocapitalize: "off", autocomplete: "off", "aria-describedby": "labPrompt", value: lab.starter });
  editor.addEventListener("keydown", e => {
    if (e.key === "Tab" && !e.shiftKey && !e.altKey && !e.ctrlKey && !e.metaKey && editor.dataset.tabmode !== "off") { e.preventDefault(); const s = editor.selectionStart; editor.setRangeText("  ", s, editor.selectionEnd, "end"); }
    if (e.key === "Escape") { editor.dataset.tabmode = "off"; announce("Tab now moves focus out of the editor."); }
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); run(false); }
  });
  const out = h("div", { class: "lab-out", "aria-live": "polite", tabindex: "0", "aria-label": "R output" }, "Output appears here.");
  const plots = h("div");
  const result = h("div");
  const runBtn = h("button", { class: "btn", type: "button", onclick: () => run(false) }, "Run");
  const submitBtn = h("button", { class: "btn primary", type: "button", onclick: () => run(true) }, "Submit for grading");
  const setBusy = b => { runBtn.disabled = b; submitBtn.disabled = b; };

  async function run(grade) {
    setBusy(true); result.replaceChildren();
    let webR;
    try {
      webR = await getWebR(t => { status.textContent = t; });
      await ensurePackages(webR, lab.packages, t => { status.textContent = t; });
      status.textContent = grade ? "Running and grading…" : "Running…";
    } catch (e) {
      status.textContent = "";
      result.replaceChildren(h("div", { class: "banner error", role: "alert" }, h("strong", {}, "R couldn't start in this browser. "), String(e.message || e), h("p", { class: "small" }, "Nothing was recorded. Practise this concept with code-interpretation items instead: ", h("a", { href: `#/c/${id}/session/focus/${lab.concept}` }, "focused practice"), ".")));
      setBusy(false); return;
    }
    try {
      const res = await runInR(webR, { setup: lab.setup, code: editor.value.slice(0, 20000), check: grade ? lab.check : null });
      out.replaceChildren(...(res.output.length ? res.output.map(o => h("div", { class: o.type === "stderr" ? "err" : "" }, String(o.data))) : [h("span", { class: "muted" }, res.error ? "" : "(no printed output)")]), res.error ? h("div", { class: "err" }, `Error: ${res.error}`) : "");
      plots.replaceChildren(...res.images.map(img => { const cv = h("canvas", { class: "lab-plot", width: img.width, height: img.height, role: "img", "aria-label": "Plot produced by your R code" }); cv.getContext("2d").drawImage(img, 0, 0); return cv; }));
      status.textContent = "Done.";
      if (grade) {
        const counting = !submittedOnce;
        submittedOnce = true;
        const d = app.data(id);
        d.attempts.push({ id: uid(), courseId: id, itemId: lab.id, itemVersion: 1, variantKey: lab.id, family: lab.id, concept: lab.concept, role: lab.role || "transfer", mode: "lab", sessionId, ts: app.now(), day: app.today(), correct: !!res.passed, assisted: hinted, confidence: null, response: editor.value.slice(0, 4000), difficulty: 3 });
        app.save(id, d);
        result.replaceChildren(h("div", { class: `feedback ${res.passed ? "ok" : "bad"}`, role: "status" },
          h("h3", {}, res.passed ? "Passed" : "Not yet"),
          h("p", {}, res.passed ? (hinted ? "Correct, with a hint (recorded as assisted)." : counting ? "Correct on your first submission. This counts as transfer evidence." : "Correct. Retries help you learn but don't add evidence.") : (res.error ? "Your code raised an error; read it above, fix the code and run again." : "The result doesn't match what the task asks for yet. Check the object name and the values it holds.")),
          !res.passed ? h("button", { class: "btn small", type: "button", onclick: e => { e.target.replaceWith(h("pre", { class: "code", tabindex: "0" }, h("code", {}, lab.solution))); } }, "Show a model solution") : null));
        announce(res.passed ? "Passed." : "Not yet passed.");
      }
    } catch (e) {
      status.textContent = "";
      out.replaceChildren(h("div", { class: "err" }, `Error: ${String(e.message || e)}`));
    } finally { setBusy(false); }
  }

  const concept = mod.course.concepts.find(c => c.id === lab.concept);
  return h("div", { class: "stack" },
    h("div", { class: "spread" }, h("div", {}, h("div", { class: "eyebrow" }, `R Lab · ${concept ? concept.title : ""}`), h("h1", {}, lab.title)), h("a", { href: `#/c/${id}/lab` }, "All labs")),
    h("section", { class: "card stack" },
      h("p", { id: "labPrompt" }, lab.prompt),
      h("details", {}, h("summary", {}, "Data provided"), h("pre", { class: "code", tabindex: "0" }, h("code", {}, lab.setup))),
      h("div", { class: "field" }, h("label", { for: "labCode" }, "Your R code"), h("span", { class: "hint" }, "Tab indents · Esc then Tab leaves the editor · Ctrl/⌘+Enter runs"), editor),
      h("div", { class: "actions" }, runBtn, submitBtn, h("button", { class: "btn ghost", type: "button", onclick: e => { hinted = true; e.target.replaceWith(h("div", { class: "banner info" }, h("strong", {}, "Hint (marks your submission as assisted): "), lab.hint)); } }, "Hint")),
      status, result,
      h("h2", {}, "Output"), out, plots));
}
