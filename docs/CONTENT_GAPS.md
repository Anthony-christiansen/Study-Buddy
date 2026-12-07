# D465 content gaps and what is needed to close them

Status: D465 content version **0.1.0-provisional**.

## 1. Official competencies: not confirmed
- The official WGU D465 competency list and assessment blueprint (topic weights, item count, cut score) are not publicly available. They were not in the documents shared for this project.
- The six competencies (C1–C6) and 18 concepts in `courses/d465/course.js` are **derived from the two course resources named by the owner**:
  - Coursera *Analyze Data to Answer Questions*
  - Coursera *Data Analysis with R Programming*
  - vendor documentation (Google Sheets, BigQuery GoogleSQL, R/tidyverse)
- **No weights, item counts or passing score are assumed.** The app labels the course "provisional" on every dashboard and in readiness.
- Third-party sites that claim to publish D465 objective-assessment questions were deliberately **not** used.
- **Needed:** the competency list from the WGU course page or Course Planning Tool, and the pre-assessment coaching report (kept private, not committed). With these, the mapping can be confirmed, weights added, and readiness made competency-weighted.

## 2. Pre-assessment results: not provided
- The Baseline page accepts the owner's own pre-assessment levels per competency. They are stored only in the browser and used only to set study priority.
- Nothing from a real report has been entered or committed.

## 3. Item bank depth

| Competency | Concept | Practice | Held-out | Generators | Labs |
|---|---|---|---|---|---|
| C1 | Spreadsheet sorting and filtering | 5 | 2 | 0 | 0 |
| C1 | Spreadsheet formatting and text functions | 5 | 2 | 0 | 0 |
| C1 | SQL filtering and sorting | 5 | 3 | 1 | 0 |
| C1 | SQL cleaning and type conversion | 5 | 2 | 0 | 0 |
| C1 | Combining tables with JOINs | 5 | 3 | 0 | 0 |
| C2 | Spreadsheet lookups | 5 | 2 | 1 | 0 |
| C2 | Conditional aggregation | 5 | 2 | 1 | 0 |
| C2 | Pivot tables and calculated fields | 5 | 2 | 0 | 0 |
| C2 | SQL aggregation (GROUP BY / HAVING) | 5 | 3 | 1 | 0 |
| C2 | SQL calculations, subqueries, temp tables | 5 | 2 | 0 | 0 |
| C3 | R basics | 5 | 3 | 1 | 1 |
| C3 | Data frames and tibbles | 5 | 2 | 1 | 1 |
| C4 | dplyr verbs and the pipe | 6 | 2 | 1 | 1 |
| C4 | Grouped summaries | 5 | 2 | 1 | 1 |
| C4 | Cleaning and reshaping | 5 | 2 | 0 | 1 |
| C5 | ggplot2 visualization | 5 | 2 | 0 | 1 |
| C6 | R Markdown documents | 5 | 2 | 0 | 0 |
| C6 | Interpreting analytical results | 5 | 2 | 1 | 0 |
| | **Total** | **91** | **42** | **9** | **6** |

### Known consequences
- **Thin concepts.** The 9 concepts with no generator have exactly 5 authored practice items, the minimum the mastery gate needs. A learner who misses some of them may run out of new variants before reaching mastery.
  - The app keeps working, and reviews reuse seen items, which are treated as retention evidence rather than new variants.
  - **Needed:** 5–10 more items or a generator for each of these concepts. Priorities: sheets-sort-filter, sheets-text-format, sql-clean-convert, sql-joins, sheets-pivot, sql-subqueries-calcs, r-tidy-clean, r-ggplot, r-markdown.
- **Held-out bank size.** 42 items allow two non-overlapping 20-item boss forms. A third form must reuse items; the app says so and reports the count of reused items. **Needed:** about 40 more held-out items to support four independent forms.
- **Spreadsheet items** are checked by Python re-implementations (`tools/verify_sql_sheets.py`), not by Google Sheets itself.
- **SQL items** target BigQuery GoogleSQL but are executed in SQLite. Dialect-specific items (`SAFE_CAST`, `CAST AS STRING`) are checked by reasoning against the BigQuery documentation, not by execution.
- **janitor** could not be installed in the verification R environment, so `clean_names()` items are checked against the package documentation.
- **No external review.** No subject-matter expert has reviewed the bank yet.

## 4. Planned courses
D469 and D471 are listed as planned with "Title to be confirmed". No content exists for them, and the app says so.
