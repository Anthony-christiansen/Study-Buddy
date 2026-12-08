// Renders one question and collects the response. Used by practice sessions and boss battles.
import { h } from "./dom.js";
import { rng, shuffle } from "../engine/rng.js";

const FORMAT_LABEL = { "concept-check": "Concept check", scenario: "Scenario", "code-interpretation": "Code interpretation", debugging: "Debugging", "output-prediction": "Output prediction", applied: "Applied analysis", "free-recall": "Free recall", "code-writing": "Write the code" };

export function renderItem(item, { seed, number, total, mode = "practice", onChange } = {}) {
  const name = `q-${item.id.replace(/[^a-z0-9]/gi, "_")}`;
  const display = item.options ? shuffle(item.options, rng(`${item.id}|${seed}`)) : null;
  const optEls = new Map();
  let input = null;

  const meta = h("div", { class: "row small muted" },
    number ? h("span", {}, `Item ${number}${total ? ` of ${total}` : ""}`) : null,
    h("span", { class: "tag" }, FORMAT_LABEL[item.format] || item.format),
    h("span", { class: "tag" }, `Difficulty ${"●".repeat(item.difficulty)}${"○".repeat(3 - item.difficulty)}`, h("span", { class: "sr-only" }, ` (${item.difficulty} of 3)`)),
    item.role === "transfer" ? h("span", { class: "tag warn" }, "Transfer") : null,
    item.generator ? h("span", { class: "tag", title: "New numbers every time" }, "Generated variant") : null);

  const stemId = `${name}-stem`;
  const body = [h("p", { class: "q-stem", id: stemId }, item.stem)];
  if (item.code) body.push(h("pre", { class: "code", tabindex: "0", "aria-label": `${item.lang === "r" ? "R" : item.lang === "sql" ? "SQL" : ""} code` }, h("code", {}, item.code)));

  if (item.type === "mc" || item.type === "multi") {
    const multi = item.type === "multi";
    if (multi) body.push(h("p", { class: "small muted" }, "Select all that apply."));
    const fs = h("fieldset", { class: "opts", "aria-describedby": stemId }, h("legend", { class: "sr-only" }, "Answer options"));
    display.forEach((o, i) => {
      const inp = h("input", { type: multi ? "checkbox" : "radio", name, value: o.id, id: `${name}-${o.id}`, onchange: () => onChange && onChange() });
      const lab = h("label", { class: "opt", for: `${name}-${o.id}` }, inp, h("span", {}, h("span", { class: "key", "aria-hidden": "true" }, `${i + 1}. `), o.text));
      optEls.set(o.id, { lab, inp, o });
      fs.append(lab);
    });
    body.push(fs);
  } else {
    input = h("input", { type: "text", id: `${name}-in`, autocomplete: "off", spellcheck: "false", inputmode: item.type === "numeric" ? "decimal" : "text", "aria-describedby": stemId, oninput: () => onChange && onChange() });
    body.push(h("div", { class: "field", style: { margin: "14px 0", maxWidth: "360px" } }, h("label", { for: `${name}-in` }, item.type === "numeric" ? "Your answer (number)" : "Your answer"), input));
  }

  const el = h("div", { class: "q-item" }, meta, ...body);

  return {
    el,
    focus() { (input || optEls.values().next().value?.inp)?.focus(); },
    selectIndex(i) {
      const o = display && display[i]; if (!o) return;
      const { inp } = optEls.get(o.id);
      if (inp.disabled) return;
      inp.checked = item.type === "multi" ? !inp.checked : true;
      inp.focus(); onChange && onChange();
    },
    response() {
      if (item.type === "mc") { const c = [...optEls.values()].find(x => x.inp.checked); return c ? c.o.id : undefined; }
      if (item.type === "multi") { const c = [...optEls.values()].filter(x => x.inp.checked).map(x => x.o.id); return c.length ? c : undefined; }
      const v = input.value.trim(); return v === "" ? undefined : v;
    },
    setResponse(r) {
      if (r == null) return;
      if (item.type === "mc") { const x = optEls.get(r); if (x) x.inp.checked = true; }
      else if (item.type === "multi") for (const id of r) { const x = optEls.get(id); if (x) x.inp.checked = true; }
      else input.value = r;
    },
    lock() { for (const { inp } of optEls.values()) inp.disabled = true; if (input) input.readOnly = true; },
    reveal(response) {
      for (const { lab, o } of optEls.values()) {
        const picked = Array.isArray(response) ? response.includes(o.id) : response === o.id;
        lab.classList.toggle("correct", o.correct);
        lab.classList.toggle("incorrect", picked && !o.correct);
        lab.append(h("span", { class: "why" }, h("span", { class: "verdict" }, o.correct ? "✔ Correct option. " : picked ? "✖ Your choice. " : ""), o.why));
      }
    }
  };
}

export function correctAnswerText(item) {
  if (item.type === "mc" || item.type === "multi") return item.options.filter(o => o.correct).map(o => o.text).join("; ");
  return String(item.answer);
}
