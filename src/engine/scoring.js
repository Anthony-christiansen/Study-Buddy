// Answer checking. Pure comparison of learner input against stored keys: no eval, no code execution.
export function normalizeText(s) {
  return String(s ?? "").trim().toLowerCase().replace(/\s+/g, " ").replace(/[;.]+$/, "");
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
      const accepted = (item.accept || [item.answer]).map(normalizeText);
      return accepted.includes(normalizeText(response));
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
