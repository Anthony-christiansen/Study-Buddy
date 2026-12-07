(() => {
  "use strict";

  /* ---------- storage (per-browser, failure-tolerant) ---------- */
  const KEY = "studybuddy.d361.v1";
  let state = {};
  try { state = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { state = {}; }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* storage unavailable */ } };
  const get = (k, d) => (k in state ? state[k] : d);
  const set = (k, v) => { state[k] = v; save(); };

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  async function copyText(text, statusEl) {
    try {
      await navigator.clipboard.writeText(text);
      statusEl.textContent = "Copied to clipboard.";
    } catch (e) {
      statusEl.textContent = "Copy is blocked here. Select the text below and copy it manually.";
    }
    setTimeout(() => { statusEl.textContent = ""; }, 4000);
  }

  /* ---------- mobile menu ---------- */
  const nav = $("#index");
  $("#menuToggle").addEventListener("click", e => {
    const open = nav.classList.toggle("open");
    e.currentTarget.setAttribute("aria-expanded", open);
  });
  $$("#navlist a").forEach(a => a.addEventListener("click", () => {
    nav.classList.remove("open");
    $("#menuToggle").setAttribute("aria-expanded", "false");
  }));

  /* ---------- scrollspy ---------- */
  const links = $$("#navlist a");
  const spy = new IntersectionObserver(entries => {
    entries.forEach(en => {
      if (en.isIntersecting) {
        links.forEach(l => l.classList.toggle("here", l.getAttribute("href") === "#" + en.target.id));
      }
    });
  }, { rootMargin: "-40% 0px -55% 0px" });
  $$("main section").forEach(s => spy.observe(s));

  /* ---------- route ---------- */
  const stops = [
    { n: "Q1", label: "Organize the firm", href: "#q-1" },
    { n: "Q2", label: "Test market", href: "#q-2" },
    { n: "Q3", label: "Adjust", href: "#q-3" },
    { n: "Q4", label: "Venture capital and R&D", href: "#q-4" },
    { n: "Q5", label: "Upgrade and expand", href: "#q-5" },
    { n: "Q6", label: "Final push", href: "#q-6" },
    { n: "Q7", label: "Export files and graphs", href: "#exports" },
    { n: "T1", label: "Performance report", href: "#task1", task: true },
    { n: "T2", label: "Competitive analysis", href: "#task2", task: true }
  ];
  const routeList = $("#routeList");
  function renderRoute() {
    const done = get("route", []);
    routeList.innerHTML = stops.map((s, i) => `
      <li class="${done.includes(i) ? "done" : ""} ${s.task ? "task" : ""}">
        <div class="stop">
          <button class="dot" data-i="${i}" aria-pressed="${done.includes(i)}" aria-label="Mark ${esc(s.n)}, ${esc(s.label)}, as ${done.includes(i) ? "not done" : "done"}">${esc(s.n)}</button>
          <a class="lbl" href="${s.href}">${esc(s.label)}</a>
        </div>
      </li>`).join("");
    let last = -1;
    stops.forEach((_, i) => { if (done.includes(i)) last = i; });
    const fill = $("#routeFill");
    fill.style.width = last <= 0 ? "0" : `calc((100% - 100% / 9) * ${last / (stops.length - 1)})`;
    updateMeter();
  }
  routeList.addEventListener("click", e => {
    const b = e.target.closest("button.dot");
    if (!b) return;
    const i = +b.dataset.i;
    let done = get("route", []);
    done = done.includes(i) ? done.filter(x => x !== i) : [...done, i];
    set("route", done);
    renderRoute();
    $(`button.dot[data-i="${i}"]`).focus();
  });

  /* ---------- quarters ---------- */
  const quarters = [
    {
      title: "Organize the firm", sub: "Course Unit 2 · test round, not scored",
      goal: "Q1 is a test round and doesn't count toward your score, but it lays the foundation. Plan on 1–2 hours or more. You can't reset a quarter once it's submitted.",
      steps: [
        "Read the Welcome to Marketplace and Virtual Business World sections. A company name is enough; you don't need a logo.",
        "On every section, read the Lecture tab and review the Workspace data before deciding.",
        "Watch \"Design A Bicycle.\" Design bikes from the Customer Needs matrix (a Quick Link in Design Brand). Customers buy benefits, so leave out components your segment doesn't want; unwanted parts hurt your score.",
        "Plan at least one brand per target segment: Mountain, Recreation, Speed.",
        "Watch \"Demand and Capacity Overview.\" Fixed capacity equals the number of 3D printers you own. Buy printers every quarter, and use overtime if demand outruns capacity.",
        "Open at least one sales outlet. Marketplace recommends being in all four outlets by the end of the game.",
        "Experiment with the demand function and run the production simulation so capacity covers demand without stockouts.",
        "In Pro Forma Accounting, enter all decisions, then modify, load data, calculate, and save. Aim for an ending cash balance of about $300,000. Don't hoard cash or park it in a CD; reinvest it.",
        "Run Final Check after each major section."
      ],
      log: "Write down: company name, segments and why, brands and features, first outlet and why, printers bought."
    },
    {
      title: "Test market", sub: "Course Unit 3 · invest heavily",
      goal: "Startup costs are high, so profit stays minimal for now. The goal is to speed up adoption, and the official checklist says to invest heavily in this round.",
      steps: [
        "Read Top Concerns from Previous Quarter before making any decisions.",
        "Make sure every target segment has at least one brand designed from the Customer Needs matrix.",
        "Watch \"Advertising Overview.\" Give every bike its own ad, with 5–6 items chosen and ordered by customer needs.",
        "Check Price Willing to Pay (Quick Link) for each segment's maximum price before you set prices. Rebates are optional.",
        "Sales channel: target 30–70 units of demand per salesperson this quarter.",
        "Buy more 3D printers.",
        "Update the Pro Forma Cash Flow the same way as Q1, then run Final Check."
      ],
      log: "Write down: prices, ad budgets, ad content, number of salespeople, printers added."
    },
    {
      title: "Adjust", sub: "Course Unit 4 · first score appears",
      goal: "Read your test-market results and adjust strategy and tactics. Your first score shows up now under Performance Report → Balanced Scorecard, as Total Performance in the top right. A low score here is normal. If it's 0.000, stop and book an instructor call before you continue.",
      steps: [
        "Review results and Top Concerns before deciding anything.",
        "Brand and ad ratings: 100 means a perfect fit. Aim for 70 or higher until new technology arrives in Q5. Update, delete, or replace any brand under 70.",
        "Widen the product line. Offering more brands is an advantage.",
        "Pricing: new competitor price data is available. You can be the low-cost leader by as little as $5. Aim for a price rating near 100 while protecting margin.",
        "Internet marketing becomes available this quarter. Consider using it.",
        "If you're stuck, study competitors' strengths and weaknesses and copy their good moves.",
        "Keep adding capacity to match demand."
      ],
      log: "Write down: your Q3 score, Top Concerns, brand and ad ratings, what you changed and why, and any internet marketing spend (useful for the marketing topic)."
    },
    {
      title: "Venture capital and R&D", sub: "Course Unit 5 · switch to the cumulative scorecard",
      goal: "Starting now, watch the Cumulative Balanced Scorecard. It has to be 0.001 or higher and should rise every quarter. If it isn't improving, book an instructor call before you play Q4.",
      steps: [
        "Venture capitalists invest $2,500,000 automatically.",
        "With high brand judgment, you can be more aggressive with demand projections.",
        "Demand projections run off bikes sold per salesperson. Raise that number now; it should climb a lot through Q4–Q6.",
        "Keep increasing fixed capacity (3D printers) to meet demand.",
        "Open new sales outlets. More distribution drives volume up and unit costs down.",
        "Buy R&D features your segments value. They feed the new technology you'll add to brands in Q5."
      ],
      log: "Write down: R&D features bought and their cost, new outlets, salespeople and units per salesperson, capacity added, cash after the VC money. These support the R&D, store, sales force, and loans/cash topics."
    },
    {
      title: "Upgrade and expand", sub: "Course Unit 6 · tactics over strategy",
      goal: "Your strategy is probably set by now. Shift to adjusting tactics so you get more from what you've already invested. New technology is available.",
      steps: [
        "Add the R&D features you bought in Q4 to your bike brands.",
        "Move salespeople between outlets and between segments to where demand is.",
        "Expand sales outlets, working toward all four.",
        "Reposition advertising across brands, segments, and outlets.",
        "Introduce another brand into a target segment.",
        "Adjust salary, health benefits, vacation, and pensions.",
        "Rebalance prices: raise one brand's price while lowering another's.",
        "Demand per salesperson should be heading toward 300 or more."
      ],
      log: "Write down: brands upgraded, salespeople moved, outlets added, price and ad changes."
    },
    {
      title: "Final push", sub: "Course Unit 7 · last decisions",
      goal: "Same tactics as Q5, tuned with Q5's results. Whatever the business looks like after Q6 is what your Task 2 SWOT describes.",
      steps: [
        "Review Q5 results and Top Concerns first.",
        "Push units per salesperson to 300 or more if your bikes are meeting customer needs.",
        "Keep capacity ahead of demand to avoid stockouts.",
        "Fine-tune prices, ads, and sales force placement against competitors.",
        "Note which competitors are gaining on you and which opportunities you didn't get to. Those become your Task 2 threat and opportunity.",
        "After Q6 processes, check that the cumulative total is 0.001 or higher. If it isn't, contact your instructor right away."
      ],
      log: "Write down: final positions by segment and city, competitor threats, untapped opportunities."
    }
  ];
  $("#quarters").innerHTML = quarters.map((q, i) => `
    <details class="quarter" id="q-${i + 1}">
      <summary><span class="q">Q${i + 1}</span><span class="t">${esc(q.title)}<small>${esc(q.sub)}</small></span><span class="chev" aria-hidden="true">▸</span></summary>
      <div class="body">
        <p>${esc(q.goal)}</p>
        <ul class="checks" data-group="q${i + 1}">
          ${q.steps.map((s, j) => `<li><input type="checkbox" id="q${i + 1}s${j}"><label for="q${i + 1}s${j}">${esc(s)}</label></li>`).join("")}
        </ul>
        <div class="callout"><p><strong>Log it.</strong> ${esc(q.log)}</p></div>
      </div>
    </details>`).join("");

  // open a quarter when navigated to via the route
  function openFromHash() {
    const el = location.hash && document.getElementById(location.hash.slice(1));
    if (el && el.tagName === "DETAILS") el.open = true;
  }
  window.addEventListener("hashchange", openFromHash);
  openFromHash();

  /* ---------- checklists ---------- */
  function bindChecks() {
    const checks = get("checks", {});
    $$("ul.checks input[type=checkbox]").forEach(cb => {
      cb.checked = !!checks[cb.id];
      cb.addEventListener("change", () => {
        const c = get("checks", {});
        c[cb.id] = cb.checked;
        set("checks", c);
        updateMeter();
      });
    });
  }
  function updateMeter() {
    const boxes = $$("ul.checks input[type=checkbox]");
    const done = boxes.filter(b => b.checked).length;
    $("#meterText").textContent = `${done} of ${boxes.length} checklist items done`;
    $("#meterBar").style.width = boxes.length ? (done / boxes.length * 100) + "%" : "0";
  }

  /* ---------- autosave fields ---------- */
  function bindSaveFields(root = document) {
    const fields = get("fields", {});
    $$("[data-save]", root).forEach(el => {
      if (fields[el.id] !== undefined) el.value = fields[el.id];
      el.addEventListener("input", () => {
        const f = get("fields", {});
        f[el.id] = el.value;
        set("fields", f);
        if (el.id === "sm_goal") renderSmart();
      });
    });
  }

  /* ---------- decision log ---------- */
  const logBody = $("#logTable tbody");
  function renderLog() {
    const log = get("log", []);
    logBody.innerHTML = log.length ? log.map((r, i) => `
      <tr><td>${esc(r.q)}</td><td>${esc(r.area)}</td><td>${esc(r.what)}</td><td>${esc(r.why)}</td>
      <td><button class="btn ghost" data-del="${i}" aria-label="Delete entry ${i + 1}">Delete</button></td></tr>`).join("")
      : `<tr><td colspan="5">No entries yet. Add one after each quarter's decisions.</td></tr>`;
  }
  $("#logAdd").addEventListener("click", () => {
    const what = $("#logWhat").value.trim();
    if (!what) { $("#logStatus").textContent = "Enter the decision first."; return; }
    const log = get("log", []);
    log.push({ q: $("#logQ").value, area: $("#logArea").value, what, why: $("#logWhy").value.trim() });
    log.sort((a, b) => a.q.localeCompare(b.q));
    set("log", log);
    $("#logWhat").value = ""; $("#logWhy").value = "";
    $("#logStatus").textContent = "Added.";
    renderLog();
  });
  logBody.addEventListener("click", e => {
    const b = e.target.closest("[data-del]");
    if (!b) return;
    const log = get("log", []);
    log.splice(+b.dataset.del, 1);
    set("log", log);
    renderLog();
  });
  $("#logCopy").addEventListener("click", () => {
    const log = get("log", []);
    copyText(log.map(r => `${r.q} | ${r.area} | ${r.what}${r.why ? " | Why: " + r.why : ""}`).join("\n") || "(empty log)", $("#logStatus"));
  });
  $("#logClear").addEventListener("click", () => {
    if (!get("log", []).length) return;
    if (confirm("Delete every entry in the decision log? This can't be undone.")) { set("log", []); renderLog(); }
  });

  /* ---------- tabs helper ---------- */
  function makeTabs(tabsEl, panelsEl, count, labelFn, panelHtml) {
    tabsEl.innerHTML = Array.from({ length: count }, (_, i) =>
      `<button role="tab" id="${tabsEl.id}-t${i}" aria-controls="${tabsEl.id}-p${i}" aria-selected="${i === 0}">${labelFn(i)}</button>`).join("");
    panelsEl.innerHTML = Array.from({ length: count }, (_, i) =>
      `<div role="tabpanel" id="${tabsEl.id}-p${i}" aria-labelledby="${tabsEl.id}-t${i}" ${i ? "hidden" : ""}>${panelHtml(i)}</div>`).join("");
    tabsEl.addEventListener("click", e => {
      const b = e.target.closest("button[role=tab]");
      if (!b) return;
      $$("button[role=tab]", tabsEl).forEach((t, i) => {
        const on = t === b;
        t.setAttribute("aria-selected", on);
        $(`#${tabsEl.id}-p${i}`).hidden = !on;
      });
    });
  }

  /* ---------- Task 1 worksheet ---------- */
  const TOPICS = {
    "": { name: "Choose a topic", src: "" },
    marketing: { name: "Marketing (advertising and internet marketing)", src: "Final Income Statement, Expenses section (advertising, internet/web marketing)" },
    store: { name: "Store expenses", src: "Final Income Statement, Expenses section (sales outlet/store expenses)" },
    salesforce: { name: "Sales force", src: "Final Income Statement, Expenses section (sales force costs)" },
    rd: { name: "Research and development", src: "Final Income Statement, Expenses section (research and development)" },
    loans: { name: "Use of loans or cash", src: "Final Income Statement, Expenses and Profitability section (interest, net income) and/or Final Balance Sheet, Debt/Cash section" }
  };
  makeTabs($("#t1tabs"), $("#t1panels"), 3, i => `Topic ${i + 1}`, i => `
    <div class="field"><label for="t1_${i}_topic">Topic</label>
      <select id="t1_${i}_topic" data-save>${Object.entries(TOPICS).map(([k, v]) => `<option value="${k}">${esc(v.name)}</option>`).join("")}</select>
      <span class="help" id="t1_${i}_src"></span></div>
    <div class="row">
      <div class="field"><label for="t1_${i}_q">Quarter(s)</label><input type="text" id="t1_${i}_q" data-save placeholder="Q4"></div>
      <div class="field"><label for="t1_${i}_amt">Amount or setting</label><input type="text" id="t1_${i}_amt" data-save placeholder="$250,000 per quarter; 8 salespeople"></div>
    </div>
    <div class="field"><label for="t1_${i}_dec">C2a · Specific decision</label><textarea id="t1_${i}_dec" data-save placeholder="What exactly you did in the sim"></textarea></div>
    <div class="field"><label for="t1_${i}_why">C2b · Why you made it</label><textarea id="t1_${i}_why" data-save placeholder="The data or situation that led to it: research, Top Concerns, competitor move, cash position"></textarea></div>
    <div class="row">
      <div class="field"><label for="t1_${i}_line">Statement line (exact name)</label><input type="text" id="t1_${i}_line" data-save placeholder="Advertising"></div>
      <div class="field"><label for="t1_${i}_val">Figure from final statement</label><input type="text" id="t1_${i}_val" data-save placeholder="$1,204,500"></div>
    </div>
    <div class="field"><label for="t1_${i}_eff">C2c · Financial effect</label><textarea id="t1_${i}_eff" data-save placeholder="How it changed revenue, expenses, profit, or cash, and what the figure shows"></textarea></div>`);

  function syncTopicHelp() {
    for (let i = 0; i < 3; i++) {
      const v = $(`#t1_${i}_topic`).value;
      $(`#t1_${i}_src`).textContent = v ? "Cite from: " + TOPICS[v].src : "";
      $(`#t1tabs-t${i}`).textContent = v ? TOPICS[v].name.split(" (")[0] : `Topic ${i + 1}`;
    }
  }
  $("#t1panels").addEventListener("change", e => { if (e.target.id.endsWith("_topic")) syncTopicHelp(); });

  const v = id => ($("#" + id)?.value || "").trim();
  $("#t1copy").addEventListener("click", () => {
    let out = `BUSINESS PERFORMANCE REPORT OUTLINE (rewrite in your own words)\n\nC1. Business overview\nCompany: ${v("c1name")}\nSales outlet locations:\n${v("c1outlets")}\nProducts:\n${v("c1products")}\nManufacturing:\n${v("c1mfg")}\n`;
    for (let i = 0; i < 3; i++) {
      const t = v(`t1_${i}_topic`);
      out += `\nC2. Topic ${i + 1}: ${t ? TOPICS[t].name : "(not chosen)"}\n` +
        `  a. Decision (${v(`t1_${i}_q`)}; ${v(`t1_${i}_amt`)}): ${v(`t1_${i}_dec`)}\n` +
        `  b. Why: ${v(`t1_${i}_why`)}\n` +
        `  c. Effect: ${v(`t1_${i}_eff`)}\n` +
        `     Data: ${v(`t1_${i}_line`)} = ${v(`t1_${i}_val`)} (${t ? TOPICS[t].src : "source"}) (Marketplace Simulations, 2026${t === "loans" ? "a/b" : "a"})\n`;
    }
    $("#t1out").textContent = out;
    copyText(out, $("#t1status"));
  });

  $("#t1check").addEventListener("click", () => {
    const issues = [];
    if (!v("c1outlets")) issues.push("C1: list your sales outlet locations.");
    if (!v("c1products")) issues.push("C1: describe the types of products.");
    if (!/3d|print/i.test(v("c1mfg"))) issues.push("C1: manufacturing should mention the 3D-printed carbon-fiber process.");
    const picked = [0, 1, 2].map(i => v(`t1_${i}_topic`));
    if (picked.some(p => !p)) issues.push("C2: choose all three topics.");
    if (new Set(picked.filter(Boolean)).size < picked.filter(Boolean).length) issues.push("C2: the three topics must be different.");
    for (let i = 0; i < 3; i++) {
      const n = `Topic ${i + 1}`;
      if (!v(`t1_${i}_dec`)) issues.push(`${n} C2a: add the specific decision.`);
      else if (!/q\s?[1-6]|quarter\s?[1-6]/i.test(v(`t1_${i}_q`) + " " + v(`t1_${i}_dec`))) issues.push(`${n} C2a: name the quarter so it reads as a specific decision.`);
      if (!v(`t1_${i}_why`)) issues.push(`${n} C2b: explain why.`);
      if (!v(`t1_${i}_eff`)) issues.push(`${n} C2c: explain the financial effect.`);
      if (!/\d/.test(v(`t1_${i}_val`))) issues.push(`${n} C2c: add a dollar figure from your final statement.`);
      if (!v(`t1_${i}_line`)) issues.push(`${n} C2c: name the exact statement line.`);
    }
    $("#t1out").textContent = issues.length
      ? "Fix before writing:\n• " + issues.join("\n• ")
      : "Every required piece is filled in. Now write it in your own words, cite the statements, and run Grammarly.";
  });

  /* ---------- Task 2 worksheet ---------- */
  makeTabs($("#t2tabs"), $("#t2panels"), 3, i => `Graph ${i + 1}`, i => `
    <div class="field"><label for="g_${i}_name">Graph name (Market section)</label><input type="text" id="g_${i}_name" data-save placeholder="Total market share"></div>
    <div class="field"><label for="g_${i}_trend">What it shows, Q1–Q6</label><textarea id="g_${i}_trend" data-save placeholder="Our share rose from 8% in Q2 to 21% in Q5, then dipped to 18% in Q6"></textarea></div>
    <div class="row">
      <div class="field"><label for="g_${i}_turn">Turning point quarter(s)</label><input type="text" id="g_${i}_turn" data-save placeholder="Q3 and Q6"></div>
      <div class="field"><label for="g_${i}_ev">Evidence</label><input type="text" id="g_${i}_ev" data-save placeholder="Top Concern in Q6: competitor X lowered Speed price"></div>
    </div>
    <div class="field"><label for="g_${i}_cause">Decisions or events that caused it</label><textarea id="g_${i}_cause" data-save placeholder="Opened Amsterdam in Q3 and reworked the Speed ad; competitor launched a cheaper Speed bike in Q6"></textarea></div>`);

  const SMART = [
    { k: "S", name: "Specific", test: g => g.length >= 60 && /(segment|share|demand|profit|net income|revenue|brand|outlet|store|city|sales|recreation|mountain|speed|cost)/i.test(g), tip: "Name the exact thing to change: a segment, brand, city, or metric." },
    { k: "M", name: "Measurable", test: g => /\d/.test(g), tip: "Include a number or percentage target." },
    { k: "A", name: "Attainable", test: g => /from\s+\$?\d|\bby\s+(adding|opening|hiring|raising|lowering|reducing|increasing|launching|funding|investing|cutting|expanding)/i.test(g), tip: "Show a baseline (\"from 14% to 20%\") or the action that gets you there (\"by opening…\")." },
    { k: "R", name: "Relevant", test: g => /(segment|share|profit|net income|revenue|cash|demand|brand|cost|scorecard|performance)/i.test(g), tip: "Tie it to a business result shown in your SWOT or graphs." },
    { k: "T", name: "Time-bound", test: g => /(q|quarter)\s?[7-9]\b/i.test(g) && !/(q|quarter)\s?(1[0-9]|[1-6])\b/i.test(g.replace(/from\s+(q|quarter)\s?6/i, "")), tip: "Give a deadline within Quarters 7–9, such as \"by the end of Quarter 8\"." }
  ];
  function renderSmart() {
    const g = v("sm_goal");
    $("#smartcheck").innerHTML = SMART.map(s => {
      const ok = g && s.test(g);
      return `<li class="${ok ? "ok" : "no"}"><span class="mark" aria-hidden="true">${ok ? "✓" : "·"}</span><span><strong>${s.k}, ${s.name}:</strong> ${ok ? "looks covered." : esc(s.tip)}</span></li>`;
    }).join("");
  }

  $("#t2copy").addEventListener("click", () => {
    let out = `COMPETITIVE ANALYSIS OUTLINE (rewrite in your own words)\n\nA. SWOT, end of Quarter 6\n` +
      `Strength: ${v("sw_s")}\n  Justification: ${v("sw_sj")}\n` +
      `Weakness: ${v("sw_w")}\n  Justification: ${v("sw_wj")}\n` +
      `Opportunity (unmet): ${v("sw_o")}\n  Justification: ${v("sw_oj")}\n` +
      `Threat (unresolved): ${v("sw_t")}\n  Justification: ${v("sw_tj")}\n\nB. Strategic graphs (Market section, Q7)\n`;
    for (let i = 0; i < 3; i++) {
      out += `Figure ${i + 1}: ${v(`g_${i}_name`)} (Marketplace Simulations, 2026d)\n  Shows: ${v(`g_${i}_trend`)}\n  Turning point: ${v(`g_${i}_turn`)}\n  Caused by: ${v(`g_${i}_cause`)}\n  Evidence: ${v(`g_${i}_ev`)}\n`;
    }
    out += `\nC. SMART goal, Q7–Q9\nGoal: ${v("sm_goal")}\nWhy / business need: ${v("sm_need")}\n`;
    $("#t2out").textContent = out;
    copyText(out, $("#t2status"));
  });

  /* ---------- flashcards ---------- */
  const cards = [
    ["Passing cut score", "Cumulative total performance of 0.001 or higher on the final Cumulative Balanced Scorecard (viewed in Q7)."],
    ["Task 1 uploads", "4 files: Cumulative Balanced Scorecard .xlsx, Final Income Statement .xlsx, Final Balance Sheet .xlsx, Business Performance Report (Word or PDF)."],
    ["Verification Details", "A tab that must be inside each exported Excel file. The files must also be uploaded unaltered. No PDFs or screenshots."],
    ["C1 must include", "Sales outlet locations, types of products produced, and how products are manufactured."],
    ["The five C2 topics", "Marketing (ads and internet), store expenses, sales force, R&D, use of loans or cash. Pick three."],
    ["Data source: marketing, store, sales force, R&D", "The Expenses section of the Final Income Statement."],
    ["Data source: loans or cash", "Expenses and Profitability section of the Final Income Statement, and/or the Debt/Cash section of the Final Balance Sheet."],
    ["C2a vs. strategy", "C2a wants a specific decision (quarter + action + amount), not a general approach."],
    ["SWOT timing", "Must reflect the business at the end of Quarter 6."],
    ["Opportunity in Task 2", "Must be one that has NOT been met yet."],
    ["Threat in Task 2", "Must be one that has NOT been resolved yet."],
    ["Strategic graphs", "Three separate line graphs from the Market section, taken in Quarter 7 (they cover Q1–Q6)."],
    ["SMART", "Specific, Measurable, Achievable, Relevant, Time-bound."],
    ["SMART goal window", "Quarters 7–9 (the next one to three quarters)."],
    ["Task order", "Task 2 can't be submitted until Task 1 has passed."],
    ["Demand per salesperson", "30–70 in Q2, climbing to about 300 or more by Q5–Q6, per WGU's simulation checklist."],
    ["Brand judgment", "How well a bike's features match a segment's needs. It drives demand and marketing effectiveness."],
    ["Ending cash target", "About $300,000 on the Pro Forma Cash Flow. Don't hoard cash or park it in a CD; invest it in the business."],
    ["Q1 scoring", "Q1 is a test round and isn't counted. The first score shows at the start of Q3; the cumulative scorecard starts in Q4."],
    ["Brand rating target", "70 or higher is good until new technology arrives in Q5. Under 70: update, delete, or replace the brand."],
    ["Venture capital", "$2,500,000, invested automatically in Q4."],
    ["How bikes are made", "Carbon fiber on 3D printers in your own facility, built to order. Finished bikes ship straight to the customer with no inventory or warehouse: the leanest possible form of manufacturing."],
    ["Professional communication", "Checked by Grammarly for Education. The submission won't pass without it."]
  ];
  let order = cards.map((_, i) => i), ci = 0;
  const cardEl = $("#card");
  function showCard() {
    const [f, b] = cards[order[ci]];
    cardEl.classList.remove("flipped");
    $("#cardFront").textContent = f;
    $("#cardBack").textContent = b;
    $("#cardMeta").textContent = `Card ${ci + 1} of ${cards.length} · click or press Enter to flip`;
  }
  const flip = () => cardEl.classList.toggle("flipped");
  cardEl.addEventListener("click", flip);
  cardEl.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); flip(); } });
  $("#cardFlip").addEventListener("click", flip);
  $("#cardNext").addEventListener("click", () => { ci = (ci + 1) % cards.length; showCard(); });
  $("#cardPrev").addEventListener("click", () => { ci = (ci - 1 + cards.length) % cards.length; showCard(); });
  $("#cardShuffle").addEventListener("click", () => {
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    ci = 0; showCard();
  });

  /* ---------- quiz ---------- */
  const quiz = [
    { q: "Which of these is NOT an allowed C2 topic in Task 1?", o: ["Sales force", "Pricing", "Research and development", "Use of loans or cash"], a: 1, e: "The list is marketing, store expenses, sales force, R&D, and loans or cash. Pricing isn't on it, so it fails C2." },
    { q: "You chose R&D as a topic. Where must the supporting figure come from?", o: ["Cumulative Balanced Scorecard", "Expenses section of the Final Income Statement", "Debt section of the Final Balance Sheet", "Any quarter's income statement"], a: 1, e: "Marketing, store, sales force, and R&D figures come from the Expenses section of the Final Income Statement." },
    { q: "Your scorecard export is perfect, but you saved it as a PDF to make it look nicer. What happens?", o: ["Fine, as long as numbers match", "Fails aspect A: it must be the unaltered Excel file with Verification Details", "Only loses professional-communication points", "Accepted if you include a screenshot too"], a: 1, e: "Results aren't accepted as PDF or screenshot. Upload the unaltered .xlsx with the Verification Details tab." },
    { q: "Which is a valid Task 2 opportunity?", o: ["Entering New York City, which you did in Q3", "Expanding into Rio de Janeiro, which has strong Mountain demand and where you have no outlet yet", "Having the highest brand judgment in Speed", "A competitor cutting prices"], a: 1, e: "The opportunity must still be unmet at the end of Q6. Option A was already met, C is a strength, and D is a threat." },
    { q: "In the D361 course text, the A and R in SMART stand for:", o: ["Accurate, Rigorous", "Attainable, Relevant/Realistic", "Aggressive, Risky", "Aligned, Reported"], a: 1, e: "The course uses specific, measurable, attainable, relevant/realistic, and timed. The Task 2 page says achievable; treat attainable and achievable as the same idea." },
    { q: "Which SMART goal meets the time requirement?", o: ["Reach 25% Speed share by Quarter 12", "Reach 25% Speed share eventually", "Reach 25% Speed share by the end of Quarter 8", "Reach 25% Speed share in Quarter 5"], a: 2, e: "The goal has to land within Quarters 7–9." },
    { q: "Where do the three Task 2 graphs come from?", o: ["Financial section, any quarter", "Market section, viewed in Quarter 7", "Market section, viewed in Quarter 4", "Any section, as long as there are three"], a: 1, e: "Three separate line graphs from the Market section, captured in the final quarter (Q7), covering Q1–Q6." },
    { q: "Which C2a entry reads as a specific decision?", o: ["We focused on marketing throughout the sim", "We believed advertising was important", "In Q4 we raised the Speed brand's NYC ad budget from $60,000 to $110,000", "Marketing helped our company"], a: 2, e: "C2a wants a concrete sim decision: when, what, and how much." },
    { q: "Per the WGU checklist, what ending cash balance should you aim for each quarter?", o: ["As much as possible, parked in a CD", "About $300,000, with extra cash reinvested", "Exactly $0", "$2,500,000"], a: 1, e: "Aim for roughly $300K. The game rewards investing extra cash aggressively over holding it." },
    { q: "Your Mountain brand rating is 62 in Q3. What does the checklist say to do?", o: ["Nothing until Q5", "Update the brand, delete it, or create a new one", "Lower the price only", "Add every available component"], a: 1, e: "70 is the target until new tech arrives in Q5. Below 70, rework, delete, or replace the brand." },
    { q: "How many items should each ad feature, per the WGU checklist?", o: ["1–2", "5–6", "10 or more", "As many as fit"], a: 1, e: "5–6 items, chosen and prioritized from the Customer Needs matrix." },
    { q: "Why can a profitable company still score near zero on total performance?", o: ["Profit doesn't count", "Total performance combines all scorecard areas, so one near-zero area drags it down", "Only market share counts", "The score resets in Q7"], a: 1, e: "It's a balanced scorecard. Neglecting an area like R&D or market share pulls the total down." },
    { q: "What does Task 1 C1 require about manufacturing?", o: ["Nothing", "Where you bought bikes wholesale", "How products are made: 3D-printed carbon fiber in your own capacity", "Supplier contracts"], a: 2, e: "C1 needs outlet locations, product types, and how the products are manufactured." }
  ];
  let qi = 0, score = 0;
  function showQ() {
    const item = quiz[qi];
    $("#quizMeta").textContent = `Question ${qi + 1} of ${quiz.length} · Score ${score}`;
    $("#quizQ").textContent = item.q;
    $("#quizExplain").textContent = "";
    $("#quizOpts").innerHTML = item.o.map((o, i) => `<button data-i="${i}">${esc(o)}</button>`).join("");
    $("#quizNext").textContent = qi === quiz.length - 1 ? "See score" : "Next question";
  }
  $("#quizOpts").addEventListener("click", e => {
    const b = e.target.closest("button");
    if (!b || b.disabled) return;
    const item = quiz[qi], pick = +b.dataset.i;
    $$("#quizOpts button").forEach((x, i) => {
      x.disabled = true;
      if (i === item.a) x.classList.add("right");
      else if (i === pick) x.classList.add("wrong");
    });
    if (pick === item.a) score++;
    $("#quizExplain").textContent = (pick === item.a ? "Correct. " : "Not quite. ") + item.e;
    $("#quizMeta").textContent = `Question ${qi + 1} of ${quiz.length} · Score ${score}`;
  });
  $("#quizNext").addEventListener("click", () => {
    if (qi < quiz.length - 1) { qi++; showQ(); }
    else {
      $("#quizQ").textContent = `You scored ${score} of ${quiz.length}.`;
      $("#quizOpts").innerHTML = "";
      $("#quizExplain").textContent = score === quiz.length ? "Every answer right." : "Restart to try the ones you missed.";
    }
  });
  $("#quizRestart").addEventListener("click", () => { qi = 0; score = 0; showQ(); });

  $("#practiceTabs").addEventListener("click", e => {
    const b = e.target.closest("button[role=tab]");
    if (!b) return;
    const cardsOn = b.id === "tabCards";
    $("#tabCards").setAttribute("aria-selected", cardsOn);
    $("#tabQuiz").setAttribute("aria-selected", !cardsOn);
    $("#cardsPanel").hidden = !cardsOn;
    $("#quizPanel").hidden = cardsOn;
  });

  /* ---------- glossary ---------- */
  const glossary = [
    ["Ad judgment", "The sim's rating of how well an ad's message and feature order fit what the target segment wants."],
    ["Balanced scorecard", "A performance report that scores several areas (financial, market, marketing, investment in the future, HR, assets, and more) rather than profit alone. Kaplan and Norton introduced the concept."],
    ["Brand judgment", "The sim's rating of how well a bike's features fit a segment's needs."],
    ["Capacity", "How many bikes your 3D printers can produce per quarter. Too little causes stockouts; too much ties up cash."],
    ["Cumulative total performance", "The running combined scorecard result across all quarters. Must be at least 0.001 to pass."],
    ["Demand per salesperson", "Units of demand divided by number of salespeople. Used to size the sales force."],
    ["Fixed capacity", "Production capacity set by the number of 3D printers you own. Overtime can cover short gaps."],
    ["Goal / objective", "A broad outcome the company aims for. The sim calls goals objectives."],
    ["Strategy", "The approach you take to reach a goal, such as differentiation or cost leadership."],
    ["Tactic", "A specific tool or action that carries out a strategy, like an ad campaign or a price change."],
    ["Pro Forma Cash Flow", "The sim's projected cash statement. Update it after entering decisions: modify, load data, calculate, save."],
    ["Build to order", "Bikes are produced as orders arrive and shipped directly, so the company holds no inventory."],
    ["Final Check", "The sim tool that flags errors in a section before you submit a quarter."],
    ["Market potential", "Estimated demand for a segment in a given city."],
    ["Market share", "Your company's portion of total units sold in a segment or market."],
    ["Net income", "Profit after all expenses, interest, and taxes."],
    ["Price willing to pay", "The range a segment will accept for a bike that meets its needs."],
    ["SMART goal", "Specific, Measurable, Attainable, Relevant/Realistic, Timed (course wording). The Task 2 page says Achievable and Time-bound."],
    ["Strategic line graphs", "Sim graphs that track metrics across quarters. Task 2 needs three from the Market section."],
    ["SWOT", "Strengths and weaknesses (internal), opportunities and threats (external)."],
    ["Top Concerns", "The sim's summary of the biggest problems from the previous quarter."],
    ["Venture capital", "Outside equity investment raised mid-game to fund growth."],
    ["Web sales center", "An online sales channel, in addition to physical store outlets."]
  ];
  $("#glossaryList").innerHTML = glossary.map(([t, d]) => `<dt>${esc(t)}</dt><dd>${esc(d)}</dd>`).join("");

  /* ---------- init ---------- */
  bindSaveFields();
  bindChecks();
  syncTopicHelp();
  renderSmart();
  renderLog();
  renderRoute();
  showCard();
  showQ();
})();
