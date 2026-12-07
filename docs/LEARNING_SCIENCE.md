# Learning science: how each feature is grounded

This file maps each feature to the evidence behind it, and says which parts are engineering choices rather than findings.

**Every number in `src/engine/config.js` is a tunable default, not a validated threshold.** None of them is a WGU criterion.

| Feature | Mechanism in the app | Evidence | Status |
|---|---|---|---|
| Active recall | Every study action is a question answered before feedback; study cards are opened on demand, not required | Roediger & Karpicke (2006); Dunlosky et al. (2013), practice testing rated "high utility" | Well supported |
| Spaced repetition | Concept-level review schedule of 1/3/7/14/30 days. A miss → tomorrow; an assisted answer steps back one interval | Cepeda et al. (2006); Dunlosky et al. (2013), distributed practice rated "high utility" | Spacing is well supported; **the exact intervals are a heuristic** |
| Interleaving | Quests alternate concepts and never repeat a problem family within a session | Rohrer & Taylor (2007) | Supported mainly for math/problem types; transfer to this domain is plausible, not proven |
| Corrective feedback | After each answer: the correct answer, an explanation, and a rationale for every option | Hattie & Timperley (2007) | Well supported |
| Confidence ratings | Optional Guess / Unsure / Sure. Confident errors get a priority boost and a note | Butterfield & Metcalfe (2001), hypercorrection | Supported; **the boost size is a heuristic** |
| Self-explanation | Optional one-sentence prompt after an error, saved to history | Chi et al. (1994); Dunlosky et al. (2013), "moderate utility" | Moderately supported |
| Worked examples | Each concept card has a stepwise worked example, revealed step by step | Sweller & Cooper (1985) | Well supported for novices; may fade for experts |
| Transfer | Transfer-role items and WebR labs ask for application in a new context | Part of the mastery gate | Design choice |
| Adaptive practice | Priority = baseline weight × evidence gap + boosts for lapses/confident errors | Engineering heuristic informed by the above | **Hypothesis**, tunable |
| Mastery gate | 5 distinct first-attempt variants, 2 days, ≥80% over the last 12, a delayed review and a transfer item | Designed so that memorizing one item cannot pass | **Engineering default** |
| Independent assessment | Boss battles draw only from a held-out bank never used in practice; no feedback until submit | Standard test-validity practice | Design choice |
| Gamification | XP, levels, quests, badges, optional streaks, trophies | Sailer & Homner (2020): small positive effects on cognitive, motivational and behavioural outcomes, which vary with design | Kept separate from mastery so that it cannot inflate evidence |

## Guard rails against "gaming"

- **XP never feeds mastery or readiness.** Both are derived only from attempts that are counting, first-ever and unassisted.
- **Memorization does not count.** Repeating an item, using a hint, reading cards or spending time adds no mastery evidence. The E2E suite answers one item correctly 40 times and checks that it does not produce mastery.
- **XP is capped.** It is awarded once per problem family per session, with a ceiling per session.
- **Streaks are off by default.** When enabled they have grace days, so a missed day is not punished.
- **Readiness is never shown as a pass probability.**

## References
- Butterfield, B., & Metcalfe, J. (2001). Errors committed with high confidence are hypercorrected. *JEP: LMC, 27*(6), 1491–1494. https://doi.org/10.1037/0278-7393.27.6.1491
- Cepeda, N. J., et al. (2006). Distributed practice in verbal recall tasks. *Psychological Bulletin, 132*(3), 354–380. https://doi.org/10.1037/0033-2909.132.3.354
- Chi, M. T. H., et al. (1994). Eliciting self-explanations improves understanding. *Cognitive Science, 18*(3), 439–477. https://doi.org/10.1207/s15516709cog1803_3
- Dunlosky, J., et al. (2013). Improving students' learning with effective learning techniques. *PSPI, 14*(1), 4–58. https://doi.org/10.1177/1529100612453266
- Hattie, J., & Timperley, H. (2007). The power of feedback. *Review of Educational Research, 77*(1), 81–112. https://doi.org/10.3102/003465430298487
- Roediger, H. L., & Karpicke, J. D. (2006). Test-enhanced learning. *Psychological Science, 17*(3), 249–255. https://doi.org/10.1111/j.1467-9280.2006.01693.x
- Rohrer, D., & Taylor, K. (2007). The shuffling of mathematics problems improves learning. *Instructional Science, 35*, 481–498. https://doi.org/10.1007/s11251-007-9015-8
- Sailer, M., & Homner, L. (2020). The gamification of learning: A meta-analysis. *Educational Psychology Review, 32*, 77–112. https://doi.org/10.1007/s10648-019-09498-w
- Sweller, J., & Cooper, G. A. (1985). The use of worked examples as a substitute for problem solving. *Cognition and Instruction, 2*(1), 59–89. https://doi.org/10.1207/s1532690xci0201_3
