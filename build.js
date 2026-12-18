const L = require("./lib.js");
const { D, fs, path, ROOT, NAVY, GREY, LINE, FONT, W, FILL, runs, body, bullet, frontTitle, spacer, caption, note, table, sheet, keyBox, figure, footer, REG, resetCounters } = L;
const { Document, Packer, Paragraph, TextRun, ImageRun, AlignmentType, BorderStyle, HeadingLevel, LevelFormat, NumberFormat, TabStopType, LeaderType, SectionType, ShadingType } = D;

const PAGES = fs.existsSync(path.join(__dirname, "pages.json")) ? JSON.parse(fs.readFileSync(path.join(__dirname, "pages.json"))) : {};
const csv = (f) => { const t = fs.readFileSync(path.join(ROOT, "sql/results", f + ".csv"), "utf8").trim().split(/\r?\n/); const parse = (l) => { const o = []; let c = "", q = false; for (let i = 0; i < l.length; i++) { const ch = l[i]; if (ch === '"') { if (q && l[i + 1] === '"') { c += '"'; i++; } else q = !q; } else if (ch === "," && !q) { o.push(c); c = ""; } else c += ch; } o.push(c); return o; }; const h = parse(t[0]); return t.slice(1).map(l => { const v = parse(l); return Object.fromEntries(h.map((k, i) => [k, v[i]])); }); };
const n0 = (x) => Number(x).toLocaleString("en-US");
const HEADS = [];
const H1 = (t) => { HEADS.push({ level: 1, text: t }); return L.h1(t); };
const H2 = (t) => { HEADS.push({ level: 2, text: t }); return L.h2(t); };
const H1p = (t) => { HEADS.push({ level: 1, text: t }); return new Paragraph({ heading: HeadingLevel.HEADING_1, pageBreakBefore: true, keepNext: true, children: [new TextRun({ text: t, font: FONT })] }); };
const code = (lines) => lines.map((t, i) => new Paragraph({ keepLines: true, keepNext: i < lines.length - 1, spacing: { after: i === lines.length - 1 ? 160 : 0, line: 228 }, shading: { type: ShadingType.CLEAR, fill: "F3F6FA", color: "auto" }, indent: { left: 120, right: 120 },
  children: [new TextRun({ text: t || " ", font: "Courier New", size: 16, color: "222222" })] }));

function content() {
  HEADS.length = 0; resetCounters();
  const m05 = csv("m05_completeness_before_after"), m06 = csv("m06_distinct_values_before_after"), m07 = csv("m07_validation_rules"), m08 = csv("m08_impact_on_business_numbers"),
        m13 = csv("m13_detection_vs_injection_log"), m04 = csv("m04_issues_by_type"), m03 = csv("m03_issues_by_field"), acc = csv("accuracy_by_field"),
        p03 = csv("profile/p03_order_date_formats"), p04 = csv("profile/p04_numeric_formats_unit_price"), p07 = csv("profile/p07_quantity_profile"), p09 = csv("profile/p09_phone_length_profile"),
        p05 = csv("profile/p05_distinct_spellings"), city = csv("m10_clean_revenue_by_city"), cat = csv("m11_clean_revenue_by_category"), mon = csv("m12_clean_monthly_revenue");
  const out = [];
  const add = (...x) => x.flat().forEach(e => out.push(e));

  // ===================== EXECUTIVE SUMMARY =====================
  add(new Paragraph({ heading: HeadingLevel.HEADING_1, pageBreakBefore: true, keepNext: true, children: [new TextRun({ text: "Executive summary", font: FONT })] })); HEADS.push({ level: 1, text: "Executive summary" });
  add(body("This report documents an end-to-end data cleaning project. A fictional online shop in Mozambique exports its orders as one CSV file of 5,210 rows and 16 columns. The file carries about 19,500 deliberately injected defects: duplicate rows, missing values, three date formats, seven price formats, 75 spellings for ten cities, invalid phone numbers and e-mails, impossible dates, and quantities, prices and totals that break basic business rules. The report profiles the problems, designs validation rules, builds a SQL cleaning pipeline in SQLite, measures the result in Excel, and checks it against a hidden answer key."));
  add(body("All data are synthetic. They were produced by a seeded generator (scripts/generate_dataset.py) so that every error is known in advance. This makes it possible to measure how accurate the cleaning is, which is rarely possible with real data. No real customer, company or transaction appears in this report."));
  add(body("Headline findings", { bold: true, color: NAVY, keepNext: true, after: 60 }));
  add(bullet("**The raw file cannot be trusted for reporting.** A naive query on it counts 5,210 orders instead of 5,000, finds 77 cities instead of 10 and 124 products instead of 20, and reports only 51% of the March orders (233 of 456) because most dates are not in a single format. Revenue is understated by 8% and Mobile Money orders by 26%."));
  add(bullet("**A small number of problem types create most of the volume.** Inconsistent formats account for about 17,700 of the 19,500 defects (phone, dates, numbers, letter case). They are mechanical to fix. Business-rule violations such as wrong totals, impossible dates and out-of-range quantities are rarer (about 400 cases) but are the ones that change the numbers."));
  add(bullet("**Most gaps can be closed from other fields, not by guessing.** Quantity, discount, unit price, category and total are recovered from the catalogue and from the arithmetic relationship total = quantity x price x (1 - discount). Missing name, phone, e-mail and city are filled with the most frequent valid value of the same customer. Where no safe repair exists, the row goes to quarantine with a reason: 96 orders (1.9%)."));
  add(bullet("**The clean table passes all 14 validation rules.** Violations fall from thousands to zero, and the table enforces the rules with CHECK constraints so that bad data cannot re-enter. 4,904 orders are delivered to analysis."));
  add(bullet("**Accuracy against the answer key is 99.8% of cells.** Eleven of 14 fields are 100% correct. The three imperfect fields are those where the raw value was missing and no other field could restore it: payment method (98.8%), delivery date (99.0%) and status (99.65%). The pipeline writes Unknown or leaves a gap rather than inventing a value."));
  add(bullet("**Cleaning changes the business answer.** After cleaning, orders, revenue, delivered orders, Mobile Money orders and March orders are all within 3% of the truth. The remaining gap is the 96 quarantined orders, a deliberate choice: a missing order is better than a wrong one."));
  add(body("Implications", { bold: true, color: NAVY, keepNext: true, after: 60, before: 120 }));
  add(bullet("Treat cleaning as a documented, repeatable pipeline (raw layer, staging, rules, clean table, log), not as manual edits. Every fix in this project is traceable to a rule."));
  add(bullet("Validate at the door: constraints on the clean table and a standard list of values (cities, products, payment methods, statuses) would prevent most of the formatting problems at source."));
  add(bullet("Report quarantine and Unknown counts next to every KPI, so decision makers know how much of the data was repaired, recovered or excluded."));

  // ===================== 1. STUDY DESIGN =====================
  add(H1p("1. Study design, evidence base and reading guide"));
  add(H2("1.1 Purpose and structure"));
  add(body("The project asks one question: how far can a messy transactional export be turned into a trusted analytical table using only SQL and Excel, and how can that be proven? It follows the sequence a data analyst would follow on a real engagement: profile the file, define the problems, set validation rules, build the pipeline, measure before and after, and test the result against an independent standard."));
  add(body("The report addresses ten cleaning areas, labelled (a) to (j) in Section 3: duplicates, missing values, dates, numbers and currency, text and categories, contact data, business rules, recovery from related fields, quarantine, and the data-quality log. Each area states the problem, the rule, the treatment, the evidence and the limits."));
  add(caption("table", "Cleaning outcome at a glance"));
  add(table(["Stage", "Rows", "What happened"], [
    ["Raw export", { t: "5,210", align: "right" }, "16 text columns, loaded without any conversion"],
    ["Unique orders", { t: "5,000", align: "right" }, "210 surplus rows removed (150 exact copies, 60 near copies)"],
    ["Quarantined", { t: "96", align: "right" }, "Rows that cannot be repaired safely, kept with a reason"],
    ["Clean orders", { t: "4,904", align: "right" }, "Passes 14 of 14 validation rules; enforced by CHECK constraints"],
    ["Fixes logged", { t: "18,575", align: "right" }, "Every standardisation, recovery or repair, one row each in dq_log"],
  ], [2000, 1200, 6324], { boldFirst: true }));
  add(note("Source: sql/results/m01_pipeline_funnel.csv and the dq_log table."));
  add(figure("01_pipeline_funnel.png", "Row counts at each stage of the cleaning pipeline"));

  add(H2("1.2 Dataset and files"));
  add(body("The dataset describes one year (2025) of orders from a fictional online shop selling phones and accessories, computing products, home and kitchen items and office supplies in ten Mozambican cities. The generator first creates the true table of 5,000 orders, then applies defects field by field with a fixed random seed, adds 210 duplicate rows, shuffles the file, and writes an injection log that records every defect. The injection log and the true table form the answer key and are used only for evaluation."));
  add(caption("table", "Files and tables in the study"));
  add(table(["File or table", "Rows", "Role"], [
    ["data/raw/orders_raw.csv", { t: "5,210", align: "right" }, "The messy export (all columns text)"],
    ["data/reference/product_catalogue.csv", { t: "20", align: "right" }, "Official product, category and unit price (MZN); source of truth for price and category"],
    ["data/reference/map_*.csv (4 files)", { t: "91", align: "right" }, "Lookup tables that map every spelling variant of city, product, payment method and status to one standard value"],
    ["data/answer_key/truth_orders.csv", { t: "5,000", align: "right" }, "The correct values, used only to measure accuracy"],
    ["data/answer_key/injection_log.csv", { t: "19,461", align: "right" }, "One row per injected defect (order, field, type)"],
    ["data/orders.db", { t: "n/a", align: "right" }, "SQLite database holding every pipeline table (s0 to s4, dim_customer, orders_clean, orders_quarantine, dq_log)"],
  ], [3300, 900, 5324], { boldFirst: true }));
  add(note("The four mapping files hold 27 (city), 39 (product), 14 (payment method) and 11 (status) entries."));
  add(body("The 16 columns are order_id, order_date, customer_id, customer_name, phone, email, city, product, category, quantity, unit_price, discount, total, payment_method, status and delivery_date. customer_id is never damaged, which allows customer attributes to be recovered from other orders of the same customer."));

  add(H2("1.3 Tools and method"));
  add(bullet("**SQLite (3.35 or newer)** for the whole pipeline: CTEs, window functions (ROW_NUMBER), GLOB pattern tests, date() round-trips, lookup joins and CHECK constraints. Python is used only to generate the data, load the CSVs and run the SQL files."));
  add(bullet("**Excel** for the review layer: a workbook with 10 sheets and about 10,000 formulas (COUNTIFS, SUMIFS, IF, ROUND) that re-checks the clean table, summarises before and after, and analyses the clean data. The Excel figures match the SQL results."));
  add(bullet("**matplotlib** for the charts, using one accent palette, thin marks and titles that state the finding."));
  add(bullet("**Evaluation** against the answer key: cell-by-cell accuracy per field, and a comparison of logged issues with injected defects (error detection)."));
  add(caption("table", "Injected defect types and their volume"));
  const inj = [["Inconsistent text format (case, spacing)", 6076], ["Inconsistent date format", 4363], ["Inconsistent number format", 4195], ["Inconsistent phone format", 3099], ["Missing value (empty or placeholder)", 487], ["Typo (city, product)", 380], ["Invalid value (phone, e-mail)", 159], ["Duplicate row, exact", 150], ["Total does not match its components", 101], ["Placeholder for a delivery date not yet set", 95], ["Duplicate row, near (formatting differs)", 60], ["Price zero or negative", 44], ["Category contradicts product", 35], ["Impossible date (31/02, month 13)", 34], ["Delivery before order", 33], ["Quantity outlier (50 to 9,999)", 31], ["Quantity written as text", 29], ["Quantity zero or negative", 28], ["Price decimal slip (x10)", 28], ["Date outside 2025", 18], ["Discount out of range", 16]];
  add(table(["Defect type", "Injected cases"], inj.map(([a, b]) => [a, { t: n0(b), align: "right" }]), [7000, 2524], { band: true, numCols: [1] }));
  add(note("Source: data/answer_key/injection_log.csv. Total 19,461 entries."));

  add(H2("1.4 How strong is the evidence for each cleaning area?"));
  add(body("Strength depends on three things: whether the rule detects the problem unambiguously, whether a safe repair exists, and whether the result can be checked against the answer key. In the table below, green means strong, amber partial and orange limited or none."));
  const G = (t) => ({ t, fill: FILL.green }), A = (t) => ({ t, fill: FILL.amber }), O = (t) => ({ t, fill: FILL.orange });
  add(caption("table", "Evidence by cleaning area"));
  add(table(["Cleaning area", "Detection", "Repair", "Checked against answer key", "Main limit"], [
    [{ t: "(a) Duplicates", bold: true }, G("Strong (order_id key)"), G("Strong (keep first)"), G("All 210 removed; 0 left"), "Assumes order_id is reliable"],
    [{ t: "(b) Missing values", bold: true }, G("Strong (tokens listed)"), A("Partial (some unrecoverable)"), A("76 Unknown, 48 gaps"), "No other field to recover from"],
    [{ t: "(c) Dates", bold: true }, G("Strong (round-trip test)"), A("Format fixed; 63 quarantined"), G("100% of order dates"), "A bad date cannot be guessed"],
    [{ t: "(d) Numbers, currency", bold: true }, G("Strong"), G("Strong"), G("100% of price, discount, total"), "Separator rule assumes 2 decimals"],
    [{ t: "(e) Text, categories", bold: true }, G("Strong"), G("Strong (lookup tables)"), A("98.8% to 99.65% where missing"), "Lookup built from profiling; new variants need a new row"],
    [{ t: "(f) Phone and e-mail", bold: true }, G("Strong (pattern)"), A("Partial (customer master)"), G("100% of phone and e-mail"), "Needs another valid order of the customer"],
    [{ t: "(g) Business rules", bold: true }, G("Strong"), G("Strong"), G("100% of quantity, price, total"), "Catalogue and components are trusted"],
    [{ t: "(h) Recovery", bold: true }, G("Strong"), A("Partial (arithmetic)"), G("100% of recovered values"), "Fails if two linked fields are both damaged"],
    [{ t: "(i) Quarantine", bold: true }, G("Strong"), O("None by design"), G("None of the 96 reaches the clean table"), "Excluded revenue (about 2%)"],
    [{ t: "(j) Log and validation", bold: true }, G("Strong"), G("Strong"), A("Most defect types logged 100%"), "Some formats indistinguishable from valid"],
  ], [1700, 1500, 1700, 1900, 2724]));
  add(note("Green: strong. Amber: partial. Orange: limited or none. Evidence on repair is judged against the answer key."));

  add(H2("1.5 Reading guide"));
  add(body("Section 2 summarises the dataset, Section 3 presents each cleaning area, Section 4 triangulates the pipeline log with the answer key, Section 5 shows the business impact, Section 6 assesses each field, Section 7 gives recommendations and Section 8 the limitations. The annexes hold the baseline profile, technical notes, pipeline steps, workbook map and reconciliation. Profiling tables use the 5,210 raw rows; before-and-after tables use 5,000 unique orders and 4,904 clean orders."));

  // ===================== 2. DATASET AT A GLANCE =====================
  add(H1p("2. The dataset at a glance"));
  add(body("The raw export looks ordinary at first sight: 5,210 rows, 16 columns, no obvious corruption. Problems appear only when the values are counted. The table below lists the main indicators of the raw file before cleaning and of the clean table after cleaning."));
  add(caption("table", "Key indicators, raw export and clean table"));
  const cc = (a, b, c) => [a, { t: b, align: "right" }, { t: c, align: "right" }];
  add(table(["Indicator", "Raw export", "Clean table"], [
    cc("Rows", "5,210", "4,904"),
    cc("Duplicate order_ids", "210", "0"),
    cc("Order date formats", "3 (+ 11 missing)", "1 (ISO)"),
    cc("Unit price formats", "7", "1 (number)"),
    cc("Distinct spellings of the 10 cities", "77", "10"),
    cc("Distinct spellings of the 20 products", "124", "20"),
    cc("Distinct payment method values", "29", "5 (incl. Unknown)"),
    cc("Distinct status values", "22", "6 (incl. Unknown)"),
    cc("Phones in the standard +258 format", "1,791 of 5,000", "4,904 of 4,904"),
    cc("Validation rules passed", "0 of 14", "14 of 14"),
    cc("Cells equal to the answer key", "38 fully correct rows of 5,000", "4,781 fully correct rows of 4,904"),
  ], [4300, 2700, 2524], { band: true, numCols: [1, 2] }));
  add(note("Raw counts are for the 5,210 rows unless stated. 'Fully correct' means all 14 compared fields equal the truth."));
  add(body("Only 38 of the 5,000 unique raw orders are already identical to the truth in every field. Even before looking at business rules, almost every row needs at least one format fix."));
  add(figure("03_distinct_spellings.png", "Distinct spellings per column before and after standardisation"));
  add(figure("08_raw_formats.png", "Date and price formats found in the raw export", "Source: sql/results/profile/p03 and p04 (5,210 rows)."));

  // ===================== 3. FINDINGS BY CLEANING AREA =====================
  add(H1p("3. Findings by cleaning area"));
  // (a)
  add(H2("(a) Duplicate records"));
  add(keyBox("Key findings", [
    "210 of 5,210 rows (4.0%) are surplus copies of an order that already appears in the file.",
    "150 are exact copies; 60 are near copies where the same order is written with different letter case or date format, so a plain DISTINCT would have missed them.",
    "All 210 are removed by keeping the first row per order_id; every removal is logged with its type."]));
  add(spacer(80));
  add(body("The risk of duplicates is double counting: 210 extra orders would inflate revenue by about 4%. Exact duplicates are found with GROUP BY on all columns (profile query p10). Near duplicates need the key: the same order_id with at least one different text value (p11). Because order_id is the primary key of the business, the pipeline deduplicates on it and records whether the removed row was identical to the kept row."));
  add(caption("table", "Duplicates found and removed"));
  add(table(["Type", "Rows removed", "How detected"], [
    ["Exact copy", { t: "150", align: "right" }, "All columns identical (GROUP BY ... HAVING COUNT(*) > 1)"],
    ["Near copy", { t: "60", align: "right" }, "Same order_id, text differs in case or date format"],
    [{ t: "Total", bold: true }, { t: "210", align: "right", bold: true }, "5,210 raw rows become 5,000 unique orders"],
  ], [2200, 1800, 5524]));
  add(note("Source: dup_log table, sql/results/m02_duplicates_by_type.csv."));
  add(...code(["CREATE TABLE s0_dedup AS", "SELECT * FROM stg_orders_raw", "WHERE row_id IN (SELECT MIN(row_id) FROM stg_orders_raw GROUP BY TRIM(order_id));"]));

  // (b)
  add(H2("(b) Missing values and placeholders"));
  add(keyBox("Key findings", [
    "487 cells are missing in the raw export, and they hide behind six different spellings: an empty cell, N/A, n/a, null, - and unknown.",
    "E-mail (116), city (69) and payment method (61) have the most gaps among the unique orders.",
    "After cleaning, only payment method (59) and status (17) still contain gaps, shown as Unknown, because no other field can restore them."]));
  add(spacer(80));
  add(body("A column that looks complete to COUNT(*) can still be full of gaps: 'N/A' and 'unknown' are strings, not NULLs. The first pipeline step turns every placeholder into a real NULL so that the later rules can treat missing values consistently. The treatment then depends on the field: recover it from related fields, fill it from the customer master, or label it Unknown."));
  add(caption("table", "Missing values per column, unique orders before and after cleaning"));
  add(table(["Column", "Missing before", "Missing after", "How the gap was handled"], m05.map(r => {
    const how = { order_date: "Quarantine if no valid date", customer_name: "Customer master", phone: "Customer master", email: "Customer master", city: "Customer master", product: "Quarantine", quantity: "Recovered from total", unit_price: "Catalogue price", discount: "Recovered from total", total: "Recomputed", payment_method: "Set to Unknown", status: "Set to Unknown" }[r.column_name];
    return [{ t: r.column_name, bold: true }, { t: r.missing_before, align: "right" }, { t: r.missing_after, align: "right" }, how];
  }), [2300, 1500, 1500, 4224], { band: true }));
  add(note("Base: 5,000 unique orders before; 4,904 clean orders after. 'After' counts NULL or Unknown. Source: m05_completeness_before_after.csv."));
  add(figure("02_missing_values_before_after.png", "Missing values per column, before and after"));

  // (c)
  add(H2("(c) Dates"));
  add(keyBox("Key findings", [
    "The order date is stored in three formats: YYYY-MM-DD (2,555 rows), DD/MM/YYYY (1,872) and DD-Mon-YYYY (772). Only the first sorts correctly as text.",
    "63 order dates cannot be used: 11 are missing, 34 are impossible (31/02, month 13, 31 April) and 18 fall outside 2025.",
    "SQLite silently accepts impossible dates: date('2025-02-31') returns 2025-03-03. The pipeline therefore accepts a date only if date(x) = x.",
    "48 delivery dates are set before the order date or more than 30 days after it and are removed."]));
  add(spacer(80));
  add(body("Dates are converted in two steps: a GLOB test recognises the format and rebuilds an ISO string, and a round-trip through date() rejects anything that is not a real calendar date. A date that cannot be repaired is not guessed. The order goes to quarantine, because an order without a date cannot be placed in any month."));
  add(caption("table", "Date formats and defects"));
  add(table(["Finding", "Rows", "Treatment"], [
    ...p03.map(r => [`Order date, format ${r.date_format}`, { t: n0(r.rows_n), align: "right" }, r.date_format === "YYYY-MM-DD" ? "Kept" : r.date_format === "missing" ? "Quarantine" : "Converted to ISO"]),
    ["Order date impossible (31/02, month 13, 31 April)", { t: "34", align: "right" }, "Quarantine"],
    ["Order date outside 2025", { t: "18", align: "right" }, "Quarantine"],
    ["Delivery date before order, or more than 30 days after", { t: "48", align: "right" }, "Set to NULL and logged"],
    ["Delivery date placeholder (N/A, -, null) on an undelivered order", { t: "99", align: "right" }, "Set to NULL"],
  ], [5400, 1100, 3024], { band: true, numCols: [1] }));
  add(note("Profiling base: 5,210 rows. Some impossible dates are written in the DD/MM/YYYY or DD-Mon-YYYY format, so the format counts above include them. Source: p03_order_date_formats.csv and dq_log."));
  add(...code(["CASE WHEN od_c IS NOT NULL AND date(od_c) = od_c THEN od_c END AS order_date", "-- od_c: candidate ISO string built from whichever of the 3 formats matched"]));

  // (d)
  add(H2("(d) Numbers and currency"));
  add(keyBox("Key findings", [
    "Unit price appears in seven formats: plain integer (3,401), decimal comma 1500,00 (534), plain with decimals (493), MT prefix (305), MZN suffix (295), European 1.500,00 (74) and thousands comma 1,500.00 (71).",
    "A numeric cast on such text silently fails: CAST('MT 1,500.00' AS REAL) returns 0 and CAST('1,500.00' AS REAL) returns 1, so revenue is understated.",
    "1,487 discounts are written as 10%, 0.10 or 10.0 and are converted to a whole percentage."]));
  add(spacer(80));
  add(body("The cleaning rule removes currency words (MT, MZN), spaces and the percent sign, then decides which of the comma and the dot is the decimal mark: if both appear, the one that comes last is the decimal mark; if only a comma appears, it is the decimal mark. The result must contain only digits, a dot and a minus sign, otherwise it is treated as invalid and set to NULL."));
  add(caption("table", "Unit price formats in the raw export"));
  add(table(["Format", "Example", "Rows"], p04.map(r => { const ex = { "Plain integer": "1500", "Decimal comma 1500,00": "1500,00", "Plain with decimals": "1500.00", "MT prefix": "MT 1,500.00", "MZN suffix": "1500.00 MZN", "European 1.500,00": "1.500,00", "Thousands comma 1,500.00": "1,500.00", missing: "(empty, N/A)", other: "other (negative, zero)" }[r.number_format]; return [r.number_format, ex, { t: n0(r.rows_n), align: "right" }]; }), [3600, 3600, 2324], { band: true, numCols: [2] }));
  add(note("Profiling base: 5,210 rows. Source: p04_numeric_formats_unit_price.csv."));

  // (e)
  add(H2("(e) Text and categorical standardisation"));
  add(keyBox("Key findings", [
    "Ten cities appear under 77 different spellings, 20 products under 124, four payment methods under 29 and five statuses under 22.",
    "Variants include case (MAPUTO), stray spaces, typos (Mapto, Powerbank), abbreviations (COD, mpesa, emola) and Portuguese (Entregue, Devolvido).",
    "Grouping the raw data by city gives 77 groups and splits each city's revenue across them; after mapping, there are exactly 10."]));
  add(spacer(80));
  add(body("Standardisation uses lookup tables built from profiling: every distinct value is lower-cased and trimmed, then joined to a map that holds the standard value. This is auditable (the map is a CSV that a business user can read) and it fails safely: an unseen variant maps to NULL and is flagged rather than guessed. Customer names are converted to Title Case, and e-mails to lower case."));
  add(caption("table", "Distinct spellings before and after standardisation"));
  add(table(["Column", "Expected values", "Raw spellings", "After cleaning"], p05.map(r => { const a = m06.find(x => x.column_name === r.column_name); return [{ t: r.column_name, bold: true }, { t: r.expected_values, align: "right" }, { t: r.distinct_raw_values, align: "right" }, { t: a ? a.distinct_after : "", align: "right" }]; }), [2800, 2200, 2200, 2324], { band: true }));
  add(note("Profiling base: 5,210 rows for the raw column; category shows 8 raw values against 3 expected because of case variants; after cleaning, payment method has 5 and status 6 because Unknown is an added label. Source: p05_distinct_spellings.csv, m06."));
  add(figure("04_issues_by_type.png", "The 14 most frequent issue types logged in dq_log", "Source: dq_log, sql/results/m04_issues_by_type.csv."));

  // (f)
  add(H2("(f) Contact data: phone and e-mail"));
  add(keyBox("Key findings", [
    "Phone numbers come in six layouts (with and without +258, spaces, dashes, brackets, or a leading 0). 3,099 rows are rewritten to one standard, +258 8[2-7]xxxxxxx.",
    "65 phone numbers are invalid (wrong length, letters, repeated zeros) and 45 are missing; 94 e-mails are malformed and 116 missing.",
    "408 contact values are filled from the same customer's other orders."]));
  add(spacer(80));
  add(body("A phone number is valid in this project if, after removing spaces, dashes, brackets and the plus sign, it has 9 digits starting with 8[2-7], or 10 digits with a leading 0, or 12 digits starting with 258. Anything else is set to NULL. An e-mail is valid if it has exactly one @, no spaces, a dot after the @, no trailing dot and ends with .com. Because customer_id is never damaged, the pipeline builds a customer master with the most frequent valid value per customer and uses it to fill NULLs."));
  add(caption("table", "Digits left in the phone column after stripping symbols (raw, 5,210 rows)"));
  add(table(["Digits", "Rows", "Reading"], p09.map(r => [r.digits_count, { t: n0(r.rows_n), align: "right" }, { 12: "Valid if it starts with 258", 10: "Valid if it starts with 0", 9: "Valid if it starts with 8[2-7]", 0: "Missing" }[r.digits_count] || "Invalid"]), [1800, 1800, 5924], { band: true, numCols: [1] }));
  add(note("Source: p09_phone_length_profile.csv. Rows with valid length can still fail the 8[2-7] test."));

  // (g)
  add(H2("(g) Business-rule violations"));
  add(keyBox("Key findings", [
    "Quantity is zero or negative in 32 rows, an outlier (50 to 9,999) in 32, text such as 'two' or '3 units' in 30, and missing in 18.",
    "Unit price is zero or negative in 44 rows and ten times too high in 28; 35 categories contradict the catalogue.",
    "101 totals do not equal quantity x price x (1 - discount). A first screen of the 2,010 plain-format rows already finds 111 mismatches."]));
  add(spacer(80));
  add(body("Business rules compare a field with something outside it: the catalogue, a plausible range or another field. The catalogue is the source of truth for price and category. Quantity must be an integer from 1 to 20. Discount must be between 0 and 50 and a multiple of 5. Total must equal quantity x unit price x (1 - discount). Components are trusted over the stated total, because a total is derived from them."));
  add(caption("table", "Quantity profile in the raw export"));
  add(table(["Class", "Rows"], p07.map(r => [r.quantity_class, { t: n0(r.rows_n), align: "right" }]), [7000, 2524], { band: true, numCols: [1] }));
  add(note("Profiling base: 5,210 rows. Source: p07_quantity_profile.csv."));
  add(caption("table", "Validation rules and violations before and after cleaning"));
  add(table(["Rule", "Before", "After", "Status"], m07.map(r => [r.rule, { t: n0(r.violations_before), align: "right" }, { t: n0(r.violations_after), align: "right" }, { t: Number(r.violations_after) === 0 ? "PASS" : "FAIL", fill: Number(r.violations_after) === 0 ? FILL.green : FILL.red, align: "center" }]), [5600, 1200, 1200, 1524], { band: true }));
  add(note("Text rules run on the unique raw orders; typed rules on orders_clean. Source: m07_validation_rules.csv."));
  add(figure("05_validation_rules.png", "Violations of the 14 validation rules before cleaning (all end at zero)"));

  // (h)
  add(H2("(h) Recovery from related fields"));
  add(keyBox("Key findings", [
    "75 quantities and 66 discounts are recovered from the stated total, the catalogue price and the other quantity or discount.",
    "88 unit prices and 35 categories are taken from the catalogue; 117 totals are recomputed.",
    "Recovery is accepted only if the result is a plausible integer (for example quantity 3, not 2.7) and the other linked field is valid."]));
  add(spacer(80));
  add(body("Recovery uses the arithmetic link between four fields. If quantity is damaged but the discount is valid, quantity = total / (price x (1 - discount)). If the discount is damaged but the quantity is valid, discount = 1 - total / (quantity x price), rounded to a multiple of 5. If both are damaged, the row goes to quarantine. A recovered value that is not an integer within range is rejected."));
  add(caption("table", "Values recovered or replaced from related fields"));
  add(table(["Field", "Problem", "Treatment", "Cases"], [
    ["quantity", "missing, zero or negative, outlier", "Recovered from total, discount and price", { t: "75", align: "right" }],
    ["discount", "missing or out of range", "Recovered from total, quantity and price", { t: "66", align: "right" }],
    ["unit_price", "missing, zero or negative, x10 slip", "Taken from catalogue", { t: "88", align: "right" }],
    ["category", "contradicts the product", "Taken from catalogue", { t: "35", align: "right" }],
    ["total", "missing or arithmetic wrong", "Recomputed", { t: "117", align: "right" }],
], [1700, 3300, 3324, 1200], { band: true, numCols: [3] }));
  add(note("Source: dq_log, filtered on the actions recovered, taken from catalogue and recomputed. Unit price: 44 (zero or negative) + 28 (x10 slip) + 16 (missing) = 88 cases."));

  // (i)
  add(H2("(i) Quarantine"));
  add(keyBox("Key findings", [
    "96 orders (1.9%) cannot be repaired safely and are kept in orders_quarantine with a reason; none are deleted silently.",
    "63 have no valid order date, 19 have no recognisable product, 8 have a customer attribute that no other order can supply, and 6 have a quantity that cannot be recovered.",
    "None of the 96 appears in the clean table, so no unrepaired value can reach the analysis."]));
  add(spacer(80));
  add(body("A rejected row is information. Keeping it with a reason lets the business ask the source system for the correct value, and lets the analyst report how much was excluded. Revenue in the clean table is about 2% below the truth because these orders are not counted. The Quarantine sheet of the Excel workbook lists every row."));
  add(caption("table", "Quarantine reasons"));
  add(table(["Reason", "Orders"], [["Order date missing, impossible or outside 2025", { t: "63", align: "right" }], ["Product missing or unrecognised", { t: "19", align: "right" }], ["Customer attribute missing and the customer has no valid value elsewhere", { t: "8", align: "right" }], ["Quantity invalid and cannot be recovered from the total", { t: "6", align: "right" }], [{ t: "Total", bold: true }, { t: "96", align: "right", bold: true }]], [7600, 1924], { numCols: [1] }));
  add(note("Source: orders_quarantine table."));

  // (j)
  add(H2("(j) Data-quality log and validation"));
  add(keyBox("Key findings", [
    "Every fix is written to dq_log (order, field, issue, action): 18,575 entries touching 4,958 orders.",
    "The final table cannot accept bad data: CHECK constraints enforce the date range, the phone and e-mail patterns, quantity, discount and the total formula, and a foreign key links product to the catalogue.",
    "Phone (3,209), order date (2,555), delivery date (2,046) and customer name (1,724) account for the most logged fixes."]));
  add(spacer(80));
  add(caption("table", "Logged fixes by field"));
  add(table(["Field", "Fixes logged", "Orders affected"], m03.map(r => [{ t: r.field, bold: true }, { t: n0(r.issues_fixed), align: "right" }, { t: n0(r.orders_affected), align: "right" }]), [4000, 2762, 2762], { band: true, numCols: [1, 2] }));
  add(note("Source: sql/results/m03_issues_by_field.csv."));
  add(...code(["CREATE TABLE orders_clean (", "  order_id TEXT PRIMARY KEY CHECK (order_id GLOB 'ORD-[0-9][0-9][0-9][0-9][0-9]'),", "  phone    TEXT NOT NULL CHECK (phone GLOB '+2588[2-7][0-9][0-9][0-9][0-9][0-9][0-9][0-9]'),", "  quantity INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 20),", "  total    REAL NOT NULL CHECK (ABS(total - ROUND(quantity*unit_price*(1-discount/100.0),2)) < 0.005),", "  ...", ");"]));

  // ===================== 4. TRIANGULATION =====================
  add(H1p("4. Triangulation: pipeline log, injection log and answer key"));
  add(body("The cleaning is checked in two independent ways. First, error detection: for each injected defect type, did the pipeline log an issue for the same order and field? Second, accuracy: does each cell of the clean table equal the true value?"));
  add(caption("table", "Error detection: injected defects against logged issues"));
  const det = m13.filter(r => Number(r.injected_orders) > 0).map(r => { const i = Number(r.injected_orders), l = Number(r.orders_with_logged_issue); const pct = Math.round(100 * l / i); return [r.field, r.error_type.replace(/_/g, " "), { t: n0(i), align: "right" }, { t: n0(l), align: "right" }, { t: pct + "%", align: "right", fill: pct === 100 ? FILL.green : pct >= 90 ? FILL.amber : FILL.orange }]; });
  add(table(["Field", "Injected defect", "Injected", "Logged", "Detected"], det, [1800, 3300, 1300, 1300, 1824], { band: true, numCols: [2, 3, 4] }));
  add(note("Base: unique orders. Source: m13_detection_vs_injection_log.csv. Orders that appear in the injection log but whose issue was resolved silently, such as a price shown as 150.00 instead of 150, are not logged because the value is valid."));
  add(body("Most injected defects are detected for 100% of the affected orders. The exceptions are explained: some number 'formats' such as 150.00 are indistinguishable from a valid number and are harmless; a few totals were damaged in the same row as the quantity, and recomputing from the recovered quantity corrected them without a separate log entry."));
  add(caption("table", "Accuracy of the clean table against the answer key"));
  add(table(["Field", "Rows compared", "Correct", "Accuracy"], acc.map(r => { const v = Number(r.accuracy_pct); return [{ t: r.field, bold: true }, { t: n0(r.rows_compared), align: "right" }, { t: n0(r.correct), align: "right" }, { t: v.toFixed(2) + "%", align: "right", fill: v === 100 ? FILL.green : FILL.amber }]; }), [3200, 2100, 2100, 2124], { numCols: [1, 2, 3] }));
  add(note("Source: sql/results/accuracy_by_field.csv. Overall: 68,532 of 68,656 compared cells are correct (99.82%); the Accuracy sheet of the workbook computes the same total with formulas."));
  add(figure("07_accuracy_vs_truth.png", "Accuracy of the clean table against the answer key (axis starts at 95%)"));
  add(body("The three imperfect fields have the same cause. When the raw value is missing and no other field carries the information, the pipeline cannot know it. Payment method is Unknown in 59 orders, status is Unknown in 17, and 48 delivered or returned orders have no delivery date. These are the honest limits of the data, not errors of the method."));

  // ===================== 5. IMPACT =====================
  add(H1p("5. Impact on business numbers"));
  add(body("The reason to clean data is to change the answers. The table below shows what a careless analyst would report from the raw file, what the clean table reports, and the truth."));
  add(caption("table", "Business numbers: raw file (naive query), clean table and truth"));
  add(table(["Metric", "Raw file", "Clean table", "Truth"], m08.map(r => [r.metric, { t: n0(r.raw_naive), align: "right" }, { t: n0(r.clean_table), align: "right" }, { t: n0(r.ground_truth), align: "right" }]), [4300, 1700, 1750, 1774], { band: true, numCols: [1, 2, 3] }));
  add(note("Naive = SUM, COUNT or GROUP BY on the raw text columns. Revenue is in MZN. Source: m08_impact_on_business_numbers.csv."));
  add(figure("06_impact_on_business_numbers.png", "Business numbers as a percentage of the truth"));
  add(body("The naive query overstates orders by 4% (duplicates) and understates revenue by 8%, because text prices such as 'MT 1,500.00' cast to zero. It reports 74% of the Mobile Money orders and 51% of the March orders, because payment spellings and date formats split the groups. After cleaning, all five metrics are within 3% of the truth, and the remaining gap is the quarantined orders."));
  add(body("Once the data are clean, ordinary analysis becomes possible. Maputo and Matola generate more than half of the revenue (4.09 million of 7.94 million MZN), and Phones and Accessories is the largest category (3.80 million MZN). Revenue peaks in July, September and November."));
  add(caption("table", "Revenue by city and category, clean table"));
  add(table(["City", "Orders", "Revenue (MZN)"], city.map(r => [r.city, { t: n0(r.orders), align: "right" }, { t: n0(r.revenue_mzn), align: "right" }]), [4300, 2300, 2924], { band: true, numCols: [1, 2] }));
  add(spacer(60));
  add(table(["Category", "Orders", "Revenue (MZN)"], cat.map(r => [r.category, { t: n0(r.orders), align: "right" }, { t: n0(r.revenue_mzn), align: "right" }]), [4300, 2300, 2924], { band: true, numCols: [1, 2] }));
  add(note("Source: m10 and m11. The same figures are computed with SUMIFS and COUNTIFS in the Analysis sheet of the Excel workbook."));
  add(figure("09_revenue_by_city.png", "Revenue by city, clean table"));
  add(figure("10_monthly_revenue.png", "Revenue by month, clean table"));

  // ===================== 6. INTEGRATED ASSESSMENT =====================
  add(H1p("6. Integrated assessment by field"));
  add(body("The table below combines the problems, the treatment and the final accuracy of each of the 14 compared fields."));
  const accOf = (f) => { const r = acc.find(x => x.field === f); return Number(r.accuracy_pct).toFixed(2) + "%"; };
  const fieldRows = [
    ["order_date", "Three formats, impossible, out of range, missing", "Convert to ISO; reject by round-trip; quarantine", "None"],
    ["customer_name", "Case, spaces, missing", "Title Case; customer master", "None"],
    ["phone", "Six layouts, invalid, missing", "Normalise to +258; customer master", "None"],
    ["email", "Upper case, malformed, missing", "Lower case; pattern test; customer master", "None"],
    ["city", "Case, typos, missing", "Lookup map; customer master", "None"],
    ["product", "Case, typos, missing", "Lookup map; quarantine if unknown", "None"],
    ["category", "Case, contradicts product", "Taken from catalogue", "None"],
    ["quantity", "Text, zero, negative, outlier, missing", "Parse; recover from total", "None"],
    ["unit_price", "Seven formats, zero, x10 slip, missing", "Parse; catalogue price", "None"],
    ["discount", "Percent formats, out of range, missing", "Parse; recover from total", "None"],
    ["total", "Seven formats, wrong, missing", "Recompute from components", "None"],
    ["payment_method", "29 spellings, missing", "Lookup map; Unknown", "59 Unknown"],
    ["status", "22 spellings, Portuguese, missing", "Lookup map; Unknown", "17 Unknown"],
    ["delivery_date", "Formats, before order, placeholder", "Convert; NULL when invalid", "48 gaps on delivered orders"],
  ].map(r => { const a = accOf(r[0]); return [{ t: r[0], bold: true }, r[1], r[2], { t: a, align: "right", fill: a === "100.00%" ? FILL.green : FILL.amber }, r[3]]; });
  add(caption("table", "Integrated assessment by field"));
  add(table(["Field", "Problems found", "Treatment", "Accuracy", "Residual"], fieldRows, [1500, 2800, 2800, 1000, 1424]));
  add(note("Accuracy from accuracy_by_field.csv. Residual values are the gaps that no other field can recover."));
  add(body("Overall, 4,781 of the 4,904 clean orders (97.5%) are correct in every field, and 99.8% of all compared cells are correct. The errors that remain are concentrated in three fields and have a single cause: information that was never in the file."));

  // ===================== 7. RECOMMENDATIONS =====================
  add(H1p("7. Recommendations and implications"));
  add(body("The recommendations below apply to the fictional shop, but they follow from patterns that appear in most order exports."));
  add(bullet("**Prevent, then correct.** Most defects are format inconsistencies: restricting inputs to date pickers, drop-downs for city, product, payment method and status, and numeric fields without currency symbols would remove about 90% of the volume at source."));
  add(bullet("**Keep the raw layer untouched.** Load the export as text, never overwrite it, and build every correction as a step that can be re-run. The raw table makes every fix auditable."));
  add(bullet("**Make rules explicit and testable.** The 14 validation rules should run on every new export and fail loudly. The CHECK constraints on the clean table are the minimum."));
  add(bullet("**Publish quality alongside the KPIs.** Report orders quarantined, values recovered and Unknown counts together with revenue and order counts so that decision makers see how much of each number was repaired."));
  add(bullet("**Treat the catalogue and the customer master as shared assets.** Price, category and customer details were recovered from them; they should be maintained as official reference tables."));
  add(bullet("**Review quarantine regularly.** Send the quarantined rows back to the source system. Each correction improves both the table and the future prevention rules."));
  add(bullet("**Extend the lookup tables with fuzzy matching.** A new spelling is mapped to NULL today. An edit-distance step would suggest the nearest standard value for human approval."));

  // ===================== 8. LIMITATIONS =====================
  add(H1p("8. Limitations, data reconciliation and next steps"));
  add(bullet("**Synthetic data.** The errors follow patterns that I defined, so the pipeline can be tuned to them. Real files hold messier and less predictable defects. The method transfers; the accuracy figure does not."));
  add(bullet("**The mapping tables were built from the variants found in profiling.** This is how an analyst works on a real file, but it means the lookup is complete for this file by construction. A variant never seen before would be flagged, not mapped."));
  add(bullet("**Explicit assumptions.** The catalogue is the source of truth for price and category; components are trusted over the stated total; a customer's name, phone, e-mail and city are stable across orders. A different business rule would give different fixes."));
  add(bullet("**Recovery has preconditions.** Quantity or discount can be recovered only when the other linked field is valid. If two linked fields are damaged in the same row, the row is quarantined."));
  add(bullet("**Quarantined orders are excluded.** The 96 orders (1.9%) are missing from the clean revenue. They are a documented gap, not an estimate."));
  add(bullet("**Detection counts are conservative.** Some injected formats (for example 150.00) are valid values and are not logged."));
  add(body("Next steps", { bold: true, color: NAVY, before: 120, keepNext: true, after: 60 }));
  add(bullet("Apply the same process to a real public dataset and compare the accuracy that can be demonstrated."));
  add(bullet("Add fuzzy matching (edit distance) for unseen spellings."));
  add(bullet("Build a recurring data-quality dashboard that tracks rule violations per load."));
  add(bullet("Publish the project (SQL, Excel, charts, report) in a GitHub repository."));

  // ===================== ANNEXES =====================
  add(H1p("Annex A: Baseline indicators (raw profile)"));
  add(body("Profile of the raw export before any cleaning (5,210 rows). Source: sql/01_profile.sql."));
  const p02 = csv("profile/p02_missing_by_column");
  add(caption("table", "Missing or placeholder cells per column, raw export"));
  add(table(["Column", "Missing rows", "% of rows"], p02.map(r => [{ t: r.column_name, bold: true }, { t: r.missing_rows, align: "right" }, { t: r.missing_pct + "%", align: "right" }]), [4000, 2762, 2762], { band: true, numCols: [1, 2] }));
  const p06 = csv("profile/p06_payment_spellings").slice(0, 16);
  add(caption("table", "Payment method spellings, raw export (16 most frequent of 29)"));
  add(table(["Raw value", "Rows"], p06.map(r => [r.raw_value === "" ? "(empty)" : "'" + r.raw_value + "'", { t: n0(r.rows_n), align: "right" }]), [7000, 2524], { band: true, numCols: [1] }));

  add(H1p("Annex B: Statistical and technical notes"));
  add(bullet("**Accuracy** is the share of cells of orders_clean that equal the truth. Numbers are compared with a tolerance of 0.005. Delivery date compares missing with missing."));
  add(bullet("**Detection rate** is the share of orders with an injected defect in a field for which dq_log has an entry for the same field."));
  add(bullet("**Phone rule**: after removing space, dash, brackets and plus, accept 12 digits starting 258, 10 digits starting 0 or 9 digits; the result must match +258 8[2-7] followed by seven digits."));
  add(bullet("**Decimal mark rule**: if both comma and dot appear, the last one is the decimal mark; if only a comma appears it is the decimal mark; a value with letters left after removing MT and MZN is invalid."));
  add(bullet("**Date rule**: build an ISO candidate from three formats and accept it only if date(candidate) = candidate; then require 2025-01-01 to 2025-12-31."));
  add(bullet("**Discount rule**: a fraction of 1 or less with a dot is multiplied by 100; the result must be a multiple of 5 from 0 to 50."));
  add(bullet("**Recovery tolerance**: a recovered quantity must be within 0.02 of an integer and between 1 and 20."));
  add(bullet("**SQLite needs version 3.35 or newer** for the math functions used in the validation queries."));

  add(H1p("Annex C: Pipeline steps"));
  add(caption("table", "Cleaning pipeline, step by step"));
  add(table(["Step", "Table", "What it does", "Main SQL techniques"], [
    ["Load", "stg_orders_raw", "Loads all 16 columns as text with the file row number", "Schema, lineage"],
    ["s0", "s0_dedup, dup_log", "One row per order_id; logs exact and near duplicates", "MIN(row_id), GROUP BY, IS"],
    ["s1", "s1", "Placeholders to NULL; trim; remove currency and percent symbols", "CASE, TRIM, REPLACE"],
    ["s2", "s2", "Types: ISO dates, numbers, phone pattern, e-mail rule, lookup maps", "GLOB, printf, date(), subquery joins"],
    ["s3", "s3", "Business rules; recovery of quantity and discount from the total", "CTEs, arithmetic, ROUND"],
    ["Master", "dim_customer", "Most frequent valid name, phone, e-mail, city per customer", "ROW_NUMBER() OVER (PARTITION BY ...)"],
    ["s4", "s4", "Combines repaired and filled values; recomputes total; flags bad dates", "COALESCE, LEFT JOIN"],
    ["Quarantine", "orders_quarantine", "Rows that cannot be repaired safely, with a reason", "CASE, anti-join"],
    ["Final", "orders_clean", "Typed table with CHECK constraints", "CHECK, PRIMARY KEY, REFERENCES"],
    ["Log", "dq_log", "One row per fix (order, field, issue, action)", "UNION ALL"],
  ], [1100, 2000, 4100, 2324], { band: true, boldFirst: true }));

  add(H1p("Annex D: Excel workbook map"));
  add(body("The workbook excel/data_cleaning_orders.xlsx has 10 sheets and about 10,000 formulas with zero errors. Inputs exported from SQL are blue; formulas are black."));
  add(caption("table", "Sheets of the Excel workbook"));
  add(table(["Sheet", "Content"], [
    ["Overview", "KPIs from live formulas: clean rows, fixes, rules passing, accuracy, revenue"],
    ["Raw_Sample", "First 300 raw rows exactly as exported"],
    ["Clean_Data", "4,904 clean orders plus two formula columns (total_check and rule_ok)"],
    ["Quarantine", "96 rejected rows and the reason"],
    ["Issue_Log", "Every fix by type, with the share of the total"],
    ["Before_After", "Missing values, spelling counts and 14 rules with PASS or FAIL formulas, with a chart"],
    ["Impact", "Raw, clean and true business numbers, plus a live check against Clean_Data"],
    ["Analysis", "SUMIFS and COUNTIFS analysis by city, category and month, with two charts"],
    ["Accuracy", "Clean table against the answer key per field"],
    ["Notes", "Method and limitations"],
  ], [2300, 7224], { band: true, boldFirst: true }));

  add(H1p("Annex E: Reconciliation and data-quality notes"));
  add(body("The counts used in this report reconcile as follows."));
  add(caption("table", "Reconciliation of row counts"));
  add(table(["Check", "Result"], [
    ["Raw rows 5,210 minus 210 duplicates", "5,000 unique orders (equals the truth table)"],
    ["Unique orders 5,000 minus 96 quarantined", "4,904 clean orders (all pass the CHECK constraints)"],
    ["Duplicates by type", "150 exact + 60 near = 210"],
    ["Quarantine by reason", "63 + 19 + 8 + 6 = 96"],
    ["Fixes in dq_log", "18,575 entries, of which 413 relate to quarantined orders"],
    ["Injection log", "19,461 entries (including 210 duplicate rows)"],
    ["Unknown after cleaning", "59 payment methods + 17 statuses"],
    ["Excel against SQL", "Orders 4,904, revenue 7,935,856 MZN and accuracy match"],
  ], [4300, 5224], { band: true, boldFirst: true }));
  add(note("Two small points are worth noting. First, the profiling tables use 5,210 rows and the before-and-after tables use 5,000 unique orders, so their counts differ by design. Second, the Impact table counts spelling groups in the full raw file (77 cities), while the Before_After sheet counts them in the unique orders (75)."));
  return out;
}

// ===================== FRONT MATTER =====================
function cover() {
  const f = path.join(ROOT, "charts/cover_before_after.png"); const [w, h] = L.D ? [1502, 920] : [0, 0];
  const c = [];
  c.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 200, after: 360 }, border: { bottom: { style: BorderStyle.SINGLE, size: 8, space: 8, color: NAVY } }, children: [new TextRun({ text: "DATA CLEANING CASE STUDY", bold: true, color: NAVY, size: 18, font: FONT, characterSpacing: 60 })] }));
  c.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 480, after: 80 }, children: [new TextRun({ text: "Data Cleaning Case Study:", bold: true, color: NAVY, size: 60, font: FONT })] }));
  c.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 240 }, children: [new TextRun({ text: "Online Orders in Mozambique", bold: true, color: NAVY, size: 60, font: FONT })] }));
  c.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 120 }, children: [new TextRun({ text: "From a messy export to a trusted table", color: "2E5C8A", size: 28, font: FONT })] }));
  c.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 360 }, children: [new TextRun({ text: "SQL  ·  Excel  ·  Validation rules  ·  Error detection", color: GREY, size: 20, font: FONT })] }));
  c.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 400 }, children: [new TextRun({ text: "Narrative report covering profiling, validation rules, a SQL cleaning pipeline and a before-and-after evaluation against a hidden answer key", size: 20, font: FONT })] }));
  c.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 200 }, children: [new ImageRun({ type: "png", data: fs.readFileSync(f), transformation: { width: 560, height: Math.round(560 * 920 / 1502) }, altText: { title: "Before and after", description: "Five raw order rows beside the same orders after cleaning", name: "cover" } })] }));
  c.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 200, after: 40 }, border: { top: { style: BorderStyle.SINGLE, size: 8, space: 10, color: NAVY } }, children: [new TextRun({ text: "Synthetic data  ·  Version 1  ·  Report date: 10 December 2026", color: "2E5C8A", size: 18, font: FONT })] }));
  c.push(new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: "Marc Gabriel Nizeyimana  ·  Maputo, Mozambique", color: GREY, size: 17, font: FONT })] }));
  return c;
}
function tocLine(e, kind) {
  const pg = (PAGES[e.key] ?? "").toString();
  const lvl = e.level;
  return new Paragraph({ tabStops: [{ type: TabStopType.RIGHT, position: W, leader: LeaderType.DOT }], spacing: { after: lvl === 1 ? 80 : 30, before: lvl === 1 ? 80 : 0, line: 240 }, indent: { left: lvl === 1 ? 0 : 280 },
    children: [new TextRun({ text: e.text, bold: lvl === 1, size: lvl === 1 ? 19 : 18, font: FONT }), new TextRun({ text: "\t" + pg, bold: lvl === 1, size: 18, font: FONT })] });
}
function listLine(label, title, pgKey) {
  const pg = (PAGES[pgKey] ?? "").toString();
  return new Paragraph({ tabStops: [{ type: TabStopType.LEFT, position: 1134 }, { type: TabStopType.RIGHT, position: W, leader: LeaderType.DOT }], indent: { left: 1134, right: 567, hanging: 1134 }, spacing: { after: 60, line: 240 },
    children: [new TextRun({ text: label, bold: true, color: NAVY, size: 19, font: FONT }), new TextRun({ text: "\t" + title, size: 19, font: FONT }), new TextRun({ text: "\t" + pg, size: 19, font: FONT })] });
}
function front(heads) {
  const out = [];
  out.push(frontTitle("Table of Contents", false));
  heads.forEach(h => out.push(tocLine({ ...h, key: "H:" + h.text })));
  out.push(frontTitle("List of Tables and Figures"));
  out.push(new Paragraph({ keepNext: true, spacing: { before: 200, after: 80 }, children: [new TextRun({ text: "Tables", bold: true, color: NAVY, size: 24, font: FONT })] }));
  REG.table.forEach(t => out.push(listLine(t.label, t.title, "T:" + t.n)));
  out.push(new Paragraph({ keepNext: true, spacing: { before: 280, after: 80 }, children: [new TextRun({ text: "Figures", bold: true, color: NAVY, size: 24, font: FONT })] }));
  REG.figure.forEach(t => out.push(listLine(t.label, t.title, "F:" + t.n)));
  out.push(frontTitle("Technical Sheet"));
  out.push(sheet([
    ["Report Title", "**Data Cleaning Case Study: Online Orders in Mozambique** – from a messy export to a trusted table"],
    ["Date of Issue", "10 December 2026"],
    ["Version", "Version 1"],
    ["Period / Date of Activity", "November to December 2026 (data generation, SQL pipeline, Excel review, evaluation)"],
    ["Location / Unit", "Maputo, Mozambique. The dataset describes a fictional online shop selling in ten Mozambican cities (Maputo, Matola, Beira, Nampula, Chimoio, Quelimane, Tete, Xai-Xai, Inhambane, Pemba)."],
    ["Entity / Organisation", "Independent portfolio project"],
    ["Client / Requesting Party", "Not applicable (portfolio study for Data Analyst applications)"],
    ["Author(s) / Technical Lead", "Marc Gabriel Nizeyimana – responsible for the report"],
    ["Review / Approval", "Self-reviewed: SQL results cross-checked against the Excel workbook and against the answer key"],
    ["Executive Summary", "A synthetic export of 5,210 order rows carrying about 19,500 injected defects is profiled, cleaned with a SQL pipeline and evaluated. The clean table of 4,904 orders passes 14 of 14 validation rules and matches the answer key in 99.8% of cells; 96 orders that cannot be repaired safely are quarantined. A naive query on the raw file reports 51% of the March orders; the clean table reports 98%."],
    ["Keywords", "data cleaning; data quality; SQL; SQLite; Excel; validation rules; deduplication; error detection; Mozambique"],
    ["Graphic Design and Layout", "Marc Gabriel Nizeyimana"],
    ["Image Credits", "All tables and charts were produced by the author from synthetic data; no photographs are used"],
  ]));
  out.push(new Paragraph({ keepNext: true, spacing: { before: 280, after: 80 }, children: [new TextRun({ text: "Acknowledgements", bold: true, color: NAVY, size: 22, font: FONT })] }));
  out.push(body("The study uses only open tools (SQLite, Python, matplotlib) and a synthetic dataset, so no organisation or person supplied data. The author thanks the open-source communities behind these tools."));
  out.push(frontTitle("List of Acronyms, Abbreviations and Symbols"));
  out.push(body("Acronyms and abbreviations used in the report, in alphabetical order.", { italics: true, color: GREY }));
  out.push(table(["Acronym", "Meaning"], [
    ["CHECK", "SQL constraint that rejects a row if a condition is false"], ["COD", "Cash on delivery"], ["CSV", "Comma-separated values (text file format)"], ["CTE", "Common table expression (SQL WITH clause)"],
    ["DQ", "Data quality"], ["dq_log", "Table that records every fix applied by the pipeline"], ["e-Mola", "Mobile money service used in Mozambique"], ["GLOB", "SQLite pattern-matching operator, case sensitive"],
    ["ISO", "ISO 8601 date format, YYYY-MM-DD"], ["KPI", "Key performance indicator"], ["M-Pesa", "Mobile money service used in Mozambique"], ["MT / MZN", "Mozambican metical (currency)"],
    ["NULL", "SQL marker for a missing value"], ["PK", "Primary key"], ["QA", "Quality assurance"], ["SQL", "Structured Query Language"], ["SQLite", "Embedded relational database used in this project"], ["Unknown", "Label given to a missing payment method or status that cannot be recovered"],
  ].map(r => [{ t: r[0], bold: true }, r[1]]), [2200, 7324], { band: true }));
  return out;
}

async function main() {
  const DUMMY = content(); // pass 1: collect headings, captions
  const heads = HEADS.slice(); const reg = JSON.parse(JSON.stringify(REG));
  const bodyContent = content(); // pass 2 (same headings)
  const frontContent = front(heads);
  fs.writeFileSync(path.join(__dirname, "index.json"), JSON.stringify({ heads: heads.map(h => h.text), tables: REG.table, figures: REG.figure }, null, 1));
  const page = { size: { width: 11906, height: 16838 }, margin: { top: 1191, right: 1191, bottom: 1134, left: 1191, header: 720, footer: 720 } };
  const doc = new Document({
    creator: "Marc Gabriel Nizeyimana", title: "Data Cleaning Case Study: Online Orders in Mozambique", description: "SQL and Excel data cleaning case study (synthetic data)",
    styles: { default: { document: { run: { font: FONT, size: 20 } } }, paragraphStyles: [
      { id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true, run: { font: FONT, size: 28, bold: true, color: NAVY }, paragraph: { spacing: { before: 360, after: 160 }, keepNext: true, keepLines: true, outlineLevel: 0, border: { bottom: { style: BorderStyle.SINGLE, size: 6, space: 4, color: "BFC8D6" } } } },
      { id: "Heading2", name: "Heading 2", basedOn: "Normal", next: "Normal", quickFormat: true, run: { font: FONT, size: 23, bold: true, color: "2E74B5" }, paragraph: { spacing: { before: 280, after: 100 }, keepNext: true, keepLines: true, outlineLevel: 1 } },
      { id: "Heading3", name: "Heading 3", basedOn: "Normal", next: "Normal", quickFormat: true, run: { font: FONT, size: 21, bold: true, color: "2E74B5" }, paragraph: { spacing: { before: 200, after: 80 }, keepNext: true, outlineLevel: 2 } },
    ] },
    numbering: { config: [{ reference: "bul", levels: [{ level: 0, format: LevelFormat.BULLET, text: "•", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 400, hanging: 260 } } } }, { level: 1, format: LevelFormat.BULLET, text: "–", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 800, hanging: 260 } } } }] }] },
    sections: [
      { properties: { page }, children: cover() },
      { properties: { page: { ...page, pageNumbers: { start: 1, formatType: NumberFormat.LOWER_ROMAN } }, type: SectionType.NEXT_PAGE }, footers: { default: footer("Data cleaning case study — online orders, Mozambique") }, children: frontContent },
      { properties: { page: { ...page, pageNumbers: { start: 1, formatType: NumberFormat.DECIMAL } }, type: SectionType.NEXT_PAGE }, footers: { default: footer("Data cleaning case study — online orders, Mozambique") }, children: bodyContent },
    ],
  });
  const buf = await Packer.toBuffer(doc);
  fs.writeFileSync(path.join(__dirname, "out.docx"), buf); console.log("written", buf.length);
}
main();
