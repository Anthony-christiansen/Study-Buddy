// Answer checking. Pure comparison of learner input against stored keys: no eval, no code execution.
export function normalizeText(s) {
  return String(s ?? "").trim().toLowerCase().replace(/\s+/g, " ").replace(/[;.]+$/, "");
}

// Code answers: spacing outside string literals and quote style don't matter; text inside quotes
// does (so " " is not the same as ""). Case is ignored unless the language is case-sensitive (R).
export function normalizeCode(s, keepCase = false) {
  let t = String(s ?? "").trim().replace(/[;]+$/, "").replace(/'([^'"]*)'/g, '"$1"');
  t = t.replace(/("[^"]*")|\s+/g, (m, q) => q || "");
  return keepCase ? t : t.toLowerCase();
}

export function checkAnswer(item, response) {
  switch (item.type) {
    case "mc": {
      const opt = item.options.find(o => o.id === response);
      return !!(opt && opt.correct);
    }
    case "multi": {
      if (!Array.isArray(response)) return false;
      const want = item.options.filter(o => o.correct).map(o => o.id).sort();
      const got = [...new Set(response)].sort();
      return want.length === got.length && want.every((v, i) => v === got[i]);
    }
    case "numeric": {
      const raw = String(response ?? "").replace(/[$,%\s]/g, "");
      if (raw === "" || !/^-?\d*\.?\d+$/.test(raw)) return false;
      const n = Number(raw);
      const tol = item.tolerance ?? 0;
      return Math.abs(n - Number(item.answer)) <= tol + 1e-9;
    }
    case "text": {
      // Code answers ignore spacing and quote style (x>5, x > 5, "a" and 'a' all match).
      const norm = item.format === "code-writing" ? (x => normalizeCode(x, item.lang === "r")) : normalizeText;
      const accepted = (item.accept || [item.answer]).map(norm);
      return accepted.includes(norm(response));
    }
    default:
      return false;
  }
}

// Score an assessment form. Every item counts equally; unanswered = incorrect.
export function scoreAssessment(items, responses) {
  const results = items.map(it => ({ itemId: it.id, concept: it.concept, correct: responses[it.id] !== undefined && checkAnswer(it, responses[it.id]) }));
  const correct = results.filter(r => r.correct).length;
  const byConcept = {};
  for (const r of results) {
    const b = (byConcept[r.concept] ||= { correct: 0, total: 0 });
    b.total++; if (r.correct) b.correct++;
  }
  return { correct, total: items.length, score: items.length ? correct / items.length : 0, results, byConcept };
}
