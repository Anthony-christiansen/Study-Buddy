# D465 content gaps and what is needed to close them

Status: D465 content version **0.2.0** (2026-12-07).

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

| Module | Concept | Practice | Held-out | Generators | Labs |
|---|---|---|---|---|---|
| M1 | Spreadsheet sorting and filtering | 6 | 2 | 0 | 0 |
| M1 | SQL filtering and sorting | 5 | 3 | 1 | 0 |
| M2 | Spreadsheet formatting and text functions | 5 | 2 | 0 | 0 |
| M2 | SQL cleaning and type conversion | 7 | 3 | 0 | 0 |
| M2 | Data validation and unit conversion | 6 | 2 | 0 | 0 |
| M3 | Spreadsheet lookups | 6 | 2 | 1 | 0 |
| M3 | Combining tables with JOINs | 7 | 3 | 0 | 0 |
| M4 | Conditional aggregation | 8 | 2 | 1 | 0 |
| M4 | Pivot tables and calculated fields | 6 | 2 | 0 | 0 |
| M4 | SQL aggregation (GROUP BY / HAVING) | 5 | 3 | 1 | 0 |
| M4 | SQL calculations, subqueries, temp tables | 5 | 2 | 0 | 0 |
| M4 | Interpreting analytical results | 5 | 2 | 1 | 0 |
| R1 | Programming languages for data work | 6 | 2 | 0 | 0 |
| R2 | RStudio, packages and coding practices | 6 | 2 | 0 | 0 |
| R2 | R basics | 8 | 4 | 1 | 1 |
| R3 | Data frames and tibbles | 6 | 2 | 1 | 1 |
| R3 | dplyr verbs and the pipe | 6 | 2 | 1 | 1 |
| R3 | Grouped summaries | 7 | 2 | 1 | 1 |
| R3 | Cleaning and reshaping | 6 | 2 | 0 | 1 |
| R4 | ggplot2 visualization | 7 | 3 | 0 | 1 |
| R5 | R Markdown documents | 8 | 3 | 0 | 0 |
| R5 | R Markdown output formats and sharing | 6 | 2 | 0 | 0 |
| | **Total** | **137** | **52** | **9** | **6** |

### Known consequences
- **Thin concepts.** Several concepts with no generator have only 5–6 authored practice items, close to the minimum the mastery gate needs. A learner who misses some of them may run out of new variants before reaching mastery.
  - The app keeps working, and reviews reuse seen items, which are treated as retention evidence rather than new variants.
  - **Needed:** 5–10 more items or a generator for each of these concepts. Priorities: sheets-text-format, sql-subqueries-calcs, sql-filter-sort, sql-aggregate, interpret-results and the four concepts added in 0.2.0.
- **Held-out bank size.** 52 items allow two non-overlapping 20-item boss forms. A third form must reuse items; the app says so and reports the count of reused items. **Needed:** about 30 more held-out items to support four independent forms.
- **Spreadsheet items** are checked by Python re-implementations (`tools/verify_sql_sheets.py`), not by Google Sheets itself.
- **SQL items** target BigQuery GoogleSQL but are executed in SQLite. Dialect-specific items (`SAFE_CAST`, `CAST AS STRING`) are checked by reasoning against the BigQuery documentation, not by execution.
- **janitor** could not be installed in the verification R environment, so `clean_names()` items are checked against the package documentation.
- **No external review.** No subject-matter expert has reviewed the bank yet.

## 4. Planned courses
D469 and D471 are listed as planned with "Title to be confirmed". No content exists for them, and the app says so.
