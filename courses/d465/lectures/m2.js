// D465 lectures: Part 1, Module 2 (Format and Adjust Data). Original content for listening.
export default [
  {
    id: "d465.lec.sheets-text-format", kind: "concept", module: "M2", concepts: ["sheets-text-format"], version: 1, difficulty: 1, prerequisites: ["sheets-sort-filter"],
    title: "Cleaning text and formats in spreadsheets",
    objectives: [
      "Clean text with TRIM, case functions, LEFT, RIGHT, MID, LEN, SPLIT and CONCATENATE.",
      "Recognize numbers and dates stored as text, and convert them.",
      "Use conditional formatting to make problems visible without changing values."
    ],
    sources: ["cour-analyze", "gs-funcs"],
    chapters: [
      {
        title: "Dirty data is normal",
        blocks: [
          "Here's a truth every analyst learns early: real data arrives messy. Names typed with extra spaces. States written as Colorado, colorado and C O. Product codes glued to region codes. Prices that look like numbers but are secretly text. Module two is about fixing that before it fools you.",
          "Why does it matter so much? Because a computer compares values exactly. To you, Maria Lopez and Maria Lopez with a trailing space are the same person. To a spreadsheet, they're two different values. A count of customers comes out too high, a lookup fails, and a pivot table shows two rows for one person. Cleaning is not cosmetic. It decides whether your numbers are right."
        ]
      },
      {
        title: "The text toolkit",
        blocks: [
          "Let's go through the toolkit. TRIM removes spaces at the start and end of text, and it also collapses runs of repeated spaces inside the text down to one. So two spaces, maria, two spaces, LOPEZ, one space, becomes maria, one space, LOPEZ.",
          "Next, the case functions. UPPER makes everything capitals, LOWER makes everything small letters, and PROPER capitalizes the first letter of each word. PROPER of TRIM of that messy name gives you Maria Lopez, nicely formatted. Notice the nesting. Spreadsheets evaluate from the inside out: TRIM runs first, then PROPER works on its result. Like opening nested boxes, you always start with the innermost one.",
          "Then the extraction functions. LEFT takes characters from the start: LEFT of C O dash 2 2 9 1, comma, 2, gives C O. RIGHT takes characters from the end: RIGHT of the same text, comma, 4, gives 2 2 9 1. MID takes characters from the middle, and it needs a starting position and a length. Positions start at 1, not zero. So MID of that text, comma 4, comma 4, starts at the fourth character and takes four, which is again 2 2 9 1.",
          { prompt: "In MID, what is the position of the very first character?", answer: "Position 1. Spreadsheet text positions start at 1, so a start of 0 is an error." },
          "LEN counts characters, which is a great quality check. If every product code should be six characters, a LEN that returns seven tells you something is wrong, often a stray space. Run LEN after TRIM, not before, or you'll count the spaces you meant to remove.",
          "SPLIT goes the other way: it breaks one cell into several, using a delimiter. SPLIT of C O dash 2 2 9 1, comma, dash, puts C O in one cell and 2 2 9 1 in the next. And CONCATENATE, or the ampersand operator, joins pieces back together. LEFT of A2 comma 2, ampersand, a dash, ampersand, PROPER of TRIM of B2, builds a clean label like C O dash Maria Lopez."
        ]
      },
      {
        title: "Numbers and dates that are secretly text",
        blocks: [
          "Now one of the sneakiest problems. A number stored as text looks like a number, but it behaves like a word. Two symptoms give it away. First, sorting is alphabetical: one hundred comes before twenty, because the character 1 comes before the character 2. Second, SUM skips it, so your total is too low and nothing warns you. Text values also usually line up on the left of the cell, while true numbers line up on the right, which is a quick visual clue.",
          "The fixes: the VALUE function converts text digits into a real number. DATEVALUE converts date text into a real date. Or select the column and use Format, Number, to tell Sheets how to treat it. Once they're real numbers, sorting and summing behave.",
          { prompt: "Name two symptoms that a column of prices is stored as text.", answer: "It sorts alphabetically, with 100 before 20, and SUM ignores the values. Text also tends to align left." },
          "One important distinction. Formatting changes how a value looks, not what it is. Formatting 0.25 as a percentage shows 25 percent, but the stored value is still 0.25. Formatting a date to show the month name doesn't change the underlying date. Keep that in mind; it comes back when we talk about unit conversion."
        ]
      },
      {
        title: "Conditional formatting: making problems visible",
        blocks: [
          "Conditional formatting colors cells that meet a rule. Format, Conditional formatting, then a rule like: cell is empty, or text contains, or a custom formula such as LEN of A2 is not equal to six. Bad values light up, and you can see your cleaning targets at a glance.",
          "Like regular formatting, conditional formatting changes appearance only. It never changes a value, never deletes a row, and doesn't fix anything by itself. Think of it as a highlighter pen, not an eraser.",
          "A good cleaning workflow in a spreadsheet goes like this. First, make a copy, or work in new columns, so the raw data survives. Second, spot problems with sorting, filters, LEN and conditional formatting. Third, fix them with TRIM, case functions, VALUE and friends. Fourth, check the result again, for example by counting distinct values to make sure Colorado now appears once, not three times."
        ]
      }
    ],
    summary: [
      "Computers compare values exactly, so stray spaces and inconsistent case create false duplicates.",
      "TRIM removes outer spaces and collapses inner repeats; UPPER, LOWER and PROPER standardize case.",
      "LEFT, RIGHT and MID extract by position, which starts at 1; LEN checks length after TRIM.",
      "Numbers stored as text sort alphabetically and are skipped by SUM; fix them with VALUE or DATEVALUE.",
      "Formatting and conditional formatting change appearance only, never the stored value."
    ]
  },
  {
    id: "d465.lec.sql-clean-convert", kind: "concept", module: "M2", concepts: ["sql-clean-convert"], version: 1, difficulty: 2, prerequisites: ["sql-filter-sort", "sheets-text-format"],
    title: "Cleaning and converting data in SQL",
    objectives: [
      "Use CAST and SAFE_CAST to change data types in BigQuery.",
      "Clean strings with TRIM, UPPER, LOWER, SUBSTR, LENGTH and CONCAT.",
      "Replace missing values in query output with COALESCE, and remove duplicates with DISTINCT."
    ],
    sources: ["cour-analyze", "bq-funcs", "mysql-string"],
    chapters: [
      {
        title: "Same problems, bigger tables",
        blocks: [
          "Everything we just did in a spreadsheet, trimming spaces, fixing case, converting text to numbers, you'll also do in SQL. The difference is scale. A spreadsheet starts to struggle somewhere in the hundreds of thousands of rows. A database like BigQuery handles millions or billions. And SQL cleaning has a nice property: you write the logic once, in the query, and it applies to every row.",
          "One mindset to hold onto. A SELECT query doesn't change the stored table. When you TRIM a column in a SELECT, the output is trimmed, but the table on disk still has the spaces. To make a lasting change you'd save the result as a new table or use an update statement. For analysis, cleaning in the query is usually exactly what you want."
        ]
      },
      {
        title: "Changing data types with CAST",
        blocks: [
          "Every column in a database has a type: a whole number, a decimal number, a string of text, a date, a true or false value. In BigQuery's dialect, called GoogleSQL, whole numbers are INT64 and decimal numbers are FLOAT64.",
          "CAST converts a value from one type to another. CAST, open parenthesis, price AS FLOAT64, close parenthesis, turns a text price into a decimal number you can do math with. CAST of the string 2026 dash 01 dash 05 AS DATE turns that text into a real date you can compare and sort chronologically.",
          { code: "SELECT CAST(price AS FLOAT64) AS price_num,\n       CAST('2026-01-05' AS DATE) AS d\nFROM products;" },
          "What if a value can't be converted, like the word unknown in a price column? Plain CAST throws an error and the whole query fails. SAFE_CAST, which is specific to BigQuery, returns NULL for that one value instead, and the rest of the query keeps going. Think of CAST as a strict border guard who closes the border when one passport is bad, and SAFE_CAST as one who waves the bad passport aside and lets everyone else through.",
          { prompt: "In BigQuery, what does SAFE_CAST return when a value can't be converted?", answer: "NULL, instead of raising an error that stops the whole query." },
          "A related trap is comparing a text column to a number. If zip codes or prices are stored as strings, compare them as strings or CAST them first. Mixing types leads to errors, or to comparisons that work alphabetically when you expected numerically."
        ]
      },
      {
        title: "String functions",
        blocks: [
          "The SQL string toolkit will feel familiar. TRIM removes spaces at the ends of a string. UPPER and LOWER standardize case. LENGTH counts characters, which makes it a great detector: WHERE LENGTH of zip is not equal to 5 finds every bad zip code. SUBSTR extracts part of a string: SUBSTR of code, comma 1, comma 2, gives the first two characters. Like spreadsheets, positions in SUBSTR start at 1.",
          "CONCAT joins strings. CONCAT of first name, a space, and last name builds a full name. Some databases, like MySQL, also have CONCAT underscore W S, concat with separator, which takes the separator once at the front and then the pieces. And you can combine these: SELECT DISTINCT TRIM of UPPER of product code returns each cleaned product code once.",
          { code: "SELECT DISTINCT TRIM(UPPER(product_code)) AS code,\n       COALESCE(category, 'Unassigned') AS category\nFROM inventory\nWHERE LENGTH(TRIM(product_code)) = 6;" },
          "That example also shows DISTINCT. SELECT DISTINCT removes duplicate rows from the output, which is often the last step of cleaning: once spaces and case are fixed, values that only looked different collapse into one."
        ]
      },
      {
        title: "Missing values with COALESCE",
        blocks: [
          "Finally, missing values. COALESCE takes a list of arguments and returns the first one that isn't NULL. COALESCE of category, comma, the text Unassigned, returns the category when there is one, and the word Unassigned when the category is missing. COALESCE of mobile phone, home phone, work phone gives you the first phone number available for each person.",
          { prompt: "What does COALESCE of NULL, NULL, 7, 9 return?", answer: "7, the first argument that is not NULL." },
          "Two cautions. COALESCE changes the output of the query, not the stored data. And labeling a missing value is not the same as knowing it. Unassigned is honest; filling missing prices with zero is not, because zero is a real price and will drag every average down. When you replace missing values, choose something that tells the truth."
        ]
      }
    ],
    summary: [
      "A SELECT returns cleaned output; the stored table only changes if you save or update it.",
      "CAST converts types, such as text to FLOAT64 or DATE; SAFE_CAST returns NULL instead of failing.",
      "TRIM, UPPER, LOWER, LENGTH, SUBSTR and CONCAT clean strings; SUBSTR positions start at 1.",
      "SELECT DISTINCT removes duplicate rows from the output.",
      "COALESCE returns the first non-NULL argument; choose replacement values that stay truthful."
    ]
  },
  {
    id: "d465.lec.sheets-validation", kind: "concept", module: "M2", concepts: ["sheets-validation"], version: 1, difficulty: 1, prerequisites: ["sheets-text-format"],
    title: "Data validation and unit conversion",
    objectives: [
      "Add data validation rules such as dropdowns, number ranges and checkboxes.",
      "Choose between rejecting input and showing a warning.",
      "Convert units with CONVERT and distinguish conversion from formatting."
    ],
    sources: ["cour-analyze", "gs-validation", "gs-convert"],
    chapters: [
      {
        title: "Prevention beats cure",
        blocks: [
          "So far we've cleaned data after it went wrong. Data validation is about stopping it from going wrong in the first place. It's the difference between mopping the floor and fixing the leak.",
          "Picture a shared project tracker. Ten people update a Status column. Without rules you get Done, done, finished, complete, and Done with an exclamation mark. Then you try COUNTIF of the column equals Done and get a number that's quietly wrong. Data validation lets you say: this column only accepts these exact values."
        ]
      },
      {
        title: "Setting up validation rules",
        blocks: [
          "In Google Sheets, select the range, say C2 through C200, then choose Data, then Data validation, and add a rule. The most common rule is a dropdown from a list: Not started, In progress, Blocked, Done. Now each cell shows a little menu, and everyone picks from the same four values.",
          "Other rule types include a number in a range, like a quantity between 1 and 500; a valid date; a checkbox, which stores true or false; text that contains something; or a custom formula for anything more specialized.",
          "Then there's the important choice of what happens with bad input. Reject input blocks the entry outright. Show a warning allows it but flags the cell with a little marker. Reject is stricter and keeps the data clean. Warning is gentler, useful when there might be legitimate exceptions you don't want to block.",
          { prompt: "What's the difference between Reject input and Show a warning?", answer: "Reject input blocks an invalid entry; Show a warning allows it but flags the cell." },
          "What validation does not do matters too. It doesn't fix values that were already in the range before you added the rule; those need a separate check. It doesn't hide data, and it doesn't protect privacy or stop people from seeing the sheet. It's a gatekeeper for typing, nothing more."
        ]
      },
      {
        title: "Converting units with CONVERT",
        blocks: [
          "Now unit conversion. Data often arrives in mixed units: some weights in pounds, some in kilograms; temperatures in Fahrenheit from one sensor and Celsius from another. Before you compare or average them, they must be in the same unit.",
          "The CONVERT function does this. CONVERT, open parenthesis, value, comma, starting unit, comma, ending unit. CONVERT of 98.6, comma, F in quotes, comma, C in quotes, returns 37, the same temperature in Celsius. CONVERT of 10, comma, mi, comma, km, converts ten miles to about sixteen point one kilometers.",
          { prompt: "Does formatting a cell change Fahrenheit into Celsius?", answer: "No. Formatting changes how a value looks, not the unit it measures. Use CONVERT to change the unit." },
          "That's the key exam distinction. Format, Number can add a degree symbol or two decimal places, but 98.6 formatted any way you like is still Fahrenheit. Converting changes the value; formatting changes the look.",
          "A practical tip: when a dataset mixes units, add a units column first, then a converted column that uses CONVERT, so every value ends up in one standard unit and you can still trace where it came from."
        ]
      }
    ],
    summary: [
      "Data validation controls what can be entered, preventing inconsistent values at the source.",
      "Rules include dropdown lists, number ranges, dates, checkboxes and custom formulas.",
      "Reject input blocks bad entries; Show a warning flags them but allows them.",
      "Validation does not fix existing values, hide data, or protect privacy.",
      "CONVERT changes units, such as F to C; formatting only changes appearance."
    ]
  },
  {
    id: "d465.lec.review.m2", kind: "review", module: "M2", concepts: ["sheets-text-format", "sql-clean-convert", "sheets-validation"], version: 1, difficulty: 1, prerequisites: [],
    title: "Exam review: formatting and adjusting data",
    objectives: ["Recall the key cleaning, conversion and validation distinctions."],
    sources: ["cour-analyze"],
    chapters: [
      {
        title: "High-yield distinctions",
        blocks: [
          "Quick review of module two: cleaning, converting and validating.",
          "TRIM removes leading and trailing spaces and collapses repeated inner spaces. PROPER capitalizes each word. Nested functions run inside out.",
          "LEFT, RIGHT and MID extract by position. Positions start at 1, in spreadsheets and in SQL's SUBSTR.",
          "Numbers stored as text sort alphabetically and are skipped by SUM. VALUE and DATEVALUE convert them.",
          { prompt: "Which BigQuery function converts a type but returns NULL instead of an error when it fails?", answer: "SAFE_CAST." },
          "CAST changes types in SQL, for example to FLOAT64 or DATE. COALESCE returns the first non-NULL value. DISTINCT removes duplicate rows. LENGTH finds codes of the wrong size.",
          "Cleaning in a SELECT changes the output, not the stored table.",
          "Data validation prevents bad entries; reject blocks, warning flags. It doesn't fix existing data or protect privacy.",
          { prompt: "Formatting or CONVERT: which one changes a temperature from Fahrenheit to Celsius?", answer: "CONVERT. Formatting only changes how the value looks." }
        ]
      }
    ],
    summary: [
      "TRIM, case functions and positional extraction clean text; positions start at 1.",
      "CAST and SAFE_CAST convert types; COALESCE fills NULLs in output; DISTINCT removes duplicates.",
      "Validation prevents bad input; CONVERT changes units; formatting changes only appearance."
    ]
  }
];
