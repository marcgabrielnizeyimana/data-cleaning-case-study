#!/usr/bin/env python3
"""Compare orders_clean with the hidden answer key and write evaluation CSVs."""
import csv, os, sqlite3
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
con = sqlite3.connect(os.path.join(ROOT, "data/orders.db"))
con.execute("DROP TABLE IF EXISTS truth")
con.execute("""CREATE TABLE truth (order_id TEXT, order_date TEXT, customer_id TEXT, customer_name TEXT, phone TEXT, email TEXT,
 city TEXT, product TEXT, category TEXT, quantity TEXT, unit_price TEXT, discount TEXT, total TEXT, payment_method TEXT,
 status TEXT, delivery_date TEXT)""")
with open(os.path.join(ROOT, "data/answer_key/truth_orders.csv"), newline="") as f:
    r = csv.reader(f); next(r)
    con.executemany("INSERT INTO truth VALUES (" + ",".join("?" * 16) + ")", list(r))
con.execute("DROP TABLE IF EXISTS injection_log")
con.execute("CREATE TABLE injection_log (order_id TEXT, field TEXT, error_type TEXT)")
with open(os.path.join(ROOT, "data/answer_key/injection_log.csv"), newline="") as f:
    r = csv.reader(f); next(r)
    con.executemany("INSERT INTO injection_log VALUES (?,?,?)", list(r))

fields = [("order_date", "t.order_date = c.order_date"), ("customer_name", "t.customer_name = c.customer_name"),
          ("phone", "t.phone = c.phone"), ("email", "t.email = c.email"), ("city", "t.city = c.city"),
          ("product", "t.product = c.product"), ("category", "t.category = c.category"),
          ("quantity", "CAST(t.quantity AS INTEGER) = c.quantity"),
          ("unit_price", "ABS(CAST(t.unit_price AS REAL) - c.unit_price) < 0.005"),
          ("discount", "CAST(t.discount AS INTEGER) = c.discount"),
          ("total", "ABS(CAST(t.total AS REAL) - c.total) < 0.005"),
          ("payment_method", "t.payment_method = c.payment_method"), ("status", "t.status = c.status"),
          ("delivery_date", "COALESCE(t.delivery_date,'') = COALESCE(c.delivery_date,'')")]
rows = []
for name, cond in fields:
    n, ok = con.execute(f"SELECT COUNT(*), SUM({cond}) FROM orders_clean c JOIN truth t USING(order_id)").fetchone()
    # raw accuracy = share of raw cells already equal to truth (as text, after trim) - baseline
    rows.append((name, n, ok, round(100.0 * ok / n, 2)))
with open(os.path.join(ROOT, "sql/results/accuracy_by_field.csv"), "w", newline="") as f:
    w = csv.writer(f); w.writerow(["field", "rows_compared", "correct", "accuracy_pct"]); w.writerows(rows)
for r in rows: print(r)
allok = con.execute("SELECT COUNT(*) FROM orders_clean c JOIN truth t USING(order_id) WHERE " + " AND ".join(f"({c})" for _, c in fields)).fetchone()[0]
con.commit()
print("rows fully correct:", allok, "of", con.execute("SELECT COUNT(*) FROM orders_clean").fetchone()[0])

# baseline: how many raw (deduplicated) rows were fully identical to truth BEFORE cleaning
base = con.execute("""SELECT COUNT(*) FROM s0_dedup r JOIN truth t USING(order_id)
 WHERE r.order_date=t.order_date AND r.customer_name=t.customer_name AND r.phone=t.phone AND r.email=t.email AND r.city=t.city
 AND r.product=t.product AND r.category=t.category AND r.quantity=t.quantity AND r.unit_price=t.unit_price AND r.discount=t.discount
 AND r.total=t.total AND r.payment_method=t.payment_method AND r.status=t.status AND r.delivery_date=t.delivery_date""").fetchone()[0]
print("raw rows already identical to truth:", base)

print("\nquarantine by reason")
for r in con.execute("SELECT reason, COUNT(*) FROM orders_quarantine GROUP BY 1 ORDER BY 2 DESC"): print(r)
print("\nquarantined orders that had an injected error in the field named by the reason?")
print(con.execute("""SELECT COUNT(*) FROM orders_quarantine q WHERE q.order_id IN (SELECT order_id FROM injection_log WHERE field<>'ALL')""").fetchone())
print("\nwrong cells in clean (by field):")
