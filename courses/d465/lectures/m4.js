// D465 lectures: Part 1, Module 4 (Perform Data Analysis). Original content for listening.
export default [
  {
    id: "d465.lec.sheets-conditional-agg", kind: "concept", module: "M4", concepts: ["sheets-conditional-agg"], version: 1, difficulty: 2, prerequisites: ["sheets-sort-filter"],
    title: "Conditional functions: COUNTIF, SUMIF, SUMIFS and SUMPRODUCT",
    objectives: [
      "Count, sum and average rows that meet one or more conditions.",
      "Remember the different argument order of SUMIF and SUMIFS.",
      "Use SUMPRODUCT to total quantity times price without a helper column."
    ],
    sources: ["cour-analyze", "gs-funcs"],
    chapters: [
      {
        title: "Aggregating with a condition",
        blocks: [
          "Most business questions aren't about everything. They're about some things. How many orders came from the West? What was the revenue from orders over fifty dollars? What's the average delivery time for express shipping? Each one is an aggregate, a count, a sum, or an average, with a condition attached. The IF family of functions handles exactly that.",
          "COUNTIF counts cells that meet a condition. COUNTIF, open parenthesis, A2 through A500, comma, West in quotes, counts how many cells in that region column say West. AVERAGEIF averages the values that meet a condition. And SUMIF adds them up."
        ]
      },
      {
        title: "SUMIF versus SUMIFS: the argument-order trap",
        blocks: [
          "SUMIF takes three arguments: the range to test, the criterion, and the range to add. SUMIF, open parenthesis, A2 through A500, comma, West, comma, C2 through C500. Test the region column for West, and add up the matching amounts in column C. Notice the order: test first, add last.",
          "SUMIFS handles several conditions, and every condition must be true for a row to be added. But here's the trap. SUMIFS puts the sum range first. SUMIFS, open parenthesis, C2 through C500, comma, A2 through A500, comma, West, comma, C2 through C500, comma, greater than 50 in quotes. Sum column C, where region is West and the amount itself is over fifty.",
          { code: "=SUMIF(A2:A500, \"West\", C2:C500)\n=SUMIFS(C2:C500, A2:A500, \"West\", C2:C500, \">50\")" },
          "Here's a memory aid. SUMIF puts the sum at the end, like an afterthought: oh, and if it matches, add this. SUMIFS, with its S for several, is so busy managing conditions that it puts the sum range up front, like writing the destination at the top of a long list of directions. COUNTIFS works like SUMIFS but has nothing to sum, so it's simply pairs of range and condition.",
          { prompt: "In SUMIFS, which argument comes first?", answer: "The sum range. In SUMIF, the sum range comes last." },
          "Criteria with operators go in quotes: greater than 100, or not equal to West, written with a less than and greater than sign. To compare with a cell, join the operator to it with an ampersand: greater than in quotes, ampersand, E1. And all the ranges in one formula must be the same size, or you'll get an error."
        ]
      },
      {
        title: "SUMPRODUCT",
        blocks: [
          "SUMPRODUCT multiplies arrays element by element and adds up the products. Picture a quantity column and a price column. SUMPRODUCT of B2 through B9, comma, C2 through C9, multiplies row 2's quantity by row 2's price, row 3's by row 3's, and so on, then adds all those products. That's total revenue in one formula, no helper column needed.",
          { prompt: "Quantities 2 and 3, prices 10 and 5. What does SUMPRODUCT return?", answer: "35: 2 times 10 is 20, 3 times 5 is 15, and 20 plus 15 is 35." },
          "SUMPRODUCT is also the honest way to get a weighted average: SUMPRODUCT of quantities and prices, divided by SUM of quantities, gives the average price per unit sold, which respects the fact that some products sell far more than others."
        ]
      }
    ],
    summary: [
      "COUNTIF, SUMIF and AVERAGEIF aggregate rows meeting one condition.",
      "SUMIF is test range, criterion, then sum range; SUMIFS puts the sum range first.",
      "In the IFS versions every condition must be true; ranges must be the same size.",
      "Operators go inside quotes, and cell references are joined with an ampersand.",
      "SUMPRODUCT multiplies arrays row by row and sums the products, useful for revenue and weighted averages."
    ]
  },
  {
    id: "d465.lec.sheets-pivot", kind: "concept", module: "M4", concepts: ["sheets-pivot"], version: 1, difficulty: 2, prerequisites: ["sheets-conditional-agg"],
    title: "Pivot tables and calculated fields",
    objectives: [
      "Build a pivot table from rows, columns, values and filters.",
      "Pick the right summarize-by function for each field.",
      "Use a calculated field to compute a ratio of totals."
    ],
    sources: ["cour-analyze", "gs-pivot"],
    chapters: [
      {
        title: "What a pivot table does",
        blocks: [
          "A pivot table is a summary machine. You hand it a big table of rows, tell it how to group them and what to calculate, and it hands back a compact summary. Ten thousand orders become a neat grid of total revenue by region and month. It's the spreadsheet equivalent of SQL's GROUP BY, and once you see that connection, both get easier.",
          "A pivot table has four areas. Rows: the categories that become row labels, like region. Columns: categories spread across the top, like month. Values: what to calculate for each group, like the sum of revenue. And Filters: conditions that decide which source rows feed the pivot at all, like only the year 2026.",
          { prompt: "Which pivot table area controls the calculation, such as the sum of revenue?", answer: "Values. Rows and Columns define the groups, and Filters restrict which source rows are included." }
        ]
      },
      {
        title: "Choosing how to summarize",
        blocks: [
          "Every field in Values needs a summarize-by function. SUM adds, AVERAGE averages, MIN and MAX find extremes. For counting, be careful. COUNT counts numbers only, so on a text column it gives zero or something misleading. COUNTA counts non-empty cells of any type, so it's the safe way to count rows. COUNTUNIQUE counts distinct values, so it answers how many different customers bought, not how many purchases there were.",
          "You can also change how values are shown, for example as a percentage of the grand total. That turns raw revenue into each region's share, which is often the more useful comparison.",
          "Two practical facts. A pivot table never changes the source data; it's a view built from it. And if your data grows beyond the range the pivot was built on, update the range, or new rows will be left out."
        ]
      },
      {
        title: "Calculated fields and the average-of-ratios trap",
        blocks: [
          "Sometimes the number you want isn't in the data. Average selling price, for instance, is revenue divided by units. You could add a column for price per row and average it, but that's subtly wrong.",
          "Here's why. Imagine two orders. One is a single unit at one hundred dollars. The other is ninety-nine units at one dollar each. The average of the two row prices is fifty dollars and fifty cents. But total revenue is one hundred ninety-nine dollars over one hundred units, which is a dollar ninety-nine per unit. The second number is the true average selling price, because it weights each order by how much it sold.",
          "A calculated field lets you do it right. Add one, set Summarize by to Custom, and write SUM of revenue divided by SUM of units. The pivot divides the totals for each group, giving a ratio of totals rather than an average of ratios.",
          { prompt: "Why is averaging a price-per-row column usually the wrong way to get average selling price?", answer: "It gives every row equal weight. Dividing total revenue by total units weights each row by how many units it sold." },
          "Keep this pattern in mind beyond pivot tables. Conversion rates, margins, averages per customer: whenever a metric is a ratio, compute it from totals unless you have a specific reason not to."
        ]
      }
    ],
    summary: [
      "A pivot table summarizes data: Rows and Columns group it, Values calculate, Filters restrict input rows.",
      "COUNT counts numbers only; COUNTA counts non-empty cells; COUNTUNIQUE counts distinct values.",
      "Pivots don't change the source; widen the range when data grows.",
      "A calculated field like SUM of revenue divided by SUM of units gives a ratio of totals.",
      "An average of row-level ratios differs from the ratio of totals and is usually the wrong answer."
    ]
  },
  {
    id: "d465.lec.sql-aggregate", kind: "concept", module: "M4", concepts: ["sql-aggregate"], version: 1, difficulty: 2, prerequisites: ["sql-filter-sort"],
    title: "SQL aggregation with GROUP BY and HAVING",
    objectives: [
      "Use COUNT, SUM, AVG, MIN and MAX with GROUP BY.",
      "Distinguish COUNT star, COUNT of a column and COUNT DISTINCT.",
      "Choose WHERE or HAVING from the logical order of a query."
    ],
    sources: ["cour-analyze", "bq-syntax", "bq-funcs"],
    chapters: [
      {
        title: "Collapsing rows into answers",
        blocks: [
          "Aggregate functions take many rows and return one value. COUNT counts, SUM adds, AVG averages, MIN and MAX find the extremes. Without GROUP BY, an aggregate collapses the whole table into a single row: SELECT COUNT star FROM orders gives one number, the number of orders.",
          "GROUP BY makes one row per group. SELECT store ID, COUNT star, SUM of total, FROM orders, GROUP BY store ID, gives one row per store, with that store's order count and revenue. It's a pivot table written as a sentence.",
          "The golden rule: every column in SELECT must either be in GROUP BY or be inside an aggregate. If you select store ID and customer name but only group by store ID, the database can't know which customer name to show for a store with five hundred customers, so it errors."
        ]
      },
      {
        title: "Three ways to count",
        blocks: [
          "COUNT comes in three flavors, and questions love to test them. COUNT star counts rows, no matter what's in them. COUNT of a column counts rows where that column is not NULL. COUNT DISTINCT of a column counts unique non-NULL values.",
          "Picture a column of customer IDs: 7, 7, 9, and one missing value. COUNT star is 4. COUNT of customer ID is 3, because the NULL is skipped. COUNT DISTINCT customer ID is 2, because there are only two different customers.",
          { prompt: "A column holds 5, 5, NULL and 8. What are COUNT star, COUNT of the column, and COUNT DISTINCT?", answer: "4, 3 and 2." },
          "AVG also ignores NULLs. The average of 10, 20 and NULL is 15, not 10, because the NULL isn't treated as zero; it's left out entirely. That's usually right, but notice it: if missing means zero in your business, you need COALESCE first."
        ]
      },
      {
        title: "WHERE versus HAVING",
        blocks: [
          "Now the distinction that decides many questions. WHERE filters rows before grouping. HAVING filters groups after aggregation.",
          "The reason is the logical order in which SQL processes a query, which differs from the order you write it. First FROM, which table. Then WHERE, which rows. Then GROUP BY, which groups. Then HAVING, which groups to keep. Then SELECT, which columns. Then ORDER BY. And finally LIMIT.",
          "A mnemonic for that order: Friendly Whales Give Hugs, Smiles, Or Lollipops. From, Where, Group by, Having, Select, Order by, Limit.",
          "Because WHERE runs before the groups exist, it can't use an aggregate. WHERE COUNT star greater than 50 is an error. To keep only stores with more than fifty orders, write HAVING COUNT star greater than 50.",
          { code: "SELECT store_id, COUNT(*) AS orders, SUM(total) AS revenue\nFROM orders\nWHERE EXTRACT(YEAR FROM order_date) = 2026\nGROUP BY store_id\nHAVING COUNT(*) > 50\nORDER BY revenue DESC;" },
          "Read that query as a story. Take orders, keep only 2026 rows, group them by store, keep only stores with more than fifty orders, show the store, the count and the revenue, and sort by revenue, largest first.",
          { prompt: "You want stores whose 2026 revenue exceeds one million. Which part goes in WHERE and which in HAVING?", answer: "The year condition goes in WHERE, because it filters rows; SUM of total greater than one million goes in HAVING, because it filters groups." }
        ]
      }
    ],
    summary: [
      "Aggregates collapse rows; GROUP BY gives one row per group.",
      "Every selected column must be grouped or aggregated.",
      "COUNT star counts rows, COUNT of a column skips NULLs, COUNT DISTINCT counts unique values; AVG ignores NULLs.",
      "Logical order: FROM, WHERE, GROUP BY, HAVING, SELECT, ORDER BY, LIMIT.",
      "WHERE filters rows before grouping and can't use aggregates; HAVING filters groups after."
    ]
  },
  {
    id: "d465.lec.sql-subqueries-calcs", kind: "concept", module: "M4", concepts: ["sql-subqueries-calcs"], version: 1, difficulty: 3, prerequisites: ["sql-aggregate"],
    title: "SQL calculations, subqueries and temporary tables",
    objectives: [
      "Do arithmetic in SELECT and guard against division by zero.",
      "Compare rows to an aggregate with a scalar subquery.",
      "Stage multi-step logic with WITH clauses and temporary tables."
    ],
    sources: ["cour-analyze", "bq-syntax", "bq-funcs"],
    chapters: [
      {
        title: "Calculations in SELECT",
        blocks: [
          "SQL is a calculator too. SELECT order ID, total minus cost AS profit, creates a new column on the fly. The AS profit part is an alias, a name for the calculated column. You can add, subtract, multiply and divide columns, and combine them with functions like ROUND.",
          "Division has two hazards. First, in some SQL dialects, dividing one whole number by another truncates the result: 7 divided by 2 gives 3. BigQuery doesn't do this; its slash operator always returns a FLOAT64, so 7 divided by 2 is 3.5. If you're ever on another database, cast to a decimal type first to be safe.",
          "Second, division by zero. One store with zero orders and your average-per-order calculation errors out. BigQuery offers SAFE_DIVIDE, which returns NULL instead of failing. In standard SQL, wrap the denominator in NULLIF, comma, zero: NULLIF returns NULL when the value equals zero, and dividing by NULL gives NULL instead of an error.",
          { prompt: "In BigQuery, what does 7 divided by 2 return?", answer: "3.5. BigQuery's division operator always returns FLOAT64." }
        ]
      },
      {
        title: "Subqueries",
        blocks: [
          "A subquery is a query inside another query, wrapped in parentheses. The most common kind is a scalar subquery, which returns a single value. Which orders are above the average order? You can't write WHERE total greater than AVG of total, because aggregates aren't allowed in WHERE. But you can write WHERE total greater than, open parenthesis, SELECT AVG of total FROM orders, close parenthesis. The inner query runs first, produces one number, and the outer query compares every row against it.",
          "Subqueries can also appear in SELECT, to show the overall average next to every row, or in FROM, where the subquery's result acts like a temporary table you can query further.",
          "One rule to remember: a subquery used with an operator like equals or greater than must return exactly one value. If it returns several rows, use IN instead, or rethink the logic.",
          { prompt: "Why can't you write WHERE total greater than AVG of total?", answer: "WHERE runs before aggregation, so aggregates aren't allowed there. Use a subquery that computes the average first." }
        ]
      },
      {
        title: "WITH clauses and temporary tables",
        blocks: [
          "As logic grows, nesting subqueries gets hard to read. A WITH clause, also called a common table expression or CTE, lets you name a step and use it like a table. WITH avg t AS, open parenthesis, SELECT AVG of total AS a FROM orders, close parenthesis. Then the main query selects from orders, cross joins avg t, and keeps orders where total is greater than a. You also get to show how far above average each order is, by subtracting.",
          { code: "WITH avg_t AS (SELECT AVG(total) AS a FROM orders)\nSELECT o.order_id, o.total, o.total - avg_t.a AS above_by\nFROM orders AS o CROSS JOIN avg_t\nWHERE o.total > avg_t.a;" },
          "Think of a CTE as a recipe's prep step: first make the sauce, give it a name, then use the sauce in the main dish. The CTE exists only for that one statement.",
          "A temporary table goes one step further: it's a real table that lasts for your session or script, so several later queries can use it. In BigQuery scripting, you'd write CREATE TEMP TABLE with a name, AS, and a SELECT. Other databases use SELECT INTO a new table. Either way, temporary tables disappear when the session ends and don't clutter the shared database. Use them when a costly intermediate result is reused several times."
        ]
      }
    ],
    summary: [
      "Calculations in SELECT create new columns; name them with AS.",
      "BigQuery division returns FLOAT64; guard zero denominators with SAFE_DIVIDE or NULLIF.",
      "A scalar subquery returns one value and lets you compare rows with an aggregate.",
      "Subqueries used with equals or greater than must return exactly one value; use IN for many.",
      "WITH clauses name steps within one statement; temporary tables persist for a session or script."
    ]
  },
  {
    id: "d465.lec.interpret-results", kind: "concept", module: "M4", concepts: ["interpret-results"], version: 1, difficulty: 2, prerequisites: ["sql-aggregate", "sheets-pivot"],
    title: "Interpreting analytical results",
    objectives: [
      "Distinguish correlation from causation.",
      "Compare groups of different sizes with rates rather than counts.",
      "Check results for outliers, missing data and reversals before reporting."
    ],
    sources: ["cour-analyze", "stats-interp"],
    chapters: [
      {
        title: "Numbers don't speak for themselves",
        blocks: [
          "You've filtered, cleaned, joined and summarized. You have a number. Now comes the step where analysts earn their keep: saying what that number means, and just as importantly, what it doesn't.",
          "Start by checking the result itself. Does it answer the business question that was actually asked, with the right metric and time frame? Does a quick sanity check hold up, like the regional totals adding up to the overall total? Did a join multiply rows, or a filter drop more than expected? Validation of your results is part of the analysis, not an optional extra."
        ]
      },
      {
        title: "Correlation is not causation",
        blocks: [
          "Ice cream sales and sunburns rise together. Ice cream doesn't cause sunburn; summer causes both. That's the classic picture of correlation without causation. Two things moving together, even very closely, doesn't show that one causes the other. There may be a third factor behind both, the cause may run in the opposite direction, or it may be coincidence.",
          "In business it looks like this: the ad campaign ran in March and sales rose in March. Maybe the campaign worked. Or March is always a strong month. Or a competitor ran out of stock. To claim the campaign caused the rise, you'd need stronger evidence, like a controlled comparison between similar regions with and without the campaign.",
          { prompt: "Two metrics rise in the same month. What can you claim from that alone?", answer: "Only that they're associated. Causation needs more evidence, such as a controlled comparison." }
        ]
      },
      {
        title: "Rates, outliers and reversals",
        blocks: [
          "Next: compare like with like. Store A had 120 returns and Store B had 90. Is A worse? Not necessarily. A had 4,000 orders, so its return rate is 3 percent. B had 1,500 orders, so its rate is 6 percent, twice as high. When groups differ in size, compare rates or shares, not raw counts.",
          "Then outliers. The average order value is pulled by a few huge orders. One corporate order of fifty thousand dollars can drag the mean far above what a typical customer spends. Check the median, the middle value, and look at the distribution before you summarize with an average.",
          { prompt: "Store A: 120 returns from 4,000 orders. Store B: 90 returns from 1,500. Which has the higher return rate?", answer: "Store B, at 6 percent, versus 3 percent for Store A." },
          "And then a strange one: Simpson's paradox. A trend in combined data can reverse inside every subgroup. A treatment can look worse overall yet better within each hospital, simply because it was used more often in the hospital that treats the sickest patients. The lesson: when a mix of groups changes, aggregate numbers can mislead, so break results down by meaningful subgroups.",
          "Finally, missing data and bias. If half the survey responses are missing, who didn't answer? If only unhappy customers wrote reviews, the average rating is biased downward. Always ask what's not in the data."
        ]
      },
      {
        title: "Communicating with honesty",
        blocks: [
          "When you report, state the finding, the metric, the time frame and the limitations. Store B's return rate was 6 percent in the third quarter, twice Store A's 3 percent; we recommend reviewing B's return reasons; note that product mix differs between stores. That's specific, actionable and honest.",
          "A simple checklist to carry with you: Did I answer the question asked? Did I compare rates, not counts? Did I check outliers and medians? Am I claiming causation without evidence? Did I mention missing data and limitations? Five questions, thirty seconds, and most misleading conclusions never leave your desk."
        ]
      }
    ],
    summary: [
      "Validate results: answer the question asked and sanity-check totals, joins and filters.",
      "Correlation alone does not show causation; look for third factors and controlled comparisons.",
      "Compare rates or shares when group sizes differ.",
      "Means are pulled by outliers; check the median and the distribution.",
      "Aggregate trends can reverse within subgroups, which is Simpson's paradox; report limitations honestly."
    ]
  },
  {
    id: "d465.lec.review.m4", kind: "review", module: "M4", concepts: ["sheets-conditional-agg", "sheets-pivot", "sql-aggregate", "sql-subqueries-calcs", "interpret-results"], version: 1, difficulty: 2, prerequisites: [],
    title: "Exam review: performing data analysis",
    objectives: ["Recall the key distinctions for conditional functions, pivots, aggregation, subqueries and interpretation."],
    sources: ["cour-analyze"],
    chapters: [
      {
        title: "Spreadsheets",
        blocks: [
          "Quick review of module four, starting with spreadsheets.",
          "SUMIF: test range, criterion, sum range, with the sum range last. SUMIFS: the sum range first, then pairs of range and criterion, and all must be true.",
          "Operators go in quotes; join a cell with an ampersand. Ranges must be the same size.",
          "SUMPRODUCT multiplies row by row and adds the products.",
          { prompt: "In a pivot table, which function counts distinct customers?", answer: "COUNTUNIQUE. COUNTA counts non-empty cells, and COUNT counts numbers only." },
          "Pivot areas: Rows and Columns group, Values calculate, Filters restrict input. A calculated field of SUM divided by SUM gives a ratio of totals, not an average of ratios."
        ]
      },
      {
        title: "SQL and interpretation",
        blocks: [
          "COUNT star counts rows; COUNT of a column skips NULLs; COUNT DISTINCT counts unique values. AVG ignores NULLs.",
          "Order: FROM, WHERE, GROUP BY, HAVING, SELECT, ORDER BY, LIMIT. WHERE filters rows and can't hold aggregates; HAVING filters groups.",
          { prompt: "How do you find orders above the overall average total?", answer: "Compare total with a scalar subquery, or a WITH clause, that computes AVG of total." },
          "BigQuery division returns FLOAT64. SAFE_DIVIDE or NULLIF guards against dividing by zero. WITH names a step; temp tables last for the session.",
          "Interpretation: correlation is not causation; compare rates, not counts; check medians for outliers; watch for Simpson's paradox; state limitations."
        ]
      }
    ],
    summary: [
      "SUMIF sums last, SUMIFS sums first; SUMPRODUCT multiplies then adds.",
      "COUNT star, COUNT of a column, COUNT DISTINCT; WHERE before grouping, HAVING after.",
      "Subqueries and WITH clauses compare rows to aggregates; interpret with rates, medians and caution about causation."
    ]
  }
];
