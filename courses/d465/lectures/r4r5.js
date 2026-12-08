// D465 lectures: Part 2, Modules R4 (Visualizations, Aesthetics, and Annotations) and R5
// (Documentation and Reports). Original content for listening.
export default [
  {
    id: "d465.lec.r-ggplot", kind: "concept", module: "R4", concepts: ["r-ggplot"], version: 1, difficulty: 2, prerequisites: ["r-dataframes"],
    title: "Visualizing with ggplot2",
    objectives: [
      "Build a plot from data, aesthetic mappings and geoms.",
      "Distinguish mapping a variable inside aes from setting a fixed property outside it.",
      "Choose geoms, use facets, add labels and annotations, and save plots."
    ],
    sources: ["cour-r", "ggplot2", "r4ds"],
    chapters: [
      {
        title: "The grammar of graphics",
        blocks: [
          "ggplot2 builds plots the way you'd build a sentence, from parts with clear jobs. That idea is called the grammar of graphics, and it's what the g g stands for. Every plot has three essentials: the data, the aesthetic mappings, and at least one geom.",
          "The data is your data frame. The aesthetic mappings, written inside aes, say which variable goes where: which column on the x axis, which on the y, which decides color. The geom is the geometric shape that represents each observation: points, bars, lines.",
          "Here's a scatter plot, said aloud. ggplot, open parenthesis, data equals penguins, comma, aes of x equals flipper length, comma, y equals body mass, close parenthesis, plus geom underscore point. Each penguin becomes a point, placed by its flipper length and body mass.",
          { code: "ggplot(penguins, aes(x = flipper_length_mm, y = body_mass_g)) +\n  geom_point()" },
          "Notice the plus sign. In ggplot, layers are added with plus, not with the pipe. You might pipe data into ggplot, but once you're inside the plot, every additional layer joins with a plus. Mixing them up is one of the most common ggplot errors."
        ]
      },
      {
        title: "Mapping versus setting",
        blocks: [
          "Aesthetics are visual properties: x and y position, color, fill for the inside of bars, size, shape, and alpha, which is transparency. The key distinction is whether you map an aesthetic to a variable or set it to a fixed value.",
          "Mapping goes inside aes. Aes of color equals species means color depends on the data: each species gets its own color, and a legend appears. Setting goes outside aes, directly in the geom. Geom underscore point, open parenthesis, color equals the text blue, makes every point blue, and no legend appears.",
          "Now the classic mistake. Write aes of color equals the text blue, inside aes. ggplot treats the word blue as data, a constant category that every point belongs to, assigns it the first default color, which is a reddish pink, and adds a legend with one item labeled blue. Your points aren't blue, and there's a strange legend. The fix is to move color equals blue outside aes.",
          { prompt: "You want every point to be blue. Should color equals blue go inside or outside aes?", answer: "Outside aes, in the geom. Inside aes, blue is treated as data and gets a legend and a default color." },
          "A memory aid: inside aes, a variable decides; outside aes, you decide."
        ]
      },
      {
        title: "Choosing geoms",
        blocks: [
          "Different questions need different shapes. Geom underscore point makes scatter plots, for the relationship between two numeric variables. Geom underscore line connects points in order, for trends over time. Geom underscore histogram shows the distribution of one numeric variable.",
          "Two bar geoms often get mixed up. Geom underscore bar counts rows for each category, so you only give it an x variable, and the bar heights are counts. Geom underscore col uses a y value you supply as the bar height, so it's for values you've already calculated, like total revenue per region from a summarize step.",
          { prompt: "You've already computed revenue per region. Which bar geom draws bars with those heights?", answer: "geom_col. geom_bar counts rows instead." },
          "Geom underscore smooth adds a trend line with a shaded confidence band. By default it chooses its method by data size: loess, a flexible local curve, for smaller datasets of under a thousand points, and a generalized additive model, gam, for larger ones. Set method equals lm for a straight regression line. Geom underscore jitter adds a little random noise to points so overlapping ones become visible.",
          "You can stack layers. Points plus a smooth line on the same axes shows individual observations and the overall trend at once."
        ]
      },
      {
        title: "Facets, labels, annotations and saving",
        blocks: [
          "Facets split one plot into small multiples. Facet underscore wrap of tilde species makes one panel per species, wrapping them into rows as needed. Facet underscore grid of sex tilde species makes a grid: rows by one variable, columns by another.",
          "Labels make a plot readable. Labs lets you set the title, subtitle and caption, and the x and y axis labels. Annotate adds a note on the plot itself: annotate, open parenthesis, the text text, comma, x and y positions, comma, label equals your note. Use annotations sparingly to point at the one thing you want people to notice.",
          { code: "ggplot(hotels, aes(x = distribution_channel)) +\n  geom_bar(aes(fill = deposit_type)) +\n  facet_wrap(~hotel) +\n  labs(title = \"Bookings by channel\", x = \"Channel\", y = \"Bookings\")" },
          "Let's read that example aloud as a complete thought. Plot hotels with distribution channel on the x axis. Add bars that count bookings, filled by deposit type, so each bar is split into colored segments. Make one panel per hotel. Title it Bookings by channel, and label the axes.",
          "Finally, ggsave saves your work. Ggsave of a file name such as bookings dot png saves the last plot displayed, at a size you can set. You can also export from the Plots tab in RStudio.",
          { prompt: "Which function splits a plot into one panel per category of a single variable?", answer: "facet_wrap. facet_grid splits by two variables, rows and columns." }
        ]
      }
    ],
    summary: [
      "A ggplot needs data, aesthetic mappings inside aes, and at least one geom; layers join with plus.",
      "Map a variable inside aes; set a fixed property outside it. aes of color equals blue creates a legend, not blue points.",
      "geom_point for scatter, geom_line for trends, geom_histogram for distributions, geom_bar counts rows, geom_col uses supplied heights.",
      "geom_smooth adds a trend line, loess for small data and gam for large, or lm for a straight line.",
      "facet_wrap and facet_grid make small multiples; labs and annotate add text; ggsave saves the last plot."
    ]
  },
  {
    id: "d465.lec.review.r4", kind: "review", module: "R4", concepts: ["r-ggplot"], version: 1, difficulty: 1, prerequisites: [],
    title: "Exam review: visualizations",
    objectives: ["Recall the key ggplot2 distinctions."],
    sources: ["cour-r"],
    chapters: [
      {
        title: "High-yield distinctions",
        blocks: [
          "Quick review of ggplot2.",
          "Data, aesthetics inside aes, and a geom. Layers join with plus, not the pipe.",
          "Inside aes, a variable decides. Outside aes, you set a fixed value. Color equals blue inside aes makes a legend called blue.",
          { prompt: "geom_bar or geom_col: which one counts rows?", answer: "geom_bar. geom_col uses a y value you supply." },
          "Fill colors the inside of bars, color colors outlines and points, alpha sets transparency.",
          "geom_smooth adds a trend line; method equals lm gives a straight line.",
          "facet_wrap for one variable, facet_grid for two. labs for titles and axis labels. annotate for notes. ggsave saves the last plot."
        ]
      }
    ],
    summary: [
      "Data, aes, geom, joined with plus.",
      "Map inside aes, set outside; geom_bar counts, geom_col uses heights.",
      "Facets for small multiples, labs and annotate for text, ggsave to export."
    ]
  },
  {
    id: "d465.lec.r-markdown", kind: "concept", module: "R5", concepts: ["r-markdown"], version: 1, difficulty: 2, prerequisites: ["r-basics"],
    title: "R Markdown documents",
    objectives: [
      "Identify the parts of an R Markdown file: YAML header, Markdown text and code chunks.",
      "Use chunk options echo, include and eval correctly.",
      "Explain why knitting runs in a fresh session."
    ],
    sources: ["cour-r", "rmd"],
    chapters: [
      {
        title: "Code, results and story in one file",
        blocks: [
          "An analysis isn't finished until someone else can understand it. R Markdown is how R users combine their code, its results, and the explanation in one document. You write a file ending in dot R M D, and when you knit it, R runs the code and produces a polished report: a web page, a PDF, or a Word document.",
          "The big win is that the report can't drift out of date. The numbers and charts in it are created by the code each time you knit, so if the data changes, you knit again and everything updates. No copying and pasting charts into slides."
        ]
      },
      {
        title: "The three ingredients",
        blocks: [
          "An R Markdown file has three kinds of content. First, the YAML header at the very top, between two lines of three dashes. It holds metadata: the title, the author, the date, and the output format, for example output colon html underscore document.",
          "Second, Markdown text: plain writing with light formatting. A hash at the start of a line makes a heading, two hashes a smaller heading. Two asterisks on each side make text bold, one asterisk makes it italic. A dash starts a bullet. And square brackets around link text, followed by the address in parentheses, make a link.",
          "Third, code chunks. A chunk starts with three backticks, then curly braces containing the letter r, and ends with three backticks. Everything between is R code that runs when you knit. You can also put tiny bits of code inside a sentence, called inline code, with a single backtick, the letter r, the code, and a closing backtick, so a sentence like the average lead time was, followed by inline code, always shows the current number.",
          { prompt: "What's in the YAML header of an R Markdown file?", answer: "Metadata between lines of three dashes, such as title, author, date and output format." }
        ]
      },
      {
        title: "Chunk options",
        blocks: [
          "Chunk options control what appears in the finished document. They go inside the curly braces after the r. Three matter most, and questions love them.",
          "Echo equals FALSE hides the code but shows its output. Good for reports where readers want the chart, not the code that made it.",
          "Include equals FALSE runs the code but hides both the code and its output. Perfect for a setup chunk that loads packages and data. It runs, so later chunks can use what it created, but nothing about it appears.",
          "Eval equals FALSE shows the code but doesn't run it. Useful when you want to display an example without executing it.",
          { prompt: "Which chunk option runs the code but hides both the code and the output?", answer: "include equals FALSE. echo equals FALSE hides only the code; eval equals FALSE shows code without running it." },
          "A memory aid: echo is about the code you echo back to the reader; include is about whether the chunk is included in the document at all; eval is about whether the code is evaluated, run, at all."
        ]
      },
      {
        title: "Knitting in a fresh session",
        blocks: [
          "Here's the gotcha that breaks many first reports. Knitting runs the document in a fresh R session, not in your current console. Anything you created by typing in the console, a data frame you loaded, a package you attached, doesn't exist during knitting unless the document itself creates it.",
          "So if your report uses hotels but the chunk that reads the CSV is missing, knitting fails with an error saying the object hotels was not found, even though it works perfectly in your console. The fix is simple: every library call and every data import must be inside the document, usually in a setup chunk at the top with include equals FALSE.",
          { prompt: "A report knits with an error that an object wasn't found, but the code works in your console. Why?", answer: "Knitting runs in a fresh session, so objects created only in the console don't exist. Create them inside the document." },
          "That fresh start is actually a feature. It proves that your document is self-contained and reproducible: anyone with the file and the data gets the same result."
        ]
      }
    ],
    summary: [
      "R Markdown combines code, results and narrative; knitting runs the code and renders the report.",
      "An Rmd file has a YAML header between dashes, Markdown text, and code chunks fenced with backticks and r in braces.",
      "echo equals FALSE hides code but shows output; include equals FALSE runs code and hides both; eval equals FALSE shows code without running it.",
      "Inline code puts live values inside sentences.",
      "Knitting runs in a fresh session, so every package and object must be created inside the document."
    ]
  },
  {
    id: "d465.lec.rmd-outputs", kind: "concept", module: "R5", concepts: ["rmd-outputs"], version: 1, difficulty: 2, prerequisites: ["r-markdown"],
    title: "R Markdown outputs, notebooks and sharing",
    objectives: [
      "Choose an output format for reports, slides and dashboards.",
      "Compare R Notebooks with Jupyter notebooks.",
      "Reuse one template with parameters for recurring reports."
    ],
    sources: ["cour-r", "rmd-formats", "flexdashboard", "jupyter"],
    chapters: [
      {
        title: "One source, many outputs",
        blocks: [
          "The same R Markdown file can become very different documents, depending on one line in the YAML header: the output field. The Knit button reads that field and renders accordingly.",
          "For reports: html underscore document makes a web page, which is the most flexible and supports interactive elements. Pdf underscore document makes a PDF, which needs a LaTeX installation behind the scenes. Word underscore document makes a Word file, handy when colleagues want to edit and comment.",
          "For slides: ioslides underscore presentation and slidy underscore presentation make HTML slide decks, and beamer underscore presentation makes PDF slides through LaTeX. In a slide format, headings mark the start of new slides.",
          { prompt: "Which YAML output values produce slide presentations?", answer: "ioslides_presentation, slidy_presentation and beamer_presentation." }
        ]
      },
      {
        title: "Dashboards and notebooks",
        blocks: [
          "For dashboards, the flexdashboard package adds an output called flexdashboard, double colon, flex underscore dashboard. It lays related charts out on one screen, with options for sidebars, tab sets, value boxes that highlight a single number, and gauges.",
          "Notebooks are a slightly different idea. An R Notebook, output html underscore notebook, lets you run chunks one at a time and see each result right beneath its chunk, which suits exploration. Jupyter notebooks, files ending in dot I P Y N B, work on the same cell-by-cell principle and support Python, R and other languages. Both keep code and output side by side.",
          "How to choose? Exploring and want to see results as you go: a notebook. Delivering polished findings: a knitted report. Presenting to a room: slides. Monitoring several metrics at a glance: a dashboard."
        ]
      },
      {
        title: "Sharing and recurring reports",
        blocks: [
          "When you share, send the knitted output, not the dot R M D file. Most stakeholders don't have R, and even if they did, they want to read findings, not run code. Send the HTML, the PDF or the Word file. Share the R M D with fellow analysts who need to reproduce or extend the work.",
          "For reports that recur every month, don't start from scratch. Build one template. You can even add parameters to the YAML header, under params, such as month colon 2026 dash 03. A chunk then filters the data to params dollar month. Next month, change the parameter or the data file, click Knit, and you have a fresh, consistent report in seconds.",
          { prompt: "A manager without R needs this month's findings. What should you send?", answer: "The knitted output, such as the HTML, PDF or Word file, not the .Rmd source." },
          "One last practical warning: YAML is whitespace-sensitive. Indent with spaces, not tabs, and keep nested items lined up. A single misplaced indent in the header and the document won't knit, with an error that points at the YAML."
        ]
      }
    ],
    summary: [
      "The YAML output field decides the format: html_document, pdf_document or word_document for reports.",
      "ioslides, slidy and beamer presentations make slides; flexdashboard makes dashboards with value boxes and gauges.",
      "R Notebooks and Jupyter notebooks run cell by cell and keep output beside the code.",
      "Share knitted output with stakeholders, not the .Rmd file.",
      "Recurring reports reuse one template, optionally with params; YAML must be indented with spaces."
    ]
  },
  {
    id: "d465.lec.review.r5", kind: "review", module: "R5", concepts: ["r-markdown", "rmd-outputs"], version: 1, difficulty: 1, prerequisites: [],
    title: "Exam review: documentation and reports",
    objectives: ["Recall the key R Markdown distinctions."],
    sources: ["cour-r"],
    chapters: [
      {
        title: "High-yield distinctions",
        blocks: [
          "Quick review of R Markdown.",
          "YAML header between dashes: title, author, date, output. Markdown text: hashes for headings, asterisks for emphasis. Code chunks: three backticks and r in curly braces.",
          "echo equals FALSE hides code, shows output. include equals FALSE runs it and hides both. eval equals FALSE shows code without running it.",
          { prompt: "Why might a report fail to knit when the code runs fine in your console?", answer: "Knitting uses a fresh session, so anything created only in the console doesn't exist." },
          "Outputs: html, pdf and word documents for reports; ioslides, slidy and beamer for slides; flex_dashboard for dashboards; html_notebook for notebooks. Jupyter notebooks are .ipynb files.",
          "Send stakeholders the knitted output. Use one parameterized template for recurring reports. YAML needs spaces, not tabs."
        ]
      }
    ],
    summary: [
      "YAML, Markdown and chunks; echo, include and eval control what shows and runs.",
      "Knitting uses a fresh session.",
      "Choose outputs by purpose; share knitted files; template recurring reports."
    ]
  }
];
