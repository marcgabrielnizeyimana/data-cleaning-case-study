import os, csv
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
R = lambda n: list(csv.DictReader(open(os.path.join(ROOT, "sql/results", n + ".csv"))))
os.makedirs(os.path.join(ROOT, "charts"), exist_ok=True)

SURF, INK, INK2, GRID = "#fcfcfb", "#0b0b0b", "#52514e", "#e3e2de"
BLUE, ORANGE, GREY = "#2a78d6", "#eb6834", "#b9b8b3"
plt.rcParams.update({"figure.facecolor": SURF, "axes.facecolor": SURF, "savefig.facecolor": SURF,
    "axes.edgecolor": GRID, "axes.labelcolor": INK2, "xtick.color": INK2, "ytick.color": INK2, "text.color": INK,
    "font.size": 10, "axes.spines.top": False, "axes.spines.right": False, "axes.grid": True,
    "grid.color": GRID, "grid.linewidth": 0.8, "axes.axisbelow": True})

def titles(fig, t, s):
    fig.text(0.04, 0.965, t, fontsize=14, fontweight="bold", ha="left", va="top")
    fig.text(0.04, 0.905, s, fontsize=10, color=INK2, ha="left", va="top")
def finish(fig, name, src="Synthetic data generated for this project (seeded, reproducible)"):
    fig.text(0.04, 0.02, src, fontsize=8, color=INK2, ha="left")
    fig.savefig(os.path.join(ROOT, "charts", name), dpi=160); plt.close(fig)

# 1 funnel
f = R("m01_pipeline_funnel"); lab = ["Raw export", "Unique orders", "Quarantined", "Clean orders"]
val = [int(r["rows_n"]) for r in f]
fig, ax = plt.subplots(figsize=(9, 4.6)); fig.subplots_adjust(top=0.78, bottom=0.14, left=0.2, right=0.93)
cols = [GREY, GREY, ORANGE, BLUE]
ax.barh(lab[::-1], val[::-1], color=cols[::-1], height=0.55); ax.grid(axis="y", visible=False)
for i, v in enumerate(val[::-1]): ax.text(v + 60, i, f"{v:,}", va="center", fontsize=10)
ax.set_xlim(0, 6000); ax.set_xlabel("Rows")
titles(fig, "210 duplicate rows removed, 96 orders quarantined, 4,904 clean orders kept",
       "Row counts at each stage of the cleaning pipeline")
finish(fig, "01_pipeline_funnel.png")

# 2 completeness
c = R("m05_completeness_before_after"); c.sort(key=lambda r: int(r["missing_before"]))
names = [r["column_name"] for r in c]; b = [int(r["missing_before"]) for r in c]; a = [int(r["missing_after"]) for r in c]
fig, ax = plt.subplots(figsize=(9, 5.6)); fig.subplots_adjust(top=0.82, bottom=0.12, left=0.2, right=0.93)
y = range(len(names))
ax.barh([i + 0.2 for i in y], b, height=0.38, color=ORANGE, label="Before (unique raw orders)")
ax.barh([i - 0.2 for i in y], a, height=0.38, color=BLUE, label="After (clean table)")
ax.set_yticks(list(y)); ax.set_yticklabels(names); ax.grid(axis="y", visible=False)
for i, (bb, aa) in enumerate(zip(b, a)):
    ax.text(bb + 2, i + 0.2, str(bb), va="center", fontsize=8); ax.text(aa + 2, i - 0.2, str(aa), va="center", fontsize=8)
ax.legend(frameon=False, loc="lower right"); ax.set_xlabel("Rows with a missing value"); ax.set_xlim(0, 135)
titles(fig, "Most gaps were filled from other fields; 76 values stay Unknown",
       "Missing values per column (empty cell or placeholder such as N/A, null, -)")
finish(fig, "02_missing_values_before_after.png")

# 3 spellings
d = [r for r in R("m06_distinct_values_before_after") if "format" not in r["column_name"]]
fig, ax = plt.subplots(figsize=(9, 4.6)); fig.subplots_adjust(top=0.80, bottom=0.14, left=0.16, right=0.93)
n = [r["column_name"] for r in d]; b = [int(r["distinct_before"]) for r in d]; a = [int(r["distinct_after"]) for r in d]
x = range(len(n))
ax.bar([i - 0.2 for i in x], b, 0.38, color=ORANGE, label="Before"); ax.bar([i + 0.2 for i in x], a, 0.38, color=BLUE, label="After")
for i, (bb, aa) in enumerate(zip(b, a)): ax.text(i - 0.2, bb + 2, str(bb), ha="center", fontsize=9); ax.text(i + 0.2, aa + 2, str(aa), ha="center", fontsize=9)
ax.set_xticks(list(x)); ax.set_xticklabels(n); ax.grid(axis="x", visible=False); ax.legend(frameon=False); ax.set_ylabel("Distinct values")
titles(fig, "Ten cities were written 75 different ways", "Distinct spellings per column before and after mapping to standard values")
finish(fig, "03_distinct_spellings.png")

# 4 issues by type (top 14)
m = R("m04_issues_by_type")[:14][::-1]
fig, ax = plt.subplots(figsize=(9, 6)); fig.subplots_adjust(top=0.86, bottom=0.1, left=0.46, right=0.94)
ax.barh([f"{r['field']}: {r['issue']}" for r in m], [int(r["cases"]) for r in m], color=BLUE, height=0.6); ax.grid(axis="y", visible=False)
for i, r in enumerate(m): ax.text(int(r["cases"]) + 30, i, f"{int(r['cases']):,}", va="center", fontsize=9)
ax.set_xlim(0, 3700); ax.set_xlabel("Cases fixed")
titles(fig, "Inconsistent formats dominate; real errors are rarer but costlier", "The 14 most frequent issue types logged in dq_log")
finish(fig, "04_issues_by_type.png")

# 5 validation
v = R("m07_validation_rules"); v.sort(key=lambda r: int(r["violations_before"]))
fig, ax = plt.subplots(figsize=(9, 6)); fig.subplots_adjust(top=0.86, bottom=0.1, left=0.5, right=0.92)
ax.barh([r["rule"] for r in v], [int(r["violations_before"]) for r in v], color=ORANGE, height=0.6); ax.grid(axis="y", visible=False)
for i, r in enumerate(v): ax.text(int(r["violations_before"]) + 30, i, f"{int(r['violations_before']):,}  ->  {r['violations_after']}", va="center", fontsize=9)
ax.set_xlim(0, 4300); ax.set_xlabel("Rows violating the rule before cleaning (after cleaning: 0 for every rule)")
ax.tick_params(axis="y", labelsize=8)
titles(fig, "Every validation rule ends at zero violations", "14 rules run on the unique raw orders and again on the clean table")
finish(fig, "05_validation_rules.png")

# 6 impact
i = R("m08_impact_on_business_numbers"); i = [r for r in i if "Distinct" not in r["metric"]]
lab = [r["metric"].split(" (")[0] for r in i]
raw = [100 * float(r["raw_naive"]) / float(r["ground_truth"]) for r in i]; cl = [100 * float(r["clean_table"]) / float(r["ground_truth"]) for r in i]
fig, ax = plt.subplots(figsize=(9, 5)); fig.subplots_adjust(top=0.82, bottom=0.2, left=0.08, right=0.97)
x = range(len(lab))
ax.bar([k - 0.2 for k in x], raw, 0.38, color=ORANGE, label="Raw file, naive query"); ax.bar([k + 0.2 for k in x], cl, 0.38, color=BLUE, label="Clean table")
ax.axhline(100, color=INK, lw=1)
for k, (rr, cc) in enumerate(zip(raw, cl)): ax.text(k - 0.2, rr + 1.5, f"{rr:.0f}", ha="center", fontsize=9); ax.text(k + 0.2, cc + 1.5, f"{cc:.0f}", ha="center", fontsize=9)
ax.set_xticks(list(x)); ax.set_xticklabels([l.replace("Orders ", "Orders\n") for l in lab], fontsize=8); ax.grid(axis="x", visible=False)
ax.set_ylim(0, 125); ax.set_ylabel("% of the true value (100 = exact)"); ax.legend(frameon=False, loc="upper right", ncol=2)
titles(fig, "A naive query on the raw file reports half the March orders", "Business numbers as a % of the ground truth; the clean table is within 3% (the gap is the 96 quarantined orders)")
finish(fig, "06_impact_on_business_numbers.png")

# 7 accuracy
a = R("accuracy_by_field"); a.sort(key=lambda r: float(r["accuracy_pct"]))
fig, ax = plt.subplots(figsize=(9, 5.2)); fig.subplots_adjust(top=0.82, bottom=0.13, left=0.2, right=0.93)
ax.barh([r["field"] for r in a], [float(r["accuracy_pct"]) for r in a], color=BLUE, height=0.6); ax.grid(axis="y", visible=False)
for k, r in enumerate(a): ax.text(float(r["accuracy_pct"]) + 0.2, k, f"{float(r['accuracy_pct']):.2f}%", va="center", fontsize=9)
ax.set_xlim(95, 101.5); ax.set_xlabel("% of clean-table values equal to the answer key (axis starts at 95%)")
titles(fig, "11 of 14 fields match the answer key exactly", "Accuracy of orders_clean against the hidden ground truth, 4,904 orders")
finish(fig, "07_accuracy_vs_truth.png")
print("charts ok")
