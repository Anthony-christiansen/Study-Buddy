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
| Independent readiness evidence (2.2.0) | A passing battle counts only if ≤20% of its items appeared in any earlier battle, ≤20% of its problem families overlap a counted pass, it has ≥15 items, and it is on a later day | Re-testing on the same items measures memory of those items (testing effect on specific items), not the skill; independent forms are standard practice for repeated measurement | **Engineering default**; the 20% and 15-item thresholds are tunable heuristics |
| Free recall and code writing (2.2.0) | Typed answers with no options to recognize | Recall tests are typically harder than recognition and can give larger retention benefits (Roediger & Karpicke, 2006; Karpicke & Blunt, 2011) | Supported; matching typed code is strict, so some correct variants may be rejected |
| Adaptive difficulty (2.2.0) | Item choice leans toward easier items for weak concepts and harder ones for solid concepts; unseen items still come first | Keeping practice challenging but achievable ("desirable difficulties", Bjork & Bjork, 2011) | **Heuristic**; soft preference only |
| Misconception journal (2.2.0) | Every missed first attempt is listed, confident errors first; an entry resolves only after an unassisted correct answer on the same problem family or concept on a later day | Hypercorrection of confident errors (Butterfield & Metcalfe, 2001); delayed retrieval as the test of correction | Supported mechanism; the resolution rule is a design choice |
| Exam-date plan and accelerated mode (2.2.0) | Computes the earliest day every readiness check could be met, from the rules and a realistic daily pace; accelerated mode raises the daily quest size only | Spacing cannot be compressed without losing its benefit (Cepeda et al., 2006), so the plan never shortens intervals | Design choice; the plan states it is not a prediction |
| Lecture Mode (2.3.0) | Audio lectures split into short chapters, each with an explanation, a worked business example, common mistakes and the same task in the other tools; quick-check questions with a thinking gap before the answer; a spoken summary; an after-listening quiz | Segmenting and other ways of managing cognitive load in multimedia learning (Mayer, 2009); elaboration (Dunlosky et al., 2013, "moderate utility"); retrieval practice (Roediger & Karpicke, 2006); worked examples (Sweller & Cooper, 1985) | Principles are supported; **listening alone is weaker than practice testing**, so it counts as exposure only |
| Spaced and interleaved listening (2.3.0) | Exam-review lectures mix concepts from the same module; the personalized and misconception playlists follow the practice evidence; re-listen XP only after a 3-day gap | Spacing (Cepeda et al., 2006); interleaving (Rohrer & Taylor, 2007) | Design choice; the gap is a heuristic |
| Lecture check (2.6.0) | After a lecture, 3–5 closed-book practice questions on its concepts: weakest concept first by baseline and evidence, concepts already mastered skipped, difficulty set from the evidence, corrective feedback after each answer, no hints | Retrieval soon after study, then again later, beats re-study (Roediger & Karpicke, 2006; Karpicke & Blunt, 2011); feedback after retrieval (Hattie & Timperley, 2007) | Supported; the 3–5 length is a heuristic. Answers are practice evidence; listening itself still is not |
| Gamification | XP, levels, quests, badges, optional streaks, trophies | Sailer & Homner (2020): small positive effects on cognitive, motivational and behavioural outcomes, which vary with design | Kept separate from mastery so that it cannot inflate evidence |

## Guard rails against "gaming"

- **Listening (2.3.0).** Lecture events never change mastery, scheduling or readiness (tested).
  - A chapter counts as heard only when at least 60% of it was actually played; skipping and seeking do not count.
  - A completion earns 10 XP once. A re-listen earns 3 XP, only after a 3-day gap and at most twice per lecture.
  - Lecture XP is capped at 30 per day.

- **XP never feeds mastery or readiness.** Both are derived only from attempts that are counting, first-ever and unassisted.
- **Memorization does not count.** Repeating an item, using a hint, reading cards or spending time adds no mastery evidence. The E2E suite answers one item correctly 40 times and checks that it does not produce mastery.
- **XP is capped.** It is awarded once per problem family per session, with a ceiling per session.
- **Streaks are off by default.** When enabled they have grace days, so a missed day is not punished.
- **Readiness is never shown as a pass probability.**
- **Readiness needs independent forms (2.2.0).** Retaking the same held-out questions cannot add readiness passes; each battle shows whether it counted and why not.
- **Rules are versioned (2.2.0).** `RULES_VERSION` and `RULES_HISTORY` in `config.js` record what changed; boss battles store the rules and content versions they were taken under.
- **Accelerated mode is honest.** It shows more questions per day; it never shortens review intervals, skips delayed retrieval or lowers the gate. When an exam date is earlier than the rules allow, the plan says so.

## References
- Butterfield, B., & Metcalfe, J. (2001). Errors committed with high confidence are hypercorrected. *JEP: LMC, 27*(6), 1491–1494. https://doi.org/10.1037/0278-7393.27.6.1491
- Cepeda, N. J., et al. (2006). Distributed practice in verbal recall tasks. *Psychological Bulletin, 132*(3), 354–380. https://doi.org/10.1037/0033-2909.132.3.354
- Chi, M. T. H., et al. (1994). Eliciting self-explanations improves understanding. *Cognitive Science, 18*(3), 439–477. https://doi.org/10.1207/s15516709cog1803_3
- Dunlosky, J., et al. (2013). Improving students' learning with effective learning techniques. *PSPI, 14*(1), 4–58. https://doi.org/10.1177/1529100612453266
- Bjork, E. L., & Bjork, R. A. (2011). Making things hard on yourself, but in a good way: Creating desirable difficulties to enhance learning. In *Psychology and the real world* (pp. 56–64). Worth.
- Hattie, J., & Timperley, H. (2007). The power of feedback. *Review of Educational Research, 77*(1), 81–112. https://doi.org/10.3102/003465430298487
- Karpicke, J. D., & Blunt, J. R. (2011). Retrieval practice produces more learning than elaborative studying with concept mapping. *Science, 331*(6018), 772–775. https://doi.org/10.1126/science.1199327
- Roediger, H. L., & Karpicke, J. D. (2006). Test-enhanced learning. *Psychological Science, 17*(3), 249–255. https://doi.org/10.1111/j.1467-9280.2006.01693.x
- Mayer, R. E. (2009). *Multimedia learning* (2nd ed.). Cambridge University Press. (Segmenting, signalling and modality principles behind Lecture Mode's chapters and summaries.)
- Rohrer, D., & Taylor, K. (2007). The shuffling of mathematics problems improves learning. *Instructional Science, 35*, 481–498. https://doi.org/10.1007/s11251-007-9015-8
- Sailer, M., & Homner, L. (2020). The gamification of learning: A meta-analysis. *Educational Psychology Review, 32*, 77–112. https://doi.org/10.1007/s10648-019-09498-w
- Sweller, J., & Cooper, G. A. (1985). The use of worked examples as a substitute for problem solving. *Cognition and Instruction, 2*(1), 59–89. https://doi.org/10.1207/s1532690xci0201_3
