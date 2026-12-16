# D465 content gaps and what is needed to close them

Status: D465 content version **0.3.0** (2026-12-08). Earlier status: 0.2.0 (2026-12-07).

## 1. Course structure: confirmed from the course outline
- The owner shared the WGU course outline. Its two parts follow the course's two listed references:
  - Coursera (n.d.), *Analyze data to answer questions*.
  - Coursera (n.d.), *Data analysis with R programming*.
- D465 is now organized by the outline's nine module titles (M1–M4 and R1–R5).
- The assignment of each concept to a module is our mapping.
- **Still unknown:** topic weights, item count and passing score of the objective assessment. None are assumed. The app labels the content "Unofficial practice content".

## 2. Pre-assessment report
- The owner shared their coaching report on 2026-12-07. It was used only to find topics that the bank did not cover.
- The report contains the official assessment items and personal identifiers, so it is **not stored in this repository**.
- No question in the bank copies or paraphrases a WGU item; all scenarios and wording are original.
- The owner's own levels belong on the app's Baseline page, which is stored only in their browser.

## 3. Item bank depth

**Next (release 2.7.0, agreed 2026-12-15):** the v2.5.0 audit's SB25-10 targets: about 330 practice and up to 120 held-out questions where held-out independence needs them, generators for the six concepts without one where they add real variety (spreadsheet sorting and filtering, programming languages for data work, RStudio and coding practices, ggplot2, R Markdown documents, R Markdown outputs), and up to 12 labs. Priority goes to concepts with the least variety, with more scenario, free-recall, debugging and code-interpretation items, each answer checked by execution where possible. 2.6.0 adds no items.

Content version **0.4.0** (release 2.3.0, 2026-12-08). 0.4.0 adds 4 held-out items (one each for data validation, RStudio, ggplot2 and R Markdown outputs) and the lecture collection (section 3a); practice items are unchanged from 0.3.0. The 0.2.0 figures are kept below for history.

| Module | Concept | Practice | Held-out | Generators | Labs |
|---|---|---|---|---|---|
| M1 | Spreadsheet sorting and filtering | 9 | 4 | 0 | 0 |
| M1 | SQL filtering and sorting | 8 | 5 | 1 | 0 |
| M2 | Spreadsheet formatting and text functions | 8 | 4 | 1 | 0 |
| M2 | SQL cleaning and type conversion | 10 | 5 | 1 | 0 |
| M2 | Data validation and unit conversion | 9 | 5 | 1 | 0 |
| M3 | Spreadsheet lookups | 9 | 4 | 1 | 0 |
| M3 | Combining tables with JOINs | 10 | 5 | 1 | 0 |
| M4 | Conditional aggregation | 11 | 4 | 1 | 0 |
| M4 | Pivot tables and calculated fields | 9 | 4 | 1 | 0 |
| M4 | SQL aggregation (GROUP BY / HAVING) | 8 | 5 | 1 | 0 |
| M4 | SQL calculations, subqueries, temp tables | 8 | 4 | 1 | 0 |
| M4 | Interpreting analytical results | 8 | 4 | 1 | 0 |
| R1 | Programming languages for data work | 9 | 4 | 0 | 0 |
| R2 | RStudio, packages and coding practices | 9 | 5 | 0 | 0 |
| R2 | R basics | 11 | 6 | 1 | 1 |
| R3 | Data frames and tibbles | 9 | 4 | 1 | 1 |
| R3 | dplyr verbs and the pipe | 9 | 4 | 1 | 1 |
| R3 | Grouped summaries | 10 | 4 | 1 | 1 |
| R3 | Cleaning and reshaping | 9 | 4 | 1 | 1 |
| R4 | ggplot2 visualization | 10 | 6 | 0 | 1 |
| R5 | R Markdown documents | 11 | 5 | 0 | 0 |
| R5 | R Markdown output formats and sharing | 9 | 5 | 0 | 0 |
| | **Total** | **203** | **100** | **16** | **6** |

Practice formats (authored): concept-check 53, output-prediction 48, applied 25, debugging 21, scenario 19, free-recall 16, code-writing 9, code-interpretation 12. Held-out includes 2 free-recall items.

## 3a. Lectures (Lecture Mode, content 0.4.0)

31 lectures, 18,909 words, about 2 h 6 min at 1× (150 WPM): one orientation, one per concept (22) and one review per module (8; R1 and R2 share one). Every concept and module is covered; `tests/content/lectures.test.js` enforces this. The lectures are original explanations based on the public sources each one cites; none quotes or paraphrases WGU assessment items. Each was reviewed for accuracy against those sources before recording; two corrections were made (which package provides `diamonds`; how many rows a tibble prints). Recorded audio is synthetic speech (Kokoro-82M) calibrated to 150 WPM; see [LECTURE_MODE.md](LECTURE_MODE.md).

Gaps: no subject-matter expert has reviewed the lectures; the audio was not checked by a person listening or by speech recognition (see LECTURE_MODE.md); D361 has no lectures because it is archived.

### Against the 2.2.0 review targets
- **Target: 15–20 questions per concept (≈330 practice, ≈100 held-out).** Held-out reached 100 in 2.3.0. Practice is **not** reached: 8–11 authored items per concept (203 total, unchanged in 2.3.0, which went to Lecture Mode). 16 of 22 concepts also have a generator, which produces unlimited fresh variants, so for those concepts the learner will not run out of new questions. The six concepts **without** a generator are the priority for the next content release: spreadsheet sorting and filtering, programming languages, RStudio environment, ggplot2, R Markdown documents and R Markdown outputs. Several of these are conceptual, where a generator adds less; more authored scenario and free-recall items fit them better.
- **Held-out bank.** 100 items (96 in 2.2.0) support about six non-overlapping 20-item boss battles under the independence rule (each battle may reuse at most 20% of items), up from two. Readiness needs two independent passes, which leaves room for a few failed attempts before forms start to overlap.
- Quality was prioritized over count: every new numeric, text and code-output key was verified by execution (below) and every option has a rationale.

### Verification limits (still true)
- **SQL items** target BigQuery GoogleSQL but run in SQLite. No BigQuery access exists here (it would need Google Cloud credentials and a billing project), so dialect-specific items (`SAFE_CAST`, `CAST AS STRING/INT64`, `INT64`/`FLOAT64` division) are checked against the BigQuery documentation, not by execution. Items whose behaviour differs between dialects are avoided (e.g. `LIKE` items use names with a consistent capital first letter because SQLite's `LIKE` is case-insensitive and BigQuery's is not).
- **Spreadsheet items** are recomputed by an independent Python implementation of the documented Google Sheets behaviour (`tools/verify_generators.py`, `tools/verify_sql_sheets.py`), not in Google Sheets itself. One example where this matters and was checked against the documentation: Sheets `TRIM` also collapses repeated inner spaces, unlike SQL `TRIM`.
- **janitor** could not be installed in the verification R environment, so `clean_names()` items are checked against the package documentation.
- **Typed code answers** accept a short list of equivalent forms. Correct but unusual code may be marked wrong; the explanation always shows the expected form.
- **No external review.** No subject-matter expert has reviewed the bank yet.

### History: 0.2.0 (release 2.1.0)
137 practice, 52 held-out, 9 generators, 6 labs. Known consequences at the time: thin concepts with 5–6 items and no generator; a held-out bank that allowed only two non-overlapping boss forms.

## 4. Planned courses
D469 and D471 are listed as planned with "Title to be confirmed". No content exists for them, and the app says so.
