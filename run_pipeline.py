#!/usr/bin/env python3
"""Load the raw CSV + reference tables into SQLite, run the SQL files, export results."""
import csv, os, re, sqlite3, sys
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
DB = os.path.join(ROOT, "data", "orders.db")

def read_csv(p):
    with open(os.path.join(ROOT, p), newline="", encoding="utf-8") as f:
        r = csv.reader(f); h = next(r); return h, list(r)

def load(con, table, path, cols=None, with_rowid=False):
    h, rows = read_csv(path)
    if with_rowid:
        rows = [[i + 1] + r for i, r in enumerate(rows)]; h = ["row_id"] + h
    con.executemany(f"INSERT INTO {table} ({','.join(h)}) VALUES ({','.join('?' * len(h))})", rows)

def run_named(con, sql_path, out_dir):
    text = open(os.path.join(ROOT, sql_path), encoding="utf-8").read()
    parts = re.split(r"^-- name:\s*(\S+)\s*$", text, flags=re.M)
    os.makedirs(os.path.join(ROOT, out_dir), exist_ok=True)
    for name, body in zip(parts[1::2], parts[2::2]):
        cur = con.execute(body.strip().rstrip(";"))
        cols = [d[0] for d in cur.description]
        with open(os.path.join(ROOT, out_dir, name + ".csv"), "w", newline="", encoding="utf-8") as f:
            w = csv.writer(f); w.writerow(cols); w.writerows(cur.fetchall())

def main():
    if os.path.exists(DB): os.remove(DB)
    con = sqlite3.connect(DB)
    con.executescript(open(os.path.join(ROOT, "sql/00_schema.sql")).read())
    load(con, "stg_orders_raw", "data/raw/orders_raw.csv", with_rowid=True)
    load(con, "ref_catalogue", "data/reference/product_catalogue.csv")
    for t in ("product", "city", "payment", "status"):
        load(con, f"map_{t}", f"data/reference/map_{t}.csv")
    run_named(con, "sql/01_profile.sql", "sql/results/profile")
    con.executescript(open(os.path.join(ROOT, "sql/02_clean_pipeline.sql")).read())
    con.commit()
    import subprocess; subprocess.run([sys.executable, os.path.join(ROOT, "scripts/evaluate.py")], check=True, stdout=subprocess.DEVNULL)
    run_named(con, "sql/03_before_after.sql", "sql/results")
    con.commit()
    for t in ("stg_orders_raw", "s0_dedup", "dup_log", "orders_clean", "orders_quarantine", "dq_log"):
        print(f"{t:20s}", con.execute(f"SELECT COUNT(*) FROM {t}").fetchone()[0])
    con.close()

if __name__ == "__main__":
    main()
