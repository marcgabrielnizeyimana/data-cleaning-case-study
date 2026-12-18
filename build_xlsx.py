import csv, os, sqlite3
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.chart import BarChart, LineChart, Reference
from openpyxl.utils import get_column_letter as L

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
con = sqlite3.connect(os.path.join(ROOT, "data/orders.db"))
res = lambda n: list(csv.DictReader(open(os.path.join(ROOT, "sql/results", n + ".csv"))))

F = "Arial"
H = Font(name=F, bold=True, color="FFFFFF", size=10); HF = PatternFill("solid", fgColor="1F3A5F")
B = Font(name=F, size=10); BL = Font(name=F, size=10, color="0000FF"); BD = Font(name=F, size=10, bold=True)
T = Font(name=F, size=16, bold=True); SUB = Font(name=F, size=10, color="52514E", italic=True)
thin = Side(style="thin", color="D9D9D9"); BORD = Border(bottom=thin)
wb = Workbook()

def head(ws, row, labels, widths=None):
    for i, l in enumerate(labels, 1):
        c = ws.cell(row, i, l); c.font, c.fill = H, HF; c.alignment = Alignment(wrap_text=True, vertical="center")
    if widths:
        for i, w in enumerate(widths, 1): ws.column_dimensions[L(i)].width = w
def title(ws, t, s):
    ws["A1"], ws["A1"].font = t, T; ws["A2"], ws["A2"].font = s, SUB; ws.sheet_view.showGridLines = False

# ---------- Clean_Data
cd = wb.active; cd.title = "Clean_Data"
cols = ["order_id", "order_date", "customer_id", "customer_name", "phone", "email", "city", "product", "category",
        "quantity", "unit_price", "discount", "total", "payment_method", "status", "delivery_date"]
rows = con.execute(f"SELECT {','.join(cols)} FROM orders_clean ORDER BY order_id").fetchall()
head(cd, 1, cols + ["total_check (formula)", "rule_ok (formula)"], [11, 11, 10, 20, 15, 34, 11, 24, 21, 9, 10, 9, 11, 17, 11, 12, 14, 12])
for r, row in enumerate(rows, 2):
    for c, v in enumerate(row, 1):
        cell = cd.cell(r, c, v); cell.font = BL if c in (10, 11, 12, 13) else B
    cd.cell(r, 17, f"=ROUND(J{r}*K{r}*(1-L{r}/100),2)-M{r}").font = B
    cd.cell(r, 18, f'=IF(AND(ABS(Q{r})<0.005,J{r}>=1,J{r}<=20,L{r}>=0,L{r}<=50),"OK","CHECK")').font = B
N = len(rows) + 1
cd.freeze_panes = "B2"; cd.auto_filter.ref = f"A1:R{N}"
for r in range(2, N + 1): cd.cell(r, 13).number_format = "#,##0.00"; cd.cell(r, 11).number_format = "#,##0.00"

# ---------- Raw_Sample (first 300 raw rows, exactly as exported)
rs = wb.create_sheet("Raw_Sample")
raw = con.execute(f"SELECT {','.join(cols)} FROM stg_orders_raw ORDER BY row_id LIMIT 300").fetchall()
head(rs, 1, cols, [11, 12, 10, 20, 16, 34, 11, 24, 21, 10, 14, 9, 14, 17, 11, 12])
for r, row in enumerate(raw, 2):
    for c, v in enumerate(row, 1): rs.cell(r, c, v).font = B
rs.freeze_panes = "B2"

# ---------- Quarantine
qs = wb.create_sheet("Quarantine")
q = con.execute("SELECT order_id, customer_id, reason, order_date, product, quantity, unit_price, discount, total FROM orders_quarantine ORDER BY reason, order_id").fetchall()
head(qs, 1, ["order_id", "customer_id", "reason", "order_date (raw)", "product (raw)", "quantity (raw)", "unit_price (raw)", "discount (raw)", "total (raw)"], [11, 10, 62, 14, 24, 12, 14, 12, 12])
for r, row in enumerate(q, 2):
    for c, v in enumerate(row, 1): qs.cell(r, c, v).font = B
qs.freeze_panes = "A2"; qn = len(q) + 1

# ---------- Issue_Log
il = wb.create_sheet("Issue_Log")
title(il, "Data-quality log: every fix applied", "Source: SQL table dq_log (sql/results/m04_issues_by_type.csv). Cases per issue type.")
m4 = res("m04_issues_by_type")
head(il, 4, ["field", "issue found", "action taken", "cases", "share of all fixes"], [18, 52, 42, 10, 14])
for r, d in enumerate(m4, 5):
    for c, k in enumerate(["field", "issue", "action"], 1): il.cell(r, c, d[k]).font = B
    il.cell(r, 4, int(d["cases"])).font = BL
    il.cell(r, 5, f"=D{r}/SUM($D$5:$D${4 + len(m4)})").font = B; il.cell(r, 5).number_format = "0.0%"
ilend = 4 + len(m4)
il.cell(ilend + 1, 3, "Total fixes").font = BD; il.cell(ilend + 1, 4, f"=SUM(D5:D{ilend})").font = BD

# ---------- Before_After
ba = wb.create_sheet("Before_After")
title(ba, "Before vs after", "Blue = values exported from SQL; black = Excel formulas.")
head(ba, 4, ["column", "missing before", "missing after", "reduction", "% missing before", "% missing after"], [26, 15, 14, 12, 16, 16])
m5 = res("m05_completeness_before_after")
for r, d in enumerate(m5, 5):
    ba.cell(r, 1, d["column_name"]).font = B
    ba.cell(r, 2, int(d["missing_before"])).font = BL; ba.cell(r, 3, int(d["missing_after"])).font = BL
    ba.cell(r, 4, f"=B{r}-C{r}").font = B
    ba.cell(r, 5, f"=B{r}/{int(d['rows_before'])}").font = B; ba.cell(r, 6, f"=C{r}/{int(d['rows_after'])}").font = B
    ba.cell(r, 5).number_format = ba.cell(r, 6).number_format = "0.00%"
e5 = 4 + len(m5)
ba.cell(e5 + 1, 1, "Total").font = BD
for c in (2, 3, 4): ba.cell(e5 + 1, c, f"=SUM({L(c)}5:{L(c)}{e5})").font = BD
r0 = e5 + 4
ba.cell(r0 - 1, 1, "Distinct spellings").font = BD
head(ba, r0, ["column", "distinct before", "distinct after", "reduction %"])
m6 = res("m06_distinct_values_before_after")
for r, d in enumerate(m6, r0 + 1):
    ba.cell(r, 1, d["column_name"]).font = B; ba.cell(r, 2, int(d["distinct_before"])).font = BL; ba.cell(r, 3, int(d["distinct_after"])).font = BL
    ba.cell(r, 4, f"=1-C{r}/B{r}").font = B; ba.cell(r, 4).number_format = "0%"
r1 = r0 + len(m6) + 4
ba.cell(r1 - 1, 1, "Validation rules (violations)").font = BD
head(ba, r1, ["rule", "before", "after", "status"]); ba.column_dimensions["A"].width = 60
m7 = res("m07_validation_rules")
for r, d in enumerate(m7, r1 + 1):
    ba.cell(r, 1, d["rule"]).font = B; ba.cell(r, 2, int(d["violations_before"])).font = BL; ba.cell(r, 3, int(d["violations_after"])).font = BL
    ba.cell(r, 4, f'=IF(C{r}=0,"PASS","FAIL")').font = B
rv_end = r1 + len(m7)
# chart missing before/after
ch = BarChart(); ch.type = "bar"; ch.title = "Missing values per column: before vs after"; ch.height, ch.width = 9, 17
ch.add_data(Reference(ba, min_col=2, max_col=3, min_row=4, max_row=e5), titles_from_data=True); ch.set_categories(Reference(ba, min_col=1, min_row=5, max_row=e5))
ch.legend.position = "b"; ch.legend.overlay = False; ch.roundedCorners = False; ch.x_axis.delete = False; ch.y_axis.delete = False
ba.add_chart(ch, "H4")

# ---------- Impact
im = wb.create_sheet("Impact")
title(im, "What a naive query reports vs the clean table vs the truth", "Truth comes from the answer key of the synthetic generator.")
head(im, 4, ["metric", "raw file (naive)", "clean table", "ground truth", "raw as % of truth", "clean as % of truth"], [48, 17, 15, 15, 18, 18])
m8 = res("m08_impact_on_business_numbers")
for r, d in enumerate(m8, 5):
    im.cell(r, 1, d["metric"]).font = B
    for c, k in enumerate(["raw_naive", "clean_table", "ground_truth"], 2):
        im.cell(r, c, float(d[k])).font = BL; im.cell(r, c).number_format = "#,##0"
    im.cell(r, 5, f"=B{r}/D{r}").font = B; im.cell(r, 6, f"=C{r}/D{r}").font = B
    im.cell(r, 5).number_format = im.cell(r, 6).number_format = "0.0%"
ie = 4 + len(m8)
# live check: clean figures recomputed from Clean_Data
im.cell(ie + 2, 1, "Live check from Clean_Data sheet").font = BD
im.cell(ie + 3, 1, "Orders in Clean_Data").font = B; im.cell(ie + 3, 2, f"=COUNTA(Clean_Data!A2:A{N})").font = B
im.cell(ie + 4, 1, "Revenue in Clean_Data (MZN)").font = B; im.cell(ie + 4, 2, f"=SUM(Clean_Data!M2:M{N})").font = B; im.cell(ie + 4, 2).number_format = "#,##0"
im.cell(ie + 5, 1, "Matches SQL result?").font = B; im.cell(ie + 5, 2, f'=IF(AND(B{ie+3}=C5,ROUND(B{ie+4},0)=C8),"YES","NO")').font = B

# ---------- Analysis (SUMIFS on clean data)
an = wb.create_sheet("Analysis")
title(an, "Analysis on the clean table", "Only possible once city, category and dates are standardised. All figures are SUMIFS / COUNTIFS on Clean_Data.")
cities = [r["city"] for r in res("m10_clean_revenue_by_city")]
head(an, 4, ["city", "orders", "revenue (MZN)", "avg order value", "share of revenue"], [20, 12, 16, 16, 16])
for r, ct in enumerate(cities, 5):
    an.cell(r, 1, ct).font = B
    an.cell(r, 2, f"=COUNTIFS(Clean_Data!$G$2:$G${N},A{r})").font = B
    an.cell(r, 3, f"=SUMIFS(Clean_Data!$M$2:$M${N},Clean_Data!$G$2:$G${N},A{r})").font = B
    an.cell(r, 4, f"=C{r}/B{r}").font = B; an.cell(r, 5, f"=C{r}/SUM($C$5:$C${4+len(cities)})").font = B
    an.cell(r, 3).number_format = an.cell(r, 4).number_format = "#,##0"; an.cell(r, 5).number_format = "0.0%"
ce = 4 + len(cities)
an.cell(ce + 1, 1, "Total").font = BD; an.cell(ce + 1, 2, f"=SUM(B5:B{ce})").font = BD; an.cell(ce + 1, 3, f"=SUM(C5:C{ce})").font = BD; an.cell(ce + 1, 3).number_format = "#,##0"
cats = [r["category"] for r in res("m11_clean_revenue_by_category")]
c0 = ce + 4
head(an, c0, ["category", "orders", "revenue (MZN)", "avg order value", "share of revenue"])
for r, ct in enumerate(cats, c0 + 1):
    an.cell(r, 1, ct).font = B
    an.cell(r, 2, f"=COUNTIFS(Clean_Data!$I$2:$I${N},A{r})").font = B
    an.cell(r, 3, f"=SUMIFS(Clean_Data!$M$2:$M${N},Clean_Data!$I$2:$I${N},A{r})").font = B
    an.cell(r, 4, f"=C{r}/B{r}").font = B; an.cell(r, 5, f"=C{r}/SUM($C${c0+1}:$C${c0+len(cats)})").font = B
    an.cell(r, 3).number_format = an.cell(r, 4).number_format = "#,##0"; an.cell(r, 5).number_format = "0.0%"
mo = [r["month"] for r in res("m12_clean_monthly_revenue")]
m0 = c0 + len(cats) + 4
head(an, m0, ["month", "orders", "revenue (MZN)"])
for r, mm in enumerate(mo, m0 + 1):
    an.cell(r, 1, mm).font = B
    an.cell(r, 2, f'=COUNTIFS(Clean_Data!$B$2:$B${N},A{r}&"*")').font = B
    an.cell(r, 3, f'=SUMIFS(Clean_Data!$M$2:$M${N},Clean_Data!$B$2:$B${N},A{r}&"*")').font = B; an.cell(r, 3).number_format = "#,##0"
mend = m0 + len(mo)
c1 = BarChart(); c1.type = "bar"; c1.title = "Revenue by city (MZN)"; c1.height, c1.width = 9, 16
c1.add_data(Reference(an, min_col=3, min_row=4, max_row=ce), titles_from_data=True); c1.set_categories(Reference(an, min_col=1, min_row=5, max_row=ce))
c1.legend = None; c1.roundedCorners = False; c1.x_axis.delete = False; c1.y_axis.delete = False; c1.y_axis.scaling.min = 0
an.add_chart(c1, "G4")
c2 = LineChart(); c2.title = "Monthly revenue (MZN)"; c2.height, c2.width = 9, 16
c2.add_data(Reference(an, min_col=3, min_row=m0, max_row=mend), titles_from_data=True); c2.set_categories(Reference(an, min_col=1, min_row=m0 + 1, max_row=mend))
c2.legend = None; c2.roundedCorners = False; c2.x_axis.delete = False; c2.y_axis.delete = False; c2.y_axis.scaling.min = 0
an.add_chart(c2, "G24")

# ---------- Accuracy
ac = wb.create_sheet("Accuracy")
title(ac, "Accuracy against the answer key", "Cells of orders_clean that equal the true value, per field.")
head(ac, 4, ["field", "rows compared", "correct", "accuracy"], [20, 15, 12, 12])
ar = res("accuracy_by_field")
for r, d in enumerate(ar, 5):
    ac.cell(r, 1, d["field"]).font = B; ac.cell(r, 2, int(d["rows_compared"])).font = BL; ac.cell(r, 3, int(d["correct"])).font = BL
    ac.cell(r, 4, f"=C{r}/B{r}").font = B; ac.cell(r, 4).number_format = "0.00%"
ae = 4 + len(ar)
ac.cell(ae + 1, 1, "All cells").font = BD; ac.cell(ae + 1, 2, f"=SUM(B5:B{ae})").font = BD; ac.cell(ae + 1, 3, f"=SUM(C5:C{ae})").font = BD
ac.cell(ae + 1, 4, f"=C{ae+1}/B{ae+1}").font = BD; ac.cell(ae + 1, 4).number_format = "0.00%"

# ---------- Overview (first sheet)
ov = wb.create_sheet("Overview", 0)
title(ov, "Data cleaning case study: online orders, Mozambique (synthetic data)", "Marc Gabriel Nizeyimana  |  SQL (SQLite) + Excel  |  every figure below is a live formula")
ov.column_dimensions["A"].width = 46; ov.column_dimensions["B"].width = 18; ov.column_dimensions["C"].width = 60
head(ov, 4, ["KPI", "value", "where it comes from"])
raw_n = res("m01_pipeline_funnel")
kp = [("Rows in raw export", int(raw_n[0]["rows_n"]), "Raw export (blue = loaded from SQL)", "#,##0"),
      ("Duplicate rows removed", f"={int(raw_n[0]['rows_n'])}-{int(raw_n[1]['rows_n'])}", "Raw rows minus unique order_ids", "#,##0"),
      ("Orders quarantined (cannot be repaired safely)", f"=COUNTA(Quarantine!A2:A{qn})", "Quarantine sheet", "#,##0"),
      ("Clean orders", f"=COUNTA(Clean_Data!A2:A{N})", "Clean_Data sheet", "#,##0"),
      ("Fixes applied (all issue types)", f"=Issue_Log!D{ilend+1}", "Issue_Log sheet", "#,##0"),
      ("Validation rules passing", f'=COUNTIF(Before_After!D{r1+1}:D{rv_end},"PASS")&" of "&COUNTA(Before_After!D{r1+1}:D{rv_end})', "Before_After sheet", "@"),
      ("Clean rows failing the formula check", f'=COUNTIF(Clean_Data!R2:R{N},"CHECK")', "Clean_Data column R", "#,##0"),
      ("Overall cell accuracy vs answer key", f"=Accuracy!D{ae+1}", "Accuracy sheet", "0.00%"),
      ("Total revenue, clean (MZN)", f"=SUM(Clean_Data!M2:M{N})", "Clean_Data column M", "#,##0")]
for r, (k, v, s, nf) in enumerate(kp, 5):
    ov.cell(r, 1, k).font = B; c = ov.cell(r, 2, v); c.font = BL if isinstance(v, int) else B; c.number_format = nf; ov.cell(r, 3, s).font = SUB
ov.cell(16, 1, "Sheets").font = BD
for i, (n, d) in enumerate([("Raw_Sample", "First 300 raw rows exactly as exported"), ("Clean_Data", "4,904 clean orders + formula checks"),
        ("Quarantine", "Rows rejected and why"), ("Issue_Log", "Every fix by type"), ("Before_After", "Missing values, spellings, 14 validation rules"),
        ("Impact", "Raw vs clean vs truth business numbers"), ("Analysis", "SUMIFS analysis + charts on clean data"), ("Accuracy", "Clean vs answer key"),
        ("Notes", "Method and limitations")], 17):
    ov.cell(i, 1, n).font = B; ov.cell(i, 3, d).font = SUB

nt = wb.create_sheet("Notes")
title(nt, "Notes and limitations", "")
notes = ["All data is SYNTHETIC: generated by scripts/generate_dataset.py with a fixed seed. No real customers or companies.",
         "The generator injects ~19,000 known errors and keeps an answer key, so cleaning accuracy can be measured.",
         "Mapping tables (spelling variants) were built from the variants the profiling step revealed; on a real file they would be built the same way by inspecting DISTINCT values.",
         "Rules: components (quantity, catalogue price, discount) are trusted over the stated total; the catalogue is the source of truth for price and category.",
         "Missing customer attributes are filled with the most frequent valid value of the same customer_id (customer master).",
         "Rows that cannot be repaired safely (no valid date, no product, quantity or discount unrecoverable) are quarantined, never dropped silently.",
         "Residual issues: 59 payment methods and 17 statuses stay 'Unknown'; some delivery dates remain empty for delivered orders (flagged).",
         "Orders in the Quarantine sheet are excluded from revenue, so clean revenue is ~98% of the true value."]
for i, t in enumerate(notes, 3):
    nt.cell(i, 1, f"{i-2}. {t}").font = B
nt.column_dimensions["A"].width = 150

wb.move_sheet("Raw_Sample", offset=-(wb.sheetnames.index("Raw_Sample") - 1))
order = ["Overview", "Raw_Sample", "Clean_Data", "Quarantine", "Issue_Log", "Before_After", "Impact", "Analysis", "Accuracy", "Notes"]
wb._sheets = [wb[n] for n in order]
out = os.path.join(ROOT, "excel/data_cleaning_orders.xlsx"); wb.save(out); print("saved", out)
