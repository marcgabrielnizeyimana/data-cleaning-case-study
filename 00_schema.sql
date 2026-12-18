-- =====================================================================
-- Orders data-cleaning case study (SYNTHETIC data) - 00_schema.sql
-- Raw layer + reference layer. SQLite 3.35+.
-- Raw columns are all TEXT on purpose: a messy export must be loaded
-- "as is", never coerced, so nothing is silently lost on import.
-- =====================================================================
DROP TABLE IF EXISTS stg_orders_raw;
CREATE TABLE stg_orders_raw (
    row_id         INTEGER PRIMARY KEY,   -- position in the export file (lineage)
    order_id       TEXT, order_date TEXT, customer_id TEXT, customer_name TEXT,
    phone          TEXT, email TEXT, city TEXT, product TEXT, category TEXT,
    quantity       TEXT, unit_price TEXT, discount TEXT, total TEXT,
    payment_method TEXT, status TEXT, delivery_date TEXT
);

DROP TABLE IF EXISTS ref_catalogue;
CREATE TABLE ref_catalogue (product TEXT PRIMARY KEY, category TEXT NOT NULL, unit_price_mzn REAL NOT NULL);
DROP TABLE IF EXISTS map_product;  CREATE TABLE map_product  (raw_key TEXT PRIMARY KEY, product TEXT NOT NULL);
DROP TABLE IF EXISTS map_city;     CREATE TABLE map_city     (raw_key TEXT PRIMARY KEY, city TEXT NOT NULL);
DROP TABLE IF EXISTS map_payment;  CREATE TABLE map_payment  (raw_key TEXT PRIMARY KEY, payment_method TEXT NOT NULL);
DROP TABLE IF EXISTS map_status;   CREATE TABLE map_status   (raw_key TEXT PRIMARY KEY, status TEXT NOT NULL);
