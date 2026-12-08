// D465 lectures: Part 1, Module 3 (Aggregate Data for Analysis). Original content for listening.
export default [
  {
    id: "d465.lec.sheets-lookup", kind: "concept", module: "M3", concepts: ["sheets-lookup"], version: 1, difficulty: 2, prerequisites: ["sheets-text-format"],
    title: "Spreadsheet lookups: VLOOKUP, XLOOKUP and MATCH",
    objectives: [
      "Write an exact-match VLOOKUP and explain each argument.",
      "Diagnose N/A errors and wrong-but-plausible results.",
      "Use XLOOKUP or INDEX with MATCH when the key isn't in the first column."
    ],
    sources: ["cour-analyze", "gs-funcs"],
    chapters: [
      {
        title: "Why we look things up",
        blocks: [
          "Data rarely lives in one place. Your orders sheet has a product ID on every row, but the product's name and unit cost live on a separate products sheet. To work out the cost of each order, you need to bring the unit cost across, matching on product ID. That's a lookup.",
          "Think of a lookup like a phone book. You know the name, that's your search key. You find it in the alphabetical name column, then read across to the column with the number. VLOOKUP does exactly that, vertically, down the first column of a table."
        ]
      },
      {
        title: "VLOOKUP, argument by argument",
        blocks: [
          "VLOOKUP takes four arguments. First, the search key: the value you're looking for, like the product ID in cell B2. Second, the range: the table to search. Third, the index: which column of that range to return. Fourth, is sorted: whether to do an approximate match.",
          "Here's a full example, read aloud. Equals VLOOKUP, open parenthesis, B2, comma, Products exclamation mark dollar A dollar 2 colon dollar C dollar 300, comma, 3, comma, FALSE, close parenthesis. In plain words: take the product ID in B2, find it in the first column of the Products table from A2 to C300, and return the value from the third column of that table, which is unit cost. FALSE means exact match only.",
          { code: "=VLOOKUP(B2, Products!$A$2:$C$300, 3, FALSE)" },
          "Three rules hide inside that formula. Rule one: VLOOKUP only searches the first column of the range. If product ID were in column B of the products sheet, your range must start at column B. Rule two: the index counts from the left edge of the range, not from column A of the sheet. If your range is B through D, an index of 2 means column C. Rule three: lock the range with dollar signs before you fill the formula down, otherwise the range slides down one row with each copy and starts missing products.",
          { prompt: "Your VLOOKUP range is D2 through G50 and you use an index of 3. Which sheet column comes back?", answer: "Column F. The index counts from the left edge of the range, so D is 1, E is 2 and F is 3." }
        ]
      },
      {
        title: "Exact match, and the errors that matter",
        blocks: [
          "That fourth argument deserves its own warning. In Google Sheets, if you leave it out, is sorted defaults to TRUE, which means approximate match. Approximate match assumes the first column is sorted and returns the nearest smaller value when there's no exact match. For IDs, that's a disaster, because you get a real-looking cost for the wrong product, and no error to warn you. For IDs, always write FALSE.",
          "Approximate match does have a legitimate use: tiered tables. If you have a sorted table of sales thresholds and commission rates, approximate match finds the right tier for any sales amount, the largest threshold that doesn't exceed it.",
          { prompt: "Why is a missing fourth argument dangerous in a Google Sheets VLOOKUP on product IDs?", answer: "It defaults to TRUE, approximate match, which can return a plausible value for the wrong product instead of an error." },
          "Now the N/A error. It means no match was found. The usual suspects: a stray space in the key, so TRIM it; an ID stored as text in one sheet and as a number in the other, so convert one side; or a range that doesn't actually start at the key column. Notice how much of this is module two cleaning showing up again. Clean keys make lookups work. You can wrap the formula in IFERROR to show something friendlier, like Not found, but fix the cause first, or you'll hide real problems."
        ]
      },
      {
        title: "Looking left: XLOOKUP and INDEX MATCH",
        blocks: [
          "VLOOKUP can't look left of its key column. If the key is in column C and the value you want is in column A, VLOOKUP can't help without rearranging the sheet. Two alternatives can.",
          "XLOOKUP takes the search key, then the column to search, then the column to return, as separate ranges. Because the return column is its own argument, it can be anywhere, left or right. It also defaults to exact match, which removes the approximate-match trap.",
          "The classic alternative is INDEX with MATCH. MATCH, with a final argument of zero for exact match, finds the position of the key in a column, say row 17. INDEX then returns the value in row 17 of whichever column you name. Together they act like a lookup that can go in any direction.",
          "And there's HLOOKUP, the horizontal cousin of VLOOKUP, which searches across the first row instead of down the first column. You'll meet it less often, but the logic is the same, turned on its side."
        ]
      }
    ],
    summary: [
      "VLOOKUP searches the first column of a range and returns the value from the column at the given index.",
      "The index counts from the left edge of the range, starting at 1.",
      "Use FALSE for exact matching on IDs; in Sheets the default is TRUE, approximate match.",
      "N/A means no match: check spaces, text-versus-number keys and the range.",
      "XLOOKUP and INDEX with MATCH can return values to the left of the key column."
    ]
  },
  {
    id: "d465.lec.sql-joins", kind: "concept", module: "M3", concepts: ["sql-joins"], version: 1, difficulty: 2, prerequisites: ["sql-filter-sort", "sheets-lookup"],
    title: "Combining tables with SQL joins",
    objectives: [
      "Choose between INNER, LEFT, RIGHT and FULL OUTER joins.",
      "Use table aliases to keep column references clear.",
      "Predict row counts when keys repeat, and find unmatched rows."
    ],
    sources: ["cour-analyze", "bq-syntax"],
    chapters: [
      {
        title: "Joins are lookups for databases",
        blocks: [
          "A join is the database version of a lookup, but more powerful. Instead of pulling one column into one sheet, a join matches rows from two tables on a shared key and produces a new combined result.",
          "Picture two tables. Customers, with customer ID and name. Orders, with order ID, customer ID and total. The customer ID column appears in both. In orders, it's called a foreign key, because it points to another table's primary key. A join uses that shared key to line rows up.",
          "Here's how to say a join out loud. SELECT c dot name, o dot total, FROM customers AS c, INNER JOIN orders AS o, ON c dot customer ID equals o dot customer ID. The letters c and o are aliases, short nicknames given with AS. They make the query shorter and, more importantly, unambiguous: both tables have a customer ID column, so you must say whose."
        ]
      },
      {
        title: "Which join keeps which rows",
        blocks: [
          "The type of join decides what happens to rows without a match. An inner join keeps only rows where the key exists in both tables. Customers who never ordered disappear. Orders with an unknown customer disappear.",
          "A left join keeps every row from the left table, the one named first, after FROM. Where there's no match on the right, the right side's columns are filled with NULL. So a left join from customers to orders keeps every customer; those who never ordered show NULL for order ID and total.",
          "A right join is the mirror image, keeping every row from the right table. And a full outer join keeps every row from both sides, with NULLs filling whichever side is missing.",
          "A picture helps. Imagine two overlapping circles, a Venn diagram. Inner join is just the overlap. Left join is the whole left circle. Full outer join is both circles entirely.",
          { prompt: "You need a list of all customers, including those who never placed an order. Which join, from customers to orders?", answer: "A LEFT JOIN, with customers on the left. An inner join would silently drop customers without orders." }
        ]
      },
      {
        title: "Finding what's missing",
        blocks: [
          "A favorite pattern: finding unmatched rows, sometimes called an anti-join. Which customers have never ordered? Left join customers to orders, then add WHERE o dot order ID IS NULL. The left join keeps every customer; the IS NULL test keeps only the ones where no order matched.",
          { code: "SELECT c.customer_id, c.name\nFROM customers AS c\nLEFT JOIN orders AS o ON c.customer_id = o.customer_id\nWHERE o.order_id IS NULL;" },
          "Now a subtle trap. Suppose you left join customers to orders, and then write WHERE o dot total greater than 100. Customers with no orders have NULL total, and NULL greater than 100 isn't true, so they're filtered out. Your left join has quietly turned back into an inner join. If you want to keep all customers but only attach big orders, put that condition in the ON clause instead of the WHERE clause.",
          { prompt: "After a LEFT JOIN, what happens if you filter a right-table column in WHERE with a comparison like total greater than 100?", answer: "Unmatched rows have NULL there, fail the test and are removed, so the result behaves like an inner join." }
        ]
      },
      {
        title: "When joins multiply rows",
        blocks: [
          "Last big idea: row counts. If each customer appears once in customers but many times in orders, joining gives one row per order, so customers repeat. That's a one-to-many join, and it's usually what you want.",
          "But if the key repeats on both sides, a many-to-many join, every matching pair produces a row. Two rows for a key on the left and three on the right produce six rows. Sum a total after that and you'll double or triple count. If a joined total looks suspiciously large, check whether the key is unique on the side you expected.",
          "A quick sanity check after any join: count the rows before and after. If a left join from customers produces more rows than there are customers, the right table has repeated keys. That's not necessarily wrong, but you should know why."
        ]
      }
    ],
    summary: [
      "A join matches rows from two tables on a shared key; aliases keep column names unambiguous.",
      "INNER keeps matches only; LEFT keeps all left rows with NULLs for missing matches; FULL OUTER keeps everything.",
      "LEFT JOIN plus WHERE right key IS NULL finds unmatched rows.",
      "Filtering the right table in WHERE after a LEFT JOIN turns it into an inner join; put the condition in ON.",
      "Repeated keys multiply rows, so check row counts and uniqueness before summing."
    ]
  },
  {
    id: "d465.lec.review.m3", kind: "review", module: "M3", concepts: ["sheets-lookup", "sql-joins"], version: 1, difficulty: 2, prerequisites: [],
    title: "Exam review: combining data",
    objectives: ["Recall the key lookup and join distinctions."],
    sources: ["cour-analyze"],
    chapters: [
      {
        title: "High-yield distinctions",
        blocks: [
          "Quick review of module three: lookups and joins.",
          "VLOOKUP: search key, range, index, is sorted. It searches only the first column of the range. The index counts from the range's left edge.",
          "Use FALSE for exact match. In Google Sheets the default is TRUE, which silently returns the nearest smaller match.",
          "N/A means no match. Suspect spaces, text versus numbers, or the wrong range. Lock ranges with dollar signs before filling down.",
          { prompt: "Which lookup options can return a value from a column to the left of the key?", answer: "XLOOKUP, or INDEX combined with MATCH." },
          "Inner join keeps matches only. Left join keeps every left row, with NULLs where nothing matched. Full outer keeps everything from both.",
          "Unmatched rows: left join, then WHERE right key IS NULL.",
          "Filtering the right table in WHERE after a left join turns it into an inner join.",
          { prompt: "A key appears twice in one table and three times in the other. How many rows does an inner join produce for that key?", answer: "Six, one for every matching pair." }
        ]
      }
    ],
    summary: [
      "VLOOKUP: first-column key, index from the range's left edge, FALSE for exact match.",
      "Inner keeps matches; left keeps all left rows; IS NULL after a left join finds the unmatched.",
      "Repeated keys multiply rows."
    ]
  }
];
