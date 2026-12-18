import os, csv, sqlite3
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
R = lambda n: list(csv.DictReader(open(os.path.join(ROOT, "sql/results", n + ".csv"))))
SURF, INK, INK2, GRID = "#fcfcfb", "#0b0b0b", "#52514e", "#e3e2de"
BLUE, ORANGE, NAVY = "#2a78d6", "#eb6834", "#1F3A5F"
plt.rcParams.update({"figure.facecolor": SURF, "axes.facecolor": SURF, "savefig.facecolor": SURF, "axes.edgecolor": GRID,
    "axes.labelcolor": INK2, "xtick.color": INK2, "ytick.color": INK2, "text.color": INK, "font.size": 10,
    "axes.spines.top": False, "axes.spines.right": False, "axes.grid": True, "grid.color": GRID, "grid.linewidth": .8, "axes.axisbelow": True})
def titles(fig, t, s):
    fig.text(.04, .965, t, fontsize=14, fontweight="bold", ha="left", va="top"); fig.text(.04, .905, s, fontsize=10, color=INK2, ha="left", va="top")
def finish(fig, name):
    fig.text(.04, .02, "Synthetic data generated for this project (seeded, reproducible)", fontsize=8, color=INK2); fig.savefig(os.path.join(ROOT, "charts", name), dpi=160); plt.close(fig)

# 08 formats found in raw
d = R("../results/profile/p03_order_date_formats") if False else list(csv.DictReader(open(os.path.join(ROOT, "sql/results/profile/p03_order_date_formats.csv"))))
p = list(csv.DictReader(open(os.path.join(ROOT, "sql/results/profile/p04_numeric_formats_unit_price.csv"))))
fig, (a, b) = plt.subplots(1, 2, figsize=(10, 4.8)); fig.subplots_adjust(top=.78, bottom=.14, left=.14, right=.97, wspace=.75)
for ax, rows, key, ttl, col in [(a, d, "date_format", "Order date", BLUE), (b, p, "number_format", "Unit price", BLUE)]:
    rows = sorted(rows, key=lambda r: int(r["rows_n"]))
    ax.barh([r[key] for r in rows], [int(r["rows_n"]) for r in rows], color=col, height=.6); ax.grid(axis="y", visible=False)
    for i, r in enumerate(rows): ax.text(int(r["rows_n"]) + 40, i, f"{int(r['rows_n']):,}", va="center", fontsize=8)
    ax.set_title(ttl, loc="left", fontsize=10, color=INK2); ax.tick_params(axis="y", labelsize=8)
a.set_xlim(0, 3300); b.set_xlim(0, 4300)
titles(fig, "Three date formats and seven price formats share one column", "Rows per format in the raw export (5,210 rows)")
finish(fig, "08_raw_formats.png")

# 09 city revenue
c = R("m10_clean_revenue_by_city")[::-1]
fig, ax = plt.subplots(figsize=(9, 4.8)); fig.subplots_adjust(top=.8, bottom=.14, left=.14, right=.93)
ax.barh([r["city"] for r in c], [float(r["revenue_mzn"]) / 1e6 for r in c], color=BLUE, height=.6); ax.grid(axis="y", visible=False)
for i, r in enumerate(c): ax.text(float(r["revenue_mzn"]) / 1e6 + .04, i, f"{float(r['revenue_mzn'])/1e6:.2f}", va="center", fontsize=9)
ax.set_xlim(0, 2.8); ax.set_xlabel("Revenue, million MZN")
titles(fig, "Maputo and Matola bring in over half of the revenue", "Revenue by city, clean table (10 cities, 4,904 orders)")
finish(fig, "09_revenue_by_city.png")

# 10 monthly
m = R("m12_clean_monthly_revenue")
fig, ax = plt.subplots(figsize=(9, 4.8)); fig.subplots_adjust(top=.8, bottom=.14, left=.1, right=.95)
ax.bar([r["month"][5:] for r in m], [float(r["revenue_mzn"]) / 1e3 for r in m], color=BLUE, width=.6); ax.grid(axis="x", visible=False)
ax.set_ylabel("Revenue, thousand MZN"); ax.set_xlabel("Month of 2025"); ax.set_ylim(0, 950)
titles(fig, "Monthly revenue is only readable once the dates are standardised", "Revenue by month, clean table")
finish(fig, "10_monthly_revenue.png")

# cover: raw vs clean
con = sqlite3.connect(os.path.join(ROOT, "data/orders.db"))
cols = ["order_id", "order_date", "customer_name", "phone", "city", "unit_price", "payment_method", "status"]
picks = [("order_date LIKE '__-___-____'", ), ("unit_price LIKE 'MT%'",), ("customer_name = upper(customer_name) AND customer_name <> ''",),
         ("phone LIKE '(+258)%'",), ("unit_price LIKE '%MZN'",)]
ids = []
for (cond,) in picks:
    excl = ",".join("'" + i + "'" for i in (ids or ["-"]))
    r = con.execute("SELECT order_id FROM stg_orders_raw r WHERE " + cond + " AND row_id=(SELECT MIN(row_id) FROM stg_orders_raw x WHERE x.order_id=r.order_id) AND order_id IN (SELECT order_id FROM orders_clean) AND order_id NOT IN (" + excl + ") ORDER BY order_id LIMIT 1").fetchone()
    ids.append(r[0])
fig = plt.figure(figsize=(9, 5.6)); fig.patch.set_facecolor("white")
def tbl(y, title, rows, color):
    ax = fig.add_axes([.02, y, .96, .42]); ax.axis("off")
    ax.text(0, 1.0, title, fontsize=13, fontweight="bold", color=color, transform=ax.transAxes)
    t = ax.table(cellText=rows, colLabels=cols, loc="lower center", cellLoc="left", colLoc="left"); t.auto_set_font_size(False); t.set_fontsize(8); t.scale(1, 2.0)
    for (r, c), cell in t.get_celld().items():
        cell.set_edgecolor("#D5DCE6")
        if r == 0: cell.set_facecolor(NAVY); cell.get_text().set_color("white"); cell.get_text().set_fontweight("bold")
        else: cell.set_facecolor("#FFF2CC" if color == ORANGE else "#EAF1F8")
    t.auto_set_column_width(list(range(len(cols))))
q = ",".join("?" * len(ids))
raw = con.execute(f"SELECT {','.join(cols)} FROM stg_orders_raw r WHERE order_id IN ({q}) AND row_id=(SELECT MIN(row_id) FROM stg_orders_raw x WHERE x.order_id=r.order_id) ORDER BY order_id", ids).fetchall()
clean = con.execute(f"SELECT {','.join(cols)} FROM orders_clean WHERE order_id IN ({q}) ORDER BY order_id", ids).fetchall()
fix = lambda rows: [[("" if v is None else (f"{v:.2f}" if isinstance(v, float) else str(v))) for v in r] for r in rows]
tbl(.52, "BEFORE: raw export", fix(raw), ORANGE); tbl(.04, "AFTER: clean table", fix(clean), NAVY)
fig.savefig(os.path.join(ROOT, "charts/cover_before_after.png"), dpi=170, facecolor="white", bbox_inches="tight", pad_inches=.1); plt.close(fig)
print("ok", ids)
