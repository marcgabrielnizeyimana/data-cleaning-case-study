#!/usr/bin/env python3
"""
Generate a SYNTHETIC, deliberately messy orders export for a fictional online shop in Mozambique.

IMPORTANT: every record, name, phone number and e-mail produced here is invented.
Nothing comes from a real customer or company. The purpose is to practise and
demonstrate data cleaning on a dataset where the true values are known, so the
quality of the cleaning can be measured.

Outputs (relative to the repository root):
  data/raw/orders_raw.csv                  the messy export (all columns are text)
  data/reference/product_catalogue.csv     product, category, official unit price (MZN)
  data/answer_key/truth_orders.csv         the correct values (used ONLY for evaluation)
  data/answer_key/injection_log.csv        every error that was injected (order_id, field, type)

Run:  python scripts/generate_dataset.py      (seeded, so the output is reproducible)
"""
import csv
import os
import random
from collections import Counter
from datetime import date, timedelta

SEED = 20261127
R = random.Random(SEED)

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
N_ORDERS = 5000
N_CUSTOMERS = 800
N_EXACT_DUPES = 150
N_NEAR_DUPES = 60

MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

# product, category, official price in MZN (invented, roughly plausible), typo variant seen in the export
CATALOGUE = [
    ("USB Charger 20W", "Phones & Accessories", 350, "USB Chargr 20W"),
    ("Power Bank 10000mAh", "Phones & Accessories", 1500, "Powerbank 10000mAh"),
    ("Wired Earphones", "Phones & Accessories", 450, "Wired Earphone"),
    ("USB-C Cable", "Phones & Accessories", 150, "USB C Cable"),
    ("Bluetooth Speaker", "Phones & Accessories", 2200, "Bluetoth Speaker"),
    ("Smartphone 64GB", "Phones & Accessories", 9500, "Smart Phone 64GB"),
    ("Laptop Bag", "Computing", 1300, "Laptop Bagg"),
    ("Wireless Mouse", "Computing", 600, "Wireles Mouse"),
    ("USB Keyboard", "Computing", 900, "USB Keybord"),
    ("Flash Drive 64GB", "Computing", 550, "Flash Drive 64 GB"),
    ("External Drive 1TB", "Computing", 3800, "External Drive 1 TB"),
    ("Rice Cooker", "Home & Kitchen", 2800, "Rice Cookr"),
    ("Electric Kettle", "Home & Kitchen", 1600, "Electric Kettle"),
    ("LED Bulb 4-Pack", "Home & Kitchen", 400, "LED Bulb 4 Pack"),
    ("Extension Cord 5m", "Home & Kitchen", 500, "Extension Cable 5m"),
    ("Desk Fan", "Home & Kitchen", 1700, "Desk Fann"),
    ("Notebook 5-Pack", "Office", 250, "Notebook 5 Pack"),
    ("Ballpoint Pens 20-Pack", "Office", 180, "Ballpoint Pens 20 Pack"),
    ("Printer Paper A4 500", "Office", 480, "Printer Paper A4"),
    ("Stapler", "Office", 220, "Stapller"),
]
PRODUCT_WEIGHTS = [10, 8, 9, 12, 5, 2, 4, 8, 5, 7, 2, 3, 3, 8, 6, 3, 9, 8, 5, 6]
CATEGORIES = sorted({c[1] for c in CATALOGUE})

CITIES = [("Maputo", 30), ("Matola", 20), ("Beira", 15), ("Nampula", 12), ("Chimoio", 6),
          ("Quelimane", 5), ("Tete", 4), ("Xai-Xai", 3), ("Inhambane", 3), ("Pemba", 2)]
CITY_TYPOS = {
    "Maputo": ["Mapto", "Maputu"], "Matola": ["Matolla", "Matola Cidade"], "Beira": ["Beria", "Biera"],
    "Nampula": ["Nampla", "Nampulla"], "Chimoio": ["Chimoyo", "Chimoio."],
    "Quelimane": ["Kelimane", "Quelimane,"], "Tete": ["Tette"], "Xai-Xai": ["Xai Xai", "Xaixai"],
    "Inhambane": ["Inhambne"], "Pemba": ["Pemba City"],
}

PAYMENTS = {
    "Cash on Delivery": ["cash", "COD", "Cash On Delivery", "cash on delivery ", "CASH"],
    "Mobile Money": ["mobile money", "MOBILE MONEY", "M-Pesa", "mpesa", "e-Mola", "emola"],
    "Card": ["card", "Credit Card", "CARD", "debit card"],
    "Bank Transfer": ["bank transfer", "Transfer", "TRANSFER", "Bank Transf."],
}
PAYMENT_WEIGHTS = {"Cash on Delivery": 40, "Mobile Money": 35, "Card": 15, "Bank Transfer": 10}

STATUSES = {"Delivered": 70, "Shipped": 8, "Pending": 6, "Cancelled": 10, "Returned": 6}
STATUS_VARIANTS = {
    "Delivered": ["delivered", "DELIVERED ", "Entregue"],
    "Shipped": ["shipped", "Enviado"],
    "Pending": ["pending", "Pendente"],
    "Cancelled": ["cancelled", "canceled", "Cancelado"],
    "Returned": ["returned", "Devolvido"],
}

# ASCII-only names on purpose (SQLite UPPER/LOWER only handle ASCII letters)
FIRST = ["Ana", "Carlos", "Alberto", "Celeste", "Domingos", "Isabel", "Manuel", "Paulo", "Rosa", "Samuel",
         "Teresa", "Marta", "Elisa", "Rui", "Nelson", "Sandra", "Pedro", "Julio", "Helena", "Jorge",
         "Filipe", "Graca", "Ines", "Lourenco", "Miguel", "Nadia", "Orlando", "Patricia", "Raul", "Sonia"]
LAST = ["Machava", "Sitoe", "Cossa", "Mabunda", "Nhaca", "Tembe", "Matsinhe", "Bila", "Chongo", "Mucavele",
        "Mavie", "Langa", "Nhantumbo", "Zandamela", "Mussagy", "Cumbe", "Maculuve", "Uamusse", "Munguambe",
        "Macie", "Cuamba", "Fumo", "Guambe", "Massingue", "Novela", "Muianga", "Chirindza", "Manjate",
        "Baloi", "Mondjane"]
MOBILE_PREFIXES = ["82", "83", "84", "85", "86", "87"]

LOG = []  # (order_id, field, error_type)


def log(order_id, field, etype):
    LOG.append((order_id, field, etype))


def wchoice(pairs):
    items, weights = zip(*pairs)
    return R.choices(items, weights=weights, k=1)[0]


# ---------------------------------------------------------------- truth
def build_customers():
    combos = [(f, l) for f in FIRST for l in LAST]
    R.shuffle(combos)
    customers = []
    for i in range(N_CUSTOMERS):
        f, l = combos[i]
        phone = "+258" + R.choice(MOBILE_PREFIXES) + "".join(str(R.randrange(10)) for _ in range(7))
        customers.append({
            "customer_id": f"C{i + 1:04d}",
            "customer_name": f"{f} {l}",
            "phone": phone,
            "email": f"{f}.{l}{i + 1}@example.com".lower(),
            "city": wchoice(CITIES),
        })
    return customers


def build_truth(customers):
    cust_w = [R.random() ** 2 + 0.05 for _ in customers]
    dates = sorted(date(2025, 1, 1) + timedelta(days=R.randrange(365)) for _ in range(N_ORDERS))
    rows = []
    for i, d in enumerate(dates, start=1):
        c = R.choices(customers, weights=cust_w, k=1)[0]
        prod, cat, price, _ = R.choices(CATALOGUE, weights=PRODUCT_WEIGHTS, k=1)[0]
        qty = R.choices([1, 2, 3, 4, 5], weights=[50, 25, 12, 8, 5], k=1)[0]
        disc = R.choices([0, 5, 10, 15, 20], weights=[55, 15, 15, 10, 5], k=1)[0]
        status = wchoice(list(STATUSES.items()))
        delivery = d + timedelta(days=R.randint(1, 7)) if status in ("Delivered", "Returned") else None
        total = round(qty * price * (1 - disc / 100), 2)
        rows.append({
            "order_id": f"ORD-{i:05d}",
            "order_date": d.isoformat(),
            "customer_id": c["customer_id"],
            "customer_name": c["customer_name"],
            "phone": c["phone"],
            "email": c["email"],
            "city": c["city"],
            "product": prod,
            "category": cat,
            "quantity": str(qty),
            "unit_price": str(price),
            "discount": str(disc),
            "total": f"{total:.2f}",
            "payment_method": wchoice(list(PAYMENT_WEIGHTS.items())),
            "status": status,
            "delivery_date": delivery.isoformat() if delivery else "",
        })
    return rows


# ---------------------------------------------------------------- formatting helpers
def parse_iso(s):
    y, m, d = s.split("-")
    return date(int(y), int(m), int(d))


def fmt_date(iso, style):
    d = parse_iso(iso)
    if style == "slash":
        return f"{d.day:02d}/{d.month:02d}/{d.year}"
    if style == "dmony":
        return f"{d.day:02d}-{MON[d.month - 1]}-{d.year}"
    return iso


def fancy_money(value, style):
    plain = f"{float(value):.2f}"
    intpart, dec = plain.split(".")
    grouped = f"{int(intpart):,}"
    return {
        0: f"MT {grouped}.{dec}",
        1: f"{intpart},{dec}",
        2: f"{grouped.replace(',', '.')},{dec}",
        3: f"{grouped}.{dec}",
        4: f"{grouped}.{dec} MZN",
        5: f"{intpart}.{dec}",
    }[style]


def missing_token():
    return R.choice(["", "", "", "N/A", "n/a", "null", "-", "unknown"])


# ---------------------------------------------------------------- messy export
def mess(t):
    oid = t["order_id"]
    m = dict(t)

    # order_date
    u = R.random()
    if u < 0.0030:
        m["order_date"] = missing_token(); log(oid, "order_date", "missing_value")
    elif u < 0.0110:
        m["order_date"] = R.choice(["31/02/2025", "30/02/2025", "2025-13-05", "2025-00-10", "32/01/2025", "31-Apr-2025"])
        log(oid, "order_date", "impossible_date")
    elif u < 0.0160:
        d = parse_iso(t["order_date"])
        m["order_date"] = fmt_date(d.replace(year=R.choice([2024, 2027])).isoformat(), R.choice(["iso", "slash"]))
        log(oid, "order_date", "date_out_of_range")
    else:
        style = R.choices(["iso", "slash", "dmony"], weights=[50, 35, 15], k=1)[0]
        m["order_date"] = fmt_date(t["order_date"], style)
        if style != "iso":
            log(oid, "order_date", "inconsistent_date_format")

    # customer_name
    u = R.random()
    if u < 0.006:
        m["customer_name"] = missing_token(); log(oid, "customer_name", "missing_value")
    elif u < 0.126:
        m["customer_name"] = t["customer_name"].lower(); log(oid, "customer_name", "inconsistent_text_format")
    elif u < 0.246:
        m["customer_name"] = t["customer_name"].upper(); log(oid, "customer_name", "inconsistent_text_format")
    elif u < 0.346:
        n = t["customer_name"]
        m["customer_name"] = R.choice([f"  {n}", f"{n}  ", n.replace(" ", "  ")])
        log(oid, "customer_name", "inconsistent_text_format")

    # phone
    u = R.random()
    d9 = t["phone"][4:]
    if u < 0.008:
        m["phone"] = missing_token(); log(oid, "phone", "missing_value")
    elif u < 0.020:
        m["phone"] = R.choice(["8412", "abc123", "84 12 3", "00000", "123456789", "841234567890123"])
        log(oid, "phone", "invalid_value")
    elif u < 0.65:
        m["phone"] = R.choice([
            f"{d9[:2]} {d9[2:5]} {d9[5:]}", f"+258 {d9[:2]} {d9[2:5]} {d9[5:]}", f"258{d9}", f"0{d9}",
            f"(+258){d9[:2]}-{d9[2:5]}-{d9[5:]}", d9])
        log(oid, "phone", "inconsistent_phone_format")

    # email
    u = R.random()
    e = t["email"]
    if u < 0.024:
        m["email"] = missing_token(); log(oid, "email", "missing_value")
    elif u < 0.040:
        m["email"] = R.choice([e.replace("@", ""), e.replace("@", "@@"), e.replace(".", " ", 1),
                               e.replace(".com", ""), e + "."])
        log(oid, "email", "invalid_value")
    elif u < 0.090:
        m["email"] = e.upper(); log(oid, "email", "inconsistent_text_format")

    # city
    u = R.random()
    c = t["city"]
    if u < 0.014:
        m["city"] = missing_token(); log(oid, "city", "missing_value")
    elif u < 0.060:
        m["city"] = R.choice(CITY_TYPOS[c]); log(oid, "city", "typo")
    elif u < 0.170:
        m["city"] = R.choice([c.lower(), c.upper(), f"{c} ", f" {c}"]); log(oid, "city", "inconsistent_text_format")

    # product
    u = R.random()
    p = t["product"]
    typo = next(x[3] for x in CATALOGUE if x[0] == p)
    if u < 0.004:
        m["product"] = missing_token(); log(oid, "product", "missing_value")
    elif u < 0.034:
        m["product"] = typo; log(oid, "product", "typo")
    elif u < 0.154:
        m["product"] = R.choice([p.lower(), p.upper(), f"{p} ", f"  {p}"]); log(oid, "product", "inconsistent_text_format")

    # category (derivable from the product catalogue)
    u = R.random()
    cat = t["category"]
    if u < 0.006:
        m["category"] = R.choice([x for x in CATEGORIES if x != cat]); log(oid, "category", "category_mismatch")
    elif u < 0.086:
        m["category"] = cat.lower(); log(oid, "category", "inconsistent_text_format")

    # quantity
    u = R.random()
    q = int(t["quantity"])
    if u < 0.004:
        m["quantity"] = missing_token(); log(oid, "quantity", "missing_value")
    elif u < 0.012:
        m["quantity"] = str(R.choice([50, 99, 100, 500, 999, 9999])); log(oid, "quantity", "quantity_outlier")
    elif u < 0.017:
        m["quantity"] = str(R.choice([0, -1, -2])); log(oid, "quantity", "quantity_non_positive")
    elif u < 0.022:
        words = {1: "one", 2: "two", 3: "three", 4: "four", 5: "five"}
        m["quantity"] = R.choice([f"{q} units", f"{q} pcs", words[q]]); log(oid, "quantity", "quantity_text")

    # unit_price
    u = R.random()
    price = int(t["unit_price"])
    if u < 0.004:
        m["unit_price"] = missing_token(); log(oid, "unit_price", "missing_value")
    elif u < 0.013:
        m["unit_price"] = R.choice(["0", f"-{price}", f"-{price}.00"]); log(oid, "unit_price", "price_non_positive")
    elif u < 0.019:
        m["unit_price"] = str(price * 10); log(oid, "unit_price", "price_decimal_slip")
    elif u < 0.35:
        m["unit_price"] = fancy_money(price, R.randrange(6)); log(oid, "unit_price", "inconsistent_number_format")

    # discount
    u = R.random()
    disc = int(t["discount"])
    if u < 0.010:
        m["discount"] = missing_token(); log(oid, "discount", "missing_value")
    elif u < 0.014:
        m["discount"] = R.choice(["150", "-10", "1000", "101"]); log(oid, "discount", "discount_out_of_range")
    elif u < 0.30:
        style = R.randrange(3)
        m["discount"] = [f"{disc}%", f"{disc / 100:.2f}", f"{disc}.0"][style]
        log(oid, "discount", "inconsistent_number_format")

    # total
    u = R.random()
    total = float(t["total"])
    qty, dsc = int(t["quantity"]), int(t["discount"])
    if u < 0.005:
        m["total"] = missing_token(); log(oid, "total", "missing_value")
    elif u < 0.025:
        wrong = qty * price if dsc > 0 else (qty + 1) * price
        m["total"] = f"{wrong:.2f}"; log(oid, "total", "total_mismatch")
    elif u < 0.225:
        m["total"] = fancy_money(total, R.randrange(6)); log(oid, "total", "inconsistent_number_format")

    # payment_method
    u = R.random()
    pm = t["payment_method"]
    if u < 0.012:
        m["payment_method"] = missing_token(); log(oid, "payment_method", "missing_value")
    elif u < 0.292:
        m["payment_method"] = R.choice(PAYMENTS[pm]); log(oid, "payment_method", "inconsistent_text_format")

    # status
    u = R.random()
    st = t["status"]
    if u < 0.003:
        m["status"] = missing_token(); log(oid, "status", "missing_value")
    elif u < 0.223:
        m["status"] = R.choice(STATUS_VARIANTS[st]); log(oid, "status", "inconsistent_text_format")

    # delivery_date
    u = R.random()
    if t["delivery_date"]:
        od = parse_iso(t["order_date"])
        if u < 0.006:
            m["delivery_date"] = missing_token(); log(oid, "delivery_date", "missing_value")
        elif u < 0.014:
            m["delivery_date"] = fmt_date((od - timedelta(days=R.randint(1, 5))).isoformat(), "iso")
            log(oid, "delivery_date", "delivery_before_order")
        else:
            style = R.choices(["iso", "slash", "dmony"], weights=[50, 35, 15], k=1)[0]
            m["delivery_date"] = fmt_date(t["delivery_date"], style)
            if style != "iso":
                log(oid, "delivery_date", "inconsistent_date_format")
    elif u < 0.08:
        m["delivery_date"] = R.choice(["N/A", "-", "null"]); log(oid, "delivery_date", "placeholder_null")

    return m


def near_duplicate(m):
    n = dict(m)
    if n["customer_name"] and n["customer_name"].strip():
        n["customer_name"] = n["customer_name"].upper()
    if n["city"] and n["city"].strip():
        n["city"] = n["city"].lower()
    if len(n["order_date"]) == 10 and n["order_date"][4] == "-" and n["order_date"][:4] in ("2025",):
        try:
            n["order_date"] = fmt_date(n["order_date"], "slash")
        except ValueError:
            pass
    return n


FIELDS = ["order_id", "order_date", "customer_id", "customer_name", "phone", "email", "city", "product",
          "category", "quantity", "unit_price", "discount", "total", "payment_method", "status", "delivery_date"]


def write_csv(path, header, rows):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(header)
        w.writerows(rows)


def main():
    customers = build_customers()
    truth = build_truth(customers)
    messy = [mess(t) for t in truth]

    idx = list(range(len(messy)))
    R.shuffle(idx)
    exact_idx = idx[:N_EXACT_DUPES]
    near_idx = idx[N_EXACT_DUPES:N_EXACT_DUPES + N_NEAR_DUPES]
    extra = []
    for i in exact_idx:
        extra.append(dict(messy[i])); log(messy[i]["order_id"], "ALL", "duplicate_row_exact")
    for i in near_idx:
        extra.append(near_duplicate(messy[i])); log(messy[i]["order_id"], "ALL", "duplicate_row_near")

    export = messy + extra
    R.shuffle(export)

    write_csv(os.path.join(ROOT, "data/raw/orders_raw.csv"), FIELDS, [[r[f] for f in FIELDS] for r in export])
    write_csv(os.path.join(ROOT, "data/answer_key/truth_orders.csv"), FIELDS, [[r[f] for f in FIELDS] for r in truth])
    write_csv(os.path.join(ROOT, "data/answer_key/injection_log.csv"), ["order_id", "field", "error_type"], LOG)
    write_csv(os.path.join(ROOT, "data/reference/product_catalogue.csv"),
              ["product", "category", "unit_price_mzn"], [[p, c, pr] for p, c, pr, _ in CATALOGUE])

    print(f"true orders: {len(truth)} | raw rows: {len(export)} | injected log entries: {len(LOG)}")
    for k, v in sorted(Counter(e[2] for e in LOG).items(), key=lambda x: -x[1]):
        print(f"  {k:28s} {v}")


if __name__ == "__main__":
    main()
