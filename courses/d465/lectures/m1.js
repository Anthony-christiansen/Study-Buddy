// D465 lectures: orientation and Part 1, Module 1 (Organize Data for More Effective Analysis).
// Original explanatory content written for listening. Not official WGU or Coursera material.
export default [
  {
    id: "d465.lec.orientation", kind: "orientation", module: "M1", concepts: [], version: 1, difficulty: 1, prerequisites: [],
    title: "How this course fits together",
    objectives: [
      "Describe the nine modules of D465 and how the two parts connect.",
      "Explain how to use lectures alongside retrieval practice and boss battles."
    ],
    sources: ["cour-analyze", "cour-r"],
    chapters: [
      {
        title: "The big picture",
        blocks: [
          "Welcome to the listening track for D465, Data Applications. Before we get into any formulas or code, let's build a map, because a map is what lets you hang every later detail on the right hook.",
          "The course has two parts. Part one follows the Google course called Analyze Data to Answer Questions. It works in two tools you probably already know a little: spreadsheets, like Google Sheets, and SQL, the language for asking questions of databases. Part two follows Data Analysis with R Programming. It takes many of the same ideas, sorting, filtering, cleaning, summarizing, and visualizing, and does them in R, a programming language built for data.",
          "Part one has four modules. Module one is about organizing data: sorting and filtering, in a spreadsheet and in SQL. Module two is about formatting and adjusting data: text functions, type conversion, data validation, and cleaning. Module three is about combining data: lookups like VLOOKUP in a spreadsheet, and joins in SQL. Module four is about actually performing the analysis: conditional functions like SUMIF, pivot tables, SQL aggregation with GROUP BY, subqueries and temporary tables, and finally interpreting what your results do and do not mean.",
          "Part two has five modules. The first is about programming in general: what a programming language is and why analysts use one. The second is RStudio and the basics of R: vectors, data types, functions and packages. The third is working with data in R: data frames, the dplyr verbs, grouped summaries and cleaning. The fourth is visualization with ggplot2. And the fifth is documentation and reports with R Markdown."
        ]
      },
      {
        title: "One idea, three tools",
        blocks: [
          "Here's the single most useful idea for this whole course. Almost every task appears three times, once in each tool. Keeping only the rows you care about is a filter in a spreadsheet, a WHERE clause in SQL, and the filter function in R. Putting rows in order is Sort range in a spreadsheet, ORDER BY in SQL, and arrange in R. Summarizing by group is a pivot table in a spreadsheet, GROUP BY in SQL, and group_by followed by summarize in R.",
          "So when you learn a concept in one tool, deliberately ask yourself: what does this look like in the other two? That habit is called elaboration, and it is one of the best-supported ways to make learning stick. It also prepares you for questions that describe a task in plain words and ask which function or clause does it.",
          { prompt: "What are the three ways to keep only the rows you care about, one in each tool?", answer: "A filter in the spreadsheet, a WHERE clause in SQL, and the filter function in R." }
        ]
      },
      {
        title: "How to use these lectures",
        blocks: [
          "These lectures are for exposure and understanding. They are designed so you can learn while you drive, walk, or exercise. But listening is not the same as knowing. Study Buddy tracks what you have heard separately from what you have shown you can do. Finishing a lecture gives you a little experience, but it never counts toward mastery or exam readiness. Only answering questions correctly, without hints, on separate days, does that.",
          "During each lecture you'll hear a quick check. When you do, try to answer out loud or in your head before the answer comes. That small effort of retrieval is what strengthens memory. If you want more time to think, you can turn on thinking pauses in the player settings.",
          "After a lecture, the best next step is a short quiz on the same concept. Even five questions, answered right after listening and again a few days later, will do more for your exam than hearing the same lecture three times in a row."
        ]
      }
    ],
    summary: [
      "D465 has two parts: spreadsheets and SQL in part one, and R in part two, across nine modules.",
      "Most tasks appear in all three tools, so for each concept ask how it looks in the other two.",
      "Lectures build understanding; only practice answers count toward mastery and readiness.",
      "Answer the quick checks before you hear the answer, and follow a lecture with a short quiz."
    ]
  },
  {
    id: "d465.lec.sheets-sort-filter", kind: "concept", module: "M1", concepts: ["sheets-sort-filter"], version: 1, difficulty: 1, prerequisites: [],
    title: "Sorting and filtering in spreadsheets",
    objectives: [
      "Sort a whole range by one or more columns without breaking rows apart.",
      "Explain how filters hide rows without deleting them, and how that affects formulas.",
      "Choose between menu sorting and the SORT and FILTER functions."
    ],
    sources: ["cour-analyze", "gs-funcs"],
    chapters: [
      {
        title: "Why organizing comes first",
        blocks: [
          "Imagine you've just been handed a sheet with two thousand online orders. Each row is one order: an order ID, a date, a region, a product, a quantity, and revenue. Your manager asks a simple question: which region had our biggest orders last month? You can't answer that by staring at two thousand rows in whatever order they arrived. You need to organize first. And the two most basic ways to organize are sorting and filtering.",
          "Sorting changes the order of rows. Filtering changes which rows you can see. Keep those two verbs straight, order versus visibility, and half the questions in this module get easier."
        ]
      },
      {
        title: "Sorting without breaking your data",
        blocks: [
          "The most important rule of sorting is this: a row is a record, and a record must stay together. If you select only the revenue column and sort it, the revenue values move but the region and product values beside them don't. Order number one hundred and four now shows somebody else's revenue. Nothing warns you. The sheet just quietly becomes wrong.",
          "The safe way is to sort the whole range. In Google Sheets, select the full table including the header row, then choose Data, then Sort range, and tick the box that says the data has a header row. Now each row moves as a unit.",
          "Think of it like a deck of index cards, one card per order. Sorting the deck reorders whole cards. Sorting a single column is like tearing one line off every card and shuffling just those strips. You'd never do that with cards, so don't do it with columns.",
          "Next, multi-level sorting. Suppose you sort by region from A to Z, and then add a second sort column, revenue from Z to A, which means largest first. The first key wins. Rows are grouped by region, and the second key only matters when two rows tie on the first one. So within the East region, orders appear from largest revenue to smallest, and then the North region starts over with its own largest order.",
          { prompt: "You sort by region, then by revenue descending. What does the revenue sort actually do?", answer: "It only breaks ties. Within each region, rows are ordered from highest to lowest revenue; it never moves a row into a different region's block." },
          "One more detail. Sort range rearranges the actual sheet. If you'd rather leave the original data alone, the SORT function returns a sorted copy somewhere else. You might write SORT, open parenthesis, A2 through F2000, comma, 6, comma, FALSE. That means: sort this range by its sixth column, not ascending, so largest first. The result is live. If the source data changes, the sorted copy updates."
        ]
      },
      {
        title: "Filtering: hiding is not deleting",
        blocks: [
          "Now filtering. When you turn on a filter, small icons appear in the header row. Choose the region column and keep only West, and every non-West row disappears from view. But here's the part that trips people up. Those rows have not been deleted. They're hidden. They are still in the sheet, still have row numbers, and are still included in ordinary formulas.",
          "So if you filter to West and then look at a formula that says SUM of F2 through F2000, it still adds up all regions, not just West. The filter changed what you see, not what the formula reads. If you want a total that respects hidden rows, use SUBTOTAL with function code 109, which sums only the visible rows.",
          { prompt: "You filter a sheet to show only the West region. Does SUM over the full column now give the West total?", answer: "No. Filtered rows are hidden, not deleted, so SUM still includes every region. SUBTOTAL with code 109 sums only visible rows." },
          "There's also a FILTER function. FILTER, open parenthesis, the range, comma, a condition such as the region column equals West, close parenthesis. Like SORT, it leaves the source untouched and returns a new live range containing only matching rows. You can even wrap one inside the other: SORT of FILTER gives you just the West orders, largest first, in a separate place, while the raw data stays exactly as it arrived.",
          "When should you use which? Use the menu sort and filter when you're exploring and want to look around quickly. Use the SORT and FILTER functions when you're building something other people will reuse, like a report tab, because the logic is written down in the formula and updates automatically."
        ]
      },
      {
        title: "Common mistakes and how to spot them",
        blocks: [
          "Let's collect the traps. Trap one: sorting a single column, which scrambles your records. Check by spot-reading a few rows after any sort. Does each order ID still have a believable date, region and amount?",
          "Trap two: forgetting the header row. If you don't tell Sheets the data has a header, the word Revenue gets sorted in among the numbers, and your header might end up in the middle of the table.",
          "Trap three: assuming hidden rows are gone. Filters hide; they don't delete, and plain SUM still counts hidden rows.",
          "Trap four: numbers stored as text. If revenue was imported as text, sorting puts one hundred before twenty, because text sorts character by character. That's a cleaning problem we'll handle in module two, but sorting is often where you first notice it."
        ]
      }
    ],
    summary: [
      "Sorting changes row order; filtering changes which rows are visible.",
      "Always sort the whole range with a header row so each record stays together.",
      "In a multi-level sort the first key wins and later keys only break ties.",
      "Filtered rows are hidden, not deleted; SUM still includes them, and SUBTOTAL with 109 does not.",
      "SORT and FILTER functions return live copies and leave the source data untouched."
    ]
  },
  {
    id: "d465.lec.sql-filter-sort", kind: "concept", module: "M1", concepts: ["sql-filter-sort"], version: 1, difficulty: 2, prerequisites: ["sheets-sort-filter"],
    title: "Filtering and sorting in SQL",
    objectives: [
      "Write WHERE conditions with comparison operators, AND, OR, IN, BETWEEN and LIKE.",
      "Predict how AND and OR combine without parentheses.",
      "Handle NULL correctly and sort results with ORDER BY and LIMIT."
    ],
    sources: ["cour-analyze", "bq-syntax"],
    chapters: [
      {
        title: "From spreadsheet filters to WHERE",
        blocks: [
          "In a spreadsheet, you filter by clicking. In SQL, you filter by writing a sentence. That sentence is the WHERE clause, and it's where most of your real analytical precision comes from.",
          "A basic query reads almost like English. SELECT order ID, state, and total, FROM the orders table, WHERE total is greater than one hundred. SELECT says which columns you want. FROM says which table. WHERE says which rows survive. Any row where the condition is true is kept. Any row where it's false, or unknown, is dropped.",
          { code: "SELECT order_id, state, total\nFROM orders\nWHERE total > 100;" },
          "Unlike a spreadsheet filter, nothing is hidden or deleted in the table itself. A query returns a new result. The orders table is exactly the same afterward. That's comforting: you can't break your data by reading it."
        ]
      },
      {
        title: "Combining conditions: AND, OR and precedence",
        blocks: [
          "You can combine conditions. AND means both must be true. OR means at least one must be true. Here's where people slip. AND binds more tightly than OR, the same way multiplication binds more tightly than addition in arithmetic.",
          "Say you want orders over one hundred dollars from Colorado or Utah. If you write WHERE state equals CO, OR state equals UT, AND total greater than one hundred, SQL reads that as: Colorado orders of any size, or Utah orders over one hundred. The dollar filter only sticks to Utah. Your Colorado results will include five dollar orders, and the query won't complain.",
          { prompt: "In WHERE A OR B AND C, which two conditions are grouped together first?", answer: "B and C. AND binds tighter than OR, so it means A OR (B AND C)." },
          "The fix is parentheses: WHERE, open parenthesis, state equals CO OR state equals UT, close parenthesis, AND total greater than one hundred. Even better, use IN. WHERE state IN, open parenthesis, CO, UT, close parenthesis, AND total greater than one hundred. IN means equals any value in this list. It's shorter, easier to read, and removes the precedence trap entirely.",
          { code: "SELECT order_id, state, total, order_date\nFROM orders\nWHERE total > 100 AND state IN ('CO', 'UT')\nORDER BY order_date DESC;" },
          "A memory aid: when you see OR in a WHERE clause next to an AND, reach for parentheses or IN by reflex, like reaching for a seatbelt."
        ]
      },
      {
        title: "Ranges, patterns and NULL",
        blocks: [
          "Three more filter tools. BETWEEN handles ranges, and it includes both ends. WHERE total BETWEEN 50 AND 100 keeps fifty, keeps one hundred, and keeps everything in between. Think of BETWEEN as greater than or equal to, and less than or equal to, packed into one word.",
          "LIKE handles patterns in text. The percent sign stands for any run of characters, including none. The underscore stands for exactly one character. So WHERE name LIKE R e percent finds Reed, Reyes and just Re. WHERE code LIKE A underscore 1 finds A B 1 and A 7 1, three characters starting with A and ending in 1.",
          "And then there's NULL, which means a value is missing or unknown. NULL is not zero and it's not an empty string. It's unknown, and comparing anything to unknown gives unknown. So WHERE phone equals NULL matches nothing at all, not even the rows where phone is missing. The correct test is WHERE phone IS NULL, or IS NOT NULL.",
          { prompt: "Why does WHERE phone = NULL return no rows?", answer: "Because comparing anything to NULL gives unknown, not true. You must write IS NULL or IS NOT NULL." },
          "A helpful analogy: NULL is a sealed envelope. You can't say the envelope equals five, and you can't say it doesn't. You can only say whether there's an envelope there or not."
        ]
      },
      {
        title: "Sorting and limiting the result",
        blocks: [
          "Once the right rows survive, ORDER BY puts them in order. ORDER BY total DESC sorts from highest to lowest; ascending, ASC, is the default. Just like a multi-level spreadsheet sort, you can list several columns. ORDER BY state, then total DESC, groups by state alphabetically and then sorts each state's orders from largest to smallest. The first key wins; later keys break ties.",
          "LIMIT caps how many rows come back. ORDER BY total DESC, LIMIT 10, is the classic top-ten query. Be careful: LIMIT without ORDER BY gives you some ten rows, not the top ten, because a table has no guaranteed order.",
          "Finally, keep the logical order in mind. SQL runs FROM first, then WHERE, then the later steps, and ORDER BY and LIMIT run last. So WHERE filters rows before anything is sorted. That's why sorting never changes which rows are included; it only changes their order."
        ]
      }
    ],
    summary: [
      "WHERE keeps rows where the condition is true; the table itself never changes.",
      "AND binds tighter than OR, so use parentheses or IN when mixing them.",
      "BETWEEN includes both ends; LIKE uses percent for any run of characters and underscore for exactly one.",
      "NULL means unknown: test it with IS NULL or IS NOT NULL, never with equals.",
      "ORDER BY sorts the final result, DESC for largest first, and LIMIT only means top N after an ORDER BY."
    ]
  },
  {
    id: "d465.lec.review.m1", kind: "review", module: "M1", concepts: ["sheets-sort-filter", "sql-filter-sort"], version: 1, difficulty: 1, prerequisites: [],
    title: "Exam review: organizing data",
    objectives: ["Recall the key distinctions for sorting and filtering in spreadsheets and SQL."],
    sources: ["cour-analyze"],
    chapters: [
      {
        title: "High-yield distinctions",
        blocks: [
          "This is a fast review of module one. No new ideas, just the distinctions that most often decide a question.",
          "Sorting changes order. Filtering changes visibility. In a spreadsheet, always sort the whole range with the header row ticked, or your records get scrambled.",
          "Multi-level sort: the first key wins, later keys only break ties.",
          "Spreadsheet filters hide rows; they don't delete them. Plain SUM still includes hidden rows. SUBTOTAL with 109 counts only what's visible.",
          "SORT and FILTER functions return live copies and leave the source alone.",
          { prompt: "Which SQL clause filters rows, and which one sorts them?", answer: "WHERE filters rows; ORDER BY sorts the result." },
          "In SQL, AND binds tighter than OR. When you mix them, use parentheses or IN.",
          "BETWEEN is inclusive at both ends. In LIKE, percent is any number of characters, underscore is exactly one.",
          "NULL is unknown. Use IS NULL, never equals NULL.",
          { prompt: "What's wrong with using LIMIT 10 without ORDER BY to get the top ten orders?", answer: "Without ORDER BY there's no guaranteed order, so you get an arbitrary ten rows, not the ten largest." }
        ]
      }
    ],
    summary: [
      "Sort the whole range; first key wins; filters hide rather than delete.",
      "WHERE filters, ORDER BY sorts, LIMIT caps after sorting.",
      "Parentheses or IN for mixed AND and OR; IS NULL for missing values."
    ]
  }
];
