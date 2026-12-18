#!/usr/bin/env python3
"""Build the lookup (mapping) tables used by the cleaning pipeline.

Analyst workflow: profile the DISTINCT values of each categorical column in the raw export,
then map every spelling variant to one canonical value. The variant lists below are what that
profiling revealed (see sql/01_profile.sql, query p05). Keys are lower-case + trimmed.
"""
import csv, os, sys
sys.path.insert(0, os.path.dirname(__file__))
import generate_dataset as g

ROOT = g.ROOT
def w(name, header, rows):
    p = os.path.join(ROOT, "data/reference", name)
    with open(p, "w", newline="", encoding="utf-8") as f:
        cw = csv.writer(f); cw.writerow(header); cw.writerows(sorted(set(rows)))

norm = lambda s: " ".join(s.lower().split())
w("map_product.csv", ["raw_key", "product"],
  [(norm(p), p) for p, _, _, _ in g.CATALOGUE] + [(norm(t), p) for p, _, _, t in g.CATALOGUE])
w("map_city.csv", ["raw_key", "city"],
  [(norm(c), c) for c, _ in g.CITIES] + [(norm(v), c) for c, vs in g.CITY_TYPOS.items() for v in vs])
w("map_payment.csv", ["raw_key", "payment_method"],
  [(norm(c), c) for c in g.PAYMENTS] + [(norm(v), c) for c, vs in g.PAYMENTS.items() for v in vs])
w("map_status.csv", ["raw_key", "status"],
  [(norm(c), c) for c in g.STATUSES] + [(norm(v), c) for c, vs in g.STATUS_VARIANTS.items() for v in vs])
print("maps written")
