// D465 lectures: Part 2, Module R3 (Working with Data in R). Original content for listening.
export default [
  {
    id: "d465.lec.r-dataframes", kind: "concept", module: "R3", concepts: ["r-dataframes"], version: 1, difficulty: 1, prerequisites: ["r-basics"],
    title: "Data frames, tibbles and importing data",
    objectives: [
      "Describe a data frame as a list of equal-length columns.",
      "Import data and inspect it with head, str, glimpse, colnames and summary.",
      "Access rows and columns with dollar signs and square brackets."
    ],
    sources: ["cour-r", "r4ds", "readxl"],
    chapters: [
      {
        title: "Tables in R",
        blocks: [
          "In a spreadsheet, data lives in a grid. In R, the same grid is called a data frame. Formally, a data frame is a list of vectors that all have the same length. Each vector is a column, and each position across the vectors is a row. Column one's fifth value and column two's fifth value belong to the same observation, just like a spreadsheet row.",
          "That equal-length rule matters. Data frame, open parenthesis, x equals 1 to 3, comma, y equals c of a, b, c, works: two columns of three values. Try to give one column three values and another two, and R refuses, unless one length divides evenly into the other and it can recycle.",
          "A tibble is the tidyverse's modern data frame. It behaves the same for almost everything you'll do, with friendlier printing. For a large table, a tibble shows only the first ten rows and as many columns as fit on screen, and it labels each column with its type, like dbl for double or chr for character, so you never flood your console with ten thousand rows."
        ]
      },
      {
        title: "Getting data in",
        blocks: [
          "You'll usually import data rather than type it. From readr, part of the tidyverse, read underscore csv of the file name reads a comma-separated file into a tibble. For Excel files, use read underscore excel from the readxl package. R and its packages also come with practice datasets: the data function loads built-in ones like mtcars and ToothGrowth, ggplot2 provides diamonds, and the palmerpenguins package provides penguins.",
          "Imagine you've loaded hotel bookings: hotels, assignment arrow, read underscore csv of hotel bookings dot csv. The first thing to do is look before you touch anything."
        ]
      },
      {
        title: "Inspecting a data frame",
        blocks: [
          "R gives you a set of looking tools. Head shows the first six rows. Str, short for structure, lists every column with its type and first values. Glimpse, from dplyr, does the same in a tidier, sideways layout. Colnames lists the column names. Nrow and ncol give the number of rows and columns, and dim gives both at once. Summary gives quick statistics for each column: minimum, quartiles, median, mean and maximum for numbers, and a count of NAs if any exist.",
          "For a fuller first look, the skimr package's skim underscore without underscore charts gives counts, missing values and summary statistics for every column in one table.",
          { prompt: "Which function tells you how many rows a data frame has, and which gives rows and columns together?", answer: "nrow gives the number of rows; dim gives rows and columns together." },
          "Why bother? Because types decide what you can do. If a date column was read as character, you can't sort it chronologically or extract months until you convert it. If a price column contains the text N slash A, it was read as character and mean won't work. Look first, then clean."
        ]
      },
      {
        title: "Reaching into a data frame",
        blocks: [
          "To pull out one column, use the dollar sign: hotels, dollar, lead underscore time, gives the lead time column as a vector. Then summary of that, or mean of that with na dot rm equals TRUE. Double square brackets with the column name in quotes do the same thing.",
          "Single square brackets take a row and a column, separated by a comma, in that order: row first, column second. Df, square bracket, 2, comma, close bracket, is row 2 with all columns, because the empty column slot means all. Df, square bracket, comma, 2, is column 2 with all rows.",
          { prompt: "What does df of 2 comma, with nothing after the comma, return?", answer: "The second row, with all columns. Rows come before the comma, columns after." },
          "One more R habit to remember: names are case-sensitive. If the column is lead underscore time in small letters, hotels dollar Lead underscore Time returns NULL, nothing, and that silence can be confusing. Use colnames to check the exact spelling."
        ]
      }
    ],
    summary: [
      "A data frame is a list of equal-length column vectors; a tibble is the tidyverse version with friendlier printing.",
      "read_csv imports CSV files; read_excel from readxl imports Excel; data loads built-in datasets.",
      "Inspect with head, str, glimpse, colnames, nrow, ncol, dim, summary or skim_without_charts.",
      "df dollar column extracts a column; df of row comma column selects rows before the comma and columns after.",
      "Column names are case-sensitive, so check them with colnames."
    ]
  },
  {
    id: "d465.lec.r-dplyr-verbs", kind: "concept", module: "R3", concepts: ["r-dplyr-verbs"], version: 1, difficulty: 2, prerequisites: ["r-dataframes"],
    title: "dplyr verbs and the pipe",
    objectives: [
      "Use filter, select, arrange, mutate and rename.",
      "Chain steps with the pipe and read pipelines aloud.",
      "Avoid the common equals and NA mistakes in filter."
    ],
    sources: ["cour-r", "dplyr", "r4ds"],
    chapters: [
      {
        title: "Five verbs that do most of the work",
        blocks: [
          "dplyr gives you a small set of verbs, each doing one job on a data frame. Learn these five and you can do most everyday transformations.",
          "Filter keeps rows that meet conditions. It's the WHERE clause of R. Select keeps the columns you name, like the column list after SELECT in SQL. Arrange sorts rows, like ORDER BY. Mutate adds new columns or changes existing ones. And rename changes column names.",
          "Every verb takes the data frame first, then instructions, and returns a new data frame. Nothing is changed in place. If you want to keep the result, assign it to a name.",
          { prompt: "Which dplyr verb matches SQL's WHERE, and which matches ORDER BY?", answer: "filter matches WHERE; arrange matches ORDER BY." }
        ]
      },
      {
        title: "Filter and arrange in detail",
        blocks: [
          "Filter of orders, comma, total greater than 100, keeps rows where total exceeds one hundred. Add more conditions with commas: filter of orders, total greater than 100, comma, region double equals East. A comma between conditions means AND; both must be true. For OR, use the vertical bar. And to test membership, percent in percent: region percent in percent c of East and West.",
          "Two classic mistakes. First, writing filter of x equals 5 with a single equals sign. Inside filter you're comparing, so you need double equals. Single equals is for naming arguments, and R will give you an error that hints at exactly this. Second, missing values: filter drops any row where the condition is NA, not just where it's FALSE. That's usually fine, but it means rows with missing totals vanish from a filter on total.",
          "Arrange of orders, comma, total, sorts from smallest to largest. For largest first, wrap the column in desc: arrange of orders, comma, desc of total. Several columns break ties in order, just like everywhere else in this course."
        ]
      },
      {
        title: "Mutate, select and rename",
        blocks: [
          "Mutate creates columns from existing ones. Mutate of orders, comma, margin equals total minus cost, adds a margin column and keeps all the others. If you only want the new columns, transmute does that.",
          "Select of orders, comma, order underscore ID, total, margin, keeps just those three columns in that order. A minus sign drops a column: select of orders, minus notes. Helpers like starts underscore with let you pick columns by name pattern.",
          "Rename uses new name equals old name: rename of orders, comma, order underscore total equals total. And rename underscore with applies a function to many names at once, such as making them all lower case. For cleaning messy names wholesale, the janitor package's clean underscore names is even easier, and we'll meet it in the cleaning lecture.",
          "Watch the order of steps: if you select away a column and then try to mutate using it, R can't find it. Plan the pipeline so each step has what it needs."
        ]
      },
      {
        title: "The pipe",
        blocks: [
          "Writing one verb inside another gets messy fast. The pipe fixes that. It takes the result on its left and passes it as the first argument to the function on its right. There are two: the native pipe, a vertical bar followed by a greater-than sign, and the older magrittr pipe from the tidyverse, percent, greater than, percent. In everyday use they work the same way.",
          "Read the pipe aloud as the word then. Orders, then filter where total is over one hundred, then mutate a margin column as total minus cost, then select order ID, total and margin, then arrange by descending margin. Five steps, top to bottom, in the order they happen.",
          { code: "orders |>\n  filter(total > 100) |>\n  mutate(margin = total - cost) |>\n  select(order_id, total, margin) |>\n  arrange(desc(margin))" },
          { prompt: "What does the pipe do with the result on its left?", answer: "It passes it as the first argument of the function on its right, so each step feeds the next." },
          "Compare that with SQL. The same task is a SELECT with a calculated column, FROM orders, WHERE total over one hundred, ORDER BY margin descending. Same logic, different grammar. If you can say what you want in plain words, you can write it in either."
        ]
      }
    ],
    summary: [
      "filter keeps rows, select keeps columns, arrange sorts, mutate adds or changes columns, rename renames.",
      "In filter, commas mean AND, double equals compares, and rows where the condition is NA are dropped.",
      "arrange with desc sorts largest first; mutate keeps all columns while transmute keeps only new ones.",
      "The pipe passes the left result as the first argument of the next function; read it as then.",
      "Verbs return new data frames; assign the result to keep it."
    ]
  },
  {
    id: "d465.lec.r-grouped-summaries", kind: "concept", module: "R3", concepts: ["r-grouped-summaries"], version: 1, difficulty: 2, prerequisites: ["r-dplyr-verbs"],
    title: "Grouped summaries with group_by and summarize",
    objectives: [
      "Summarize data by group with group_by and summarize.",
      "Use n, n_distinct, mean, sum, min, max and count.",
      "Compute basic statistics such as standard deviation and correlation."
    ],
    sources: ["cour-r", "dplyr", "r4ds"],
    chapters: [
      {
        title: "From rows to answers",
        blocks: [
          "So far our verbs keep one row per observation. Summarize is different: it collapses rows into a summary. Summarize of hotels, comma, avg underscore lead equals mean of lead time, na dot rm equals TRUE, returns a single row with the average lead time across all bookings.",
          "Group underscore by is what makes summarize powerful. It tells R to treat the data as separate groups, and summarize then produces one row per group. Hotels, then group by hotel, then summarize average lead time and bookings equals n. If there are two hotel types, you get two rows, each with its own average and count.",
          { code: "hotels |>\n  group_by(hotel) |>\n  summarize(avg_lead = mean(lead_time, na.rm = TRUE), bookings = n())" },
          "This is the third time you've seen this idea. In a spreadsheet, a pivot table with hotel in Rows and average lead time in Values. In SQL, SELECT hotel, AVG of lead time, FROM hotels, GROUP BY hotel. In R, group by then summarize. Same question, three grammars."
        ]
      },
      {
        title: "Summary functions",
        blocks: [
          "Inside summarize you can use any function that turns many values into one. Mean, median, sum, min and max you know. N, with empty parentheses, counts the rows in each group. N underscore distinct of a column counts unique values, like the number of different customers in each region.",
          "Grouping by two columns gives one row per combination. Group by hotel and arrival year, and you get a row for each hotel in each year.",
          "There's also a shortcut. Count of hotels, comma, hotel, is the same as group by hotel then summarize n equals n. Quick and readable when all you need is how many.",
          { prompt: "Without group_by, how many rows does summarize return?", answer: "One row, summarizing the whole data frame." },
          "Don't forget na dot rm equals TRUE. If even one lead time in a group is missing, mean without it returns NA for that entire group, and you might wrongly conclude the group has no data."
        ]
      },
      {
        title: "Grouping pitfalls and basic statistics",
        blocks: [
          "Two subtleties. First, mutate after group by doesn't collapse rows. It calculates within each group but keeps every row. That's actually useful: mutate a column equal to each booking's lead time minus its hotel's average, and every row learns how it compares with its own group. Second, grouping sticks around. If you continue a pipeline after a grouped mutate, later steps still work per group. Call ungroup when you're done with groups.",
          "A few statistics functions round out your toolkit. SD gives the standard deviation, a measure of spread: how far values typically sit from the mean. Cor gives the correlation between two numeric columns, from minus one to plus one. Near plus one, they rise together; near minus one, one rises as the other falls; near zero, no straight-line relationship. And remember the last module: correlation alone is not causation.",
          "The Google course also introduces a bias function from the SimDesign package. Bias, comparing actual values with predicted values, tells you whether predictions are systematically too high or too low. An average error near zero means little bias.",
          { prompt: "What does cor return when two variables have a strong positive straight-line relationship?", answer: "A value close to plus one." }
        ]
      }
    ],
    summary: [
      "summarize collapses rows; with group_by it returns one row per group.",
      "n counts rows, n_distinct counts unique values; count is shorthand for group_by then summarize n.",
      "Use na.rm equals TRUE, or one NA makes a whole group's mean NA.",
      "mutate after group_by computes within groups but keeps all rows; ungroup when finished.",
      "sd measures spread, cor measures straight-line association from minus one to one."
    ]
  },
  {
    id: "d465.lec.r-tidy-clean", kind: "concept", module: "R3", concepts: ["r-tidy-clean"], version: 1, difficulty: 2, prerequisites: ["r-dplyr-verbs"],
    title: "Cleaning and reshaping: janitor, tidyr and missing values",
    objectives: [
      "Describe tidy data.",
      "Clean names with clean_names and handle NA with drop_na.",
      "Split and combine columns, and reshape with pivot_longer and pivot_wider."
    ],
    sources: ["cour-r", "tidyr", "janitor", "r4ds"],
    chapters: [
      {
        title: "What tidy data means",
        blocks: [
          "Tidy data follows three rules. Each variable is a column. Each observation is a row. Each value is a cell. It sounds obvious, but a lot of real data breaks these rules, especially data designed to be read by people rather than analyzed by code.",
          "A typical example: a sales sheet with a region column and then four columns called Q1, Q2, Q3 and Q4. Easy to read. But quarter is really a variable, and here it's spread across four column names instead of living in its own column. That makes it hard to filter by quarter or plot sales over time. Tidyr is the package that fixes shapes like this."
        ]
      },
      {
        title: "Cleaning names and missing values",
        blocks: [
          "Start with column names. Imported files often have names like Order Date with a space, or Total Price with a dollar sign. Clean underscore names from the janitor package converts them all to consistent snake case: Order Date becomes order underscore date. One function, and every later step gets easier to type.",
          "Next, missing values. Drop underscore na of df removes every row that has an NA in any column. That's a blunt tool. If a notes column is mostly empty, you could throw away most of your data. Drop underscore na of df, comma, total, only drops rows where total is missing. Be deliberate: decide which columns must be complete for your question.",
          { prompt: "What's the risk of calling drop_na with no columns named?", answer: "It drops rows with NA in any column, including irrelevant ones, which can silently remove a lot of valid data." },
          "Other cleaning helpers from the course: distinct removes duplicate rows, and rename and rename with fix individual names. The theme is the same as in spreadsheets and SQL: standardize names, handle missing values honestly, remove duplicates, then check your work."
        ]
      },
      {
        title: "Separating and uniting columns",
        blocks: [
          "Sometimes one column holds two pieces of information. A full name column with first and last names. Separate splits it: separate of df, comma, full underscore name, comma, into equals c of first and last, comma, sep equals a space. Now there are two columns.",
          "Unite does the reverse. Unite of df, comma, full underscore name, comma, first, comma, last, comma, sep equals a space, glues two columns into one.",
          "If this feels familiar, it should. It's SPLIT and CONCATENATE from the spreadsheet module, and SUBSTR and CONCAT from SQL."
        ]
      },
      {
        title: "Reshaping: longer and wider",
        blocks: [
          "Now the big one. Pivot underscore longer turns columns into rows. Back to the sales sheet: four regions, and columns Q1 to Q4. Pivot longer, with cols equals Q1 colon Q4, names underscore to equals quarter, and values underscore to equals sales. The four quarter column names go into a new column called quarter, and their numbers go into a new column called sales.",
          { code: "sales_wide |>\n  pivot_longer(cols = Q1:Q4, names_to = \"quarter\", values_to = \"sales\")" },
          "How many rows result? Each of the four regions now has one row per quarter, so four regions times four quarters is sixteen rows, with three columns: region, quarter and sales. That's tidy: one row per region per quarter.",
          { prompt: "A table has 5 rows and 3 month columns. After pivot_longer on the month columns, how many rows?", answer: "15: five rows times three months." },
          "Pivot underscore wider goes the other way, turning row values into column names. It's handy for presentation tables, when people want to see quarters side by side.",
          "A memory aid: longer makes more rows, so the table gets longer; wider makes more columns, so it gets wider. The names tell you the shape of the result."
        ]
      }
    ],
    summary: [
      "Tidy data: each variable a column, each observation a row, each value a cell.",
      "clean_names converts names to snake_case; drop_na with no columns drops rows missing anything.",
      "separate splits one column into several; unite combines them.",
      "pivot_longer turns columns into rows; rows times pivoted columns gives the new row count.",
      "pivot_wider turns row values into columns; longer means more rows, wider means more columns."
    ]
  },
  {
    id: "d465.lec.review.r3", kind: "review", module: "R3", concepts: ["r-dataframes", "r-dplyr-verbs", "r-grouped-summaries", "r-tidy-clean"], version: 1, difficulty: 2, prerequisites: [],
    title: "Exam review: working with data in R",
    objectives: ["Recall the key data frame, dplyr, summary and tidying distinctions."],
    sources: ["cour-r"],
    chapters: [
      {
        title: "High-yield distinctions",
        blocks: [
          "Quick review of working with data in R.",
          "A data frame is a list of equal-length columns. Tibbles print the first ten rows of a large table and show column types.",
          "Inspect with head, str, glimpse, colnames, nrow, dim and summary. Df of row comma column: rows before the comma, columns after.",
          "filter keeps rows, select keeps columns, arrange sorts, mutate adds columns, rename renames. Double equals inside filter. Commas mean AND. Rows with NA conditions are dropped.",
          { prompt: "In a pipeline, how should you read the pipe symbol?", answer: "As then: take this result, then do the next step." },
          "group_by plus summarize gives one row per group. n counts rows, n_distinct counts unique values. Use na.rm equals TRUE.",
          "mutate after group_by keeps all rows. ungroup when done.",
          "Tidy data: variables in columns, observations in rows. clean_names standardizes names. drop_na without columns drops a lot.",
          { prompt: "Which tidyr function turns quarter columns Q1 to Q4 into a single quarter column?", answer: "pivot_longer." }
        ]
      }
    ],
    summary: [
      "Inspect before transforming; rows before the comma, columns after.",
      "Five dplyr verbs plus the pipe; group_by with summarize for per-group results.",
      "Tidy data, clean_names, careful drop_na, and pivot_longer for more rows."
    ]
  }
];
