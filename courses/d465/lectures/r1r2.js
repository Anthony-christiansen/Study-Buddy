// D465 lectures: Part 2, Modules R1 (Programming and Data Analytics) and R2 (Programming using
// RStudio). Original content for listening.
export default [
  {
    id: "d465.lec.prog-languages", kind: "concept", module: "R1", concepts: ["prog-languages"], version: 1, difficulty: 1, prerequisites: [],
    title: "Programming languages for data work",
    objectives: [
      "Define a programming language and syntax.",
      "Explain why code makes analysis reproducible.",
      "Match R, Python, SQL and other languages to the jobs they do."
    ],
    sources: ["cour-r"],
    chapters: [
      {
        title: "What a programming language is",
        blocks: [
          "Welcome to part two. Up to now you've worked in spreadsheets, where you click and type formulas, and in SQL, where you ask a database questions. Now we're adding a full programming language: R. Before any code, let's be clear on what a programming language actually is.",
          "A programming language is a set of words and symbols that gives a computer exact instructions. The rules for how those words and symbols combine are called syntax. Syntax is like grammar, but far stricter. A person can understand a sentence with a typo. A computer usually can't: a missing comma or bracket, or a capital letter where a small one should be, and the instruction fails.",
          { prompt: "What is syntax?", answer: "The rules for how words and symbols are combined in a language. In code, it must be followed exactly." }
        ]
      },
      {
        title: "Why analysts write code",
        blocks: [
          "Why would an analyst bother with code when spreadsheets exist? Three big reasons.",
          "First, reproducibility. A script is a written record of every step, in order: load the data, remove these rows, fix these names, compute this summary, draw this chart. Anyone, including you in six months, can rerun it and get the same result. In a spreadsheet, a formula shows its result, but the clicks you made, sorting, deleting a column, pasting values, leave no trail.",
          "Second, scale and speed. Code handles millions of rows comfortably and does the same thing to every one of them. Third, sharing and checking. Code can be reviewed by a colleague, reused next month with new data, and combined with documentation into a report.",
          "Here's an analogy. A spreadsheet is like cooking by feel: the meal might be great, but nobody can repeat it exactly. A script is a written recipe: precise, repeatable, and easy to adjust, like using one teaspoon less salt next time."
        ]
      },
      {
        title: "Which language does what",
        blocks: [
          "Analysts commonly use three languages, often in the same project. SQL is the standard language for querying relational databases. When the data sits in a company database, possibly forty million rows, SQL pulls out the part you need.",
          "R and Python both clean, analyze and visualize data. Both are free and open source, with large communities and huge collections of add-on packages. R was built by statisticians, around statistics and visualization, and the tidyverse family of packages makes data work in R especially readable. Python is a general-purpose language, used for data but also for web services, automation and machine learning.",
          "Other languages serve other jobs, and exam questions sometimes test whether you can tell them apart. HTML structures web pages, and CSS styles them, colors, fonts and layout. Neither is a data analysis language. JavaScript makes web pages interactive. Java builds large cross-platform applications. C plus plus suits performance-heavy software like games. C sharp targets the dot NET platform and Windows applications. Swift builds apps for Apple devices.",
          { prompt: "Pull forty million rows from a company database, clean them, then chart the results. Which languages fit each step?", answer: "SQL to pull the rows from the database, then R or Python to clean, analyze and chart." },
          "One nice connection: an R Markdown report knitted to HTML is a web page. So the R you write can end as HTML, without you writing HTML by hand. We'll get there in the last module."
        ]
      }
    ],
    summary: [
      "A programming language gives a computer exact instructions; syntax is its strict set of rules.",
      "Code records every step, so analysis is reproducible, scalable and easy to check and share.",
      "SQL queries databases; R and Python clean, analyze and visualize, and both are free and open source.",
      "R was built around statistics and visualization; Python is general purpose.",
      "HTML and CSS structure and style web pages; they are not data analysis languages."
    ]
  },
  {
    id: "d465.lec.rstudio-env", kind: "concept", module: "R2", concepts: ["rstudio-env"], version: 1, difficulty: 1, prerequisites: ["prog-languages"],
    title: "RStudio, packages and good coding habits",
    objectives: [
      "Name RStudio's panes and what appears in each.",
      "Explain CRAN, the tidyverse and where to get help.",
      "Write readable code: names, comments, and no hard-coded values."
    ],
    sources: ["cour-r", "rstudio-ide", "tidyverse-pkgs", "tidy-style"],
    chapters: [
      {
        title: "A tour of RStudio",
        blocks: [
          "R is the language. RStudio is the workshop you use it in, an integrated development environment, or IDE. An IDE bundles everything you need to write, run and inspect code in one window. RStudio is made by a company now called Posit, and there's also a browser version, Posit Cloud.",
          "RStudio has four main panes. Picture a window split into four. The Source pane, usually top left, is where you write and save scripts, files ending in dot R. The Console, usually bottom left, is where code actually runs; you can type a line there directly, or send lines from your script with Control Enter, or Command Enter on a Mac.",
          "The top right pane has the Environment tab, which lists every object you've created, data frames, vectors, values, and a History tab of commands you've run. The bottom right pane has several tabs: Files, Plots, Packages, Help and Viewer. When you draw a chart, it appears in the Plots tab, not in the Console.",
          { prompt: "You run a ggplot command. Where does the chart appear in RStudio?", answer: "In the Plots tab of the bottom right pane, not in the Console." },
          "A memory aid: left side is for code, writing it above and running it below. Right side is for results, objects above and everything else, plots, files and help, below."
        ]
      },
      {
        title: "Packages, CRAN and the tidyverse",
        blocks: [
          "Base R can do a lot, but much of its power comes from packages: bundles of functions, data and documentation that others have written and shared. Most come from CRAN, the Comprehensive R Archive Network, a network of servers that stores thousands of packages that have passed CRAN's checks. When you run install dot packages, open parenthesis, quote dplyr, close parenthesis, R downloads dplyr from CRAN. CRAN is an archive of packages, not a discussion forum.",
          "The tidyverse is a family of packages that share a design and work well together. The core ones are worth knowing by job. ggplot2 makes plots. dplyr transforms data: filtering, selecting, summarizing. tidyr tidies and reshapes. readr imports text files like CSVs. tibble provides a modern data frame. purrr works with functions and lists. stringr handles text, and forcats handles categorical factors. Separately, readxl imports Excel files.",
          "Where do you get help? Type a question mark followed by a function name, like question mark mean, and the documentation opens in the Help tab. Beyond that: the Posit Community forum, Stack Overflow, R communities on Reddit, and the weekly TidyTuesday data projects for practice and inspiration."
        ]
      },
      {
        title: "Code other people can read",
        blocks: [
          "Code is read far more often than it's written, so readability matters. A few habits from the tidyverse style guide go a long way.",
          "Use meaningful names in snake case: lowercase words joined by underscores, like total_sales or avg_lead_time, rather than x2 or TS. Add comments, which start with a hash symbol and are ignored by R, to explain why you did something, not just what. Indent consistently, and put spaces around operators so lines breathe.",
          "Name files sensibly too. Avoid spaces and symbols, especially at the start or end, and consider starting with a date in year-month-day order, so files sort chronologically. Something like 2026 dash 03 dash 14 underscore sales underscore cleaning dot R.",
          "And avoid hard-coded values. Suppose three lines each filter sales where amount is greater than 500. Next month the threshold becomes 750, and you must find and change all three, and you'll probably miss one. Instead, set threshold, assignment arrow, 500, once at the top, and use threshold everywhere. Now a change is one edit. That's what people mean by dynamic code.",
          { prompt: "What's the risk of typing the same number, like 500, in several places in a script?", answer: "When it changes, you must edit every copy and may miss one. Store it once in a variable and refer to the variable." }
        ]
      }
    ],
    summary: [
      "RStudio is an IDE with four panes: Source for scripts, Console for running code, Environment and History, and Files, Plots, Packages, Help and Viewer.",
      "Plots appear in the Plots tab; created objects are listed in the Environment tab.",
      "install.packages downloads from CRAN, an archive of packages, not a forum.",
      "The tidyverse includes ggplot2, dplyr, tidyr, readr, tibble, purrr, stringr and forcats; readxl imports Excel files.",
      "Readable code uses snake_case names, comments, consistent style and variables instead of hard-coded values."
    ]
  },
  {
    id: "d465.lec.r-basics", kind: "concept", module: "R2", concepts: ["r-basics"], version: 1, difficulty: 2, prerequisites: ["rstudio-env"],
    title: "R basics: vectors, types, operators and functions",
    objectives: [
      "Create vectors and predict type coercion.",
      "Index vectors, starting at 1, and use logical vectors to filter and count.",
      "Handle NA, use operators and conditionals, and install versus load packages."
    ],
    sources: ["cour-r", "r-intro", "r4ds"],
    chapters: [
      {
        title: "Objects, assignment and vectors",
        blocks: [
          "In R, you store values in objects with the assignment arrow, a less-than sign followed by a dash. Price, assignment arrow, 4, creates an object called price holding 4. You'll see it appear in the Environment tab.",
          "The basic building block of R is the vector: an ordered collection of values of the same type. You create one with c, short for combine. Price, assignment arrow, c, open parenthesis, 4, 10, 7, 12, close parenthesis, is a vector of four prices.",
          "Vectors have types. Logical, which is TRUE or FALSE. Integer, whole numbers. Double, numbers with decimals, the usual numeric type. And character, which is text in quotes. A vector holds only one type, so if you mix them, R coerces everything to the most flexible type present. The order is logical, then integer, then double, then character. Combine 1, TRUE and the text a, and you get three character strings: the text 1, the text TRUE, and a.",
          { prompt: "What type is c of 1, 2.5 and TRUE?", answer: "Double, the most flexible type present. TRUE becomes 1." },
          "Other data structures build on vectors. A list can hold elements of different types, even other lists. A matrix is a vector arranged in rows and columns, all one type. And a data frame, coming in the next module, is a list of equal-length vectors, one per column."
        ]
      },
      {
        title: "Element-wise operations and indexing",
        blocks: [
          "Here's what makes R feel different: operations work element by element. With price as 4, 10, 7, 12, and quantity as 3, 1, 2, 5, price times quantity gives 12, 10, 14, 60. Each price is multiplied by the matching quantity. No loop needed.",
          "If one vector is shorter, R recycles it. Price times 2 doubles every price, because the single 2 is reused for each element.",
          "Indexing uses square brackets, and it starts at 1. Price, square bracket 1, is the first element, 4. Price square bracket 0 isn't the first element; it returns an empty vector. A negative index drops an element: price, square bracket minus 1, gives everything except the first.",
          { prompt: "What does x of 0 return in R?", answer: "An empty vector. Indexing starts at 1, so x of 1 is the first element." },
          "Comparisons also work element-wise and return logical vectors. Price greater than 6 gives FALSE, TRUE, TRUE, TRUE. You can use that to filter: price, square bracket, price greater than 6, close bracket, returns 10, 7, 12. And because TRUE counts as 1 and FALSE as 0, sum of price greater than 6 gives 3, the number of prices above six. Counting with sum of a condition is a handy R idiom."
        ]
      },
      {
        title: "Operators, conditionals and missing values",
        blocks: [
          "R's operators come in three groups. Arithmetic: plus, minus, times, divide, and the caret for powers. Relational: less than, greater than, double equals for equal to, and exclamation mark equals for not equal to. Note that a single equals sign is not a comparison; it's for assignment and naming arguments. Logical: ampersand for and, the vertical bar for or, and an exclamation mark for not.",
          "Conditional statements let code make decisions. If, open parenthesis, a condition, close parenthesis, then a block of code in curly braces. Add else if for another condition, and else for everything else. For example: if the score is at least 80, print pass; otherwise, print review.",
          "Now NA, R's marker for a missing value. NA is contagious: any calculation involving NA gives NA, because the answer is unknown. Mean of c, 1, NA is NA. To ignore missing values, add the argument na dot rm equals TRUE, meaning remove NAs: mean of c, 1, NA, comma, na dot rm equals TRUE gives 1. You'll type na dot rm equals TRUE a lot.",
          { prompt: "Why does mean of c of 5, NA return NA, and how do you get 5?", answer: "NA is contagious, so the mean is unknown. Add na.rm equals TRUE to ignore missing values." }
        ]
      },
      {
        title: "Functions, packages and dates",
        blocks: [
          "Functions are reusable instructions. You call one by name with arguments in parentheses: round, open parenthesis, 3.14159, comma, digits equals 2, gives 3.14. Arguments can be given by position or by name.",
          "Packages add functions. Two different steps, often confused. Install dot packages, with the package name in quotes, downloads and installs a package. You do it once per computer. Library, with the package name, loads an installed package into your current session. You do it every session. Like buying a book once, versus taking it off the shelf each time you want to read it. If you call library before ever installing, R says there is no package with that name.",
          { prompt: "Which do you run once per computer, and which every session: install.packages or library?", answer: "install.packages once per computer; library every session." },
          "One package worth meeting now is lubridate, which handles dates. Its functions are named after the order of the date parts. Y M D of the text 2026 dash 03 dash 14 creates a date from year, month, day. M D Y handles March 14, 2026 written month first. Today gives the current date, and now gives the current date and time."
        ]
      }
    ],
    summary: [
      "Assign with the arrow; c combines values into a vector of one type.",
      "Mixed types coerce toward the most flexible: logical, integer, double, character.",
      "Operations are element-wise and short vectors recycle; indexing starts at 1.",
      "Comparisons give logical vectors that filter values or, with sum, count them.",
      "NA is contagious unless na.rm equals TRUE; install packages once, load them with library every session."
    ]
  },
  {
    id: "d465.lec.review.r1r2", kind: "review", module: "R2", concepts: ["prog-languages", "rstudio-env", "r-basics"], version: 1, difficulty: 1, prerequisites: [],
    title: "Exam review: programming and RStudio basics",
    objectives: ["Recall the key facts about languages, RStudio and R basics."],
    sources: ["cour-r"],
    chapters: [
      {
        title: "High-yield distinctions",
        blocks: [
          "Quick review of the first two R modules.",
          "Syntax is a language's rules. Code is a reproducible record of every step.",
          "SQL queries databases. R and Python analyze and visualize; both are free and open source. HTML structures pages and CSS styles them; neither analyzes data.",
          "RStudio panes: Source, Console, Environment and History, then Files, Plots, Packages, Help and Viewer. Charts appear in Plots.",
          { prompt: "What is CRAN?", answer: "The Comprehensive R Archive Network, the archive install.packages downloads packages from. Not a forum." },
          "ggplot2 plots, dplyr transforms, tidyr reshapes, readr imports text files, readxl imports Excel.",
          "Good code: snake_case names, comments with a hash, no hard-coded values.",
          "Vectors hold one type; coercion goes logical, integer, double, character. Indexing starts at 1. Sum of a condition counts TRUE values.",
          { prompt: "What does mean of a vector containing NA return without na.rm?", answer: "NA." },
          "Install once, library every session. Double equals compares; single equals assigns or names arguments."
        ]
      }
    ],
    summary: [
      "SQL for databases, R and Python for analysis; HTML and CSS are for web pages.",
      "Plots go to the Plots tab; CRAN is a package archive.",
      "One-type vectors, 1-based indexing, contagious NA, install once and library each session."
    ]
  }
];
