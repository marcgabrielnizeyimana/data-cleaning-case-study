-- =====================================================================
-- 02_clean_pipeline.sql : raw -> clean, one auditable step per table
--   s0  remove duplicates (key = order_id)
--   s1  standardise placeholders, trim, strip currency / separators
--   s2  parse text into typed values (dates, numbers); invalid -> NULL
--   s3  apply business rules, recover values from related fields
--   customer master (mode of valid values per customer_id) fills gaps
--   orders_clean / orders_quarantine / dq_log
-- Nothing is deleted silently: every change is logged in dq_log and every
-- rejected row is kept, with a reason, in orders_quarantine.
-- =====================================================================

-- ---------------------------------------------------------------- s0: duplicates
DROP TABLE IF EXISTS s0_dedup;
CREATE TABLE s0_dedup AS
SELECT * FROM stg_orders_raw
WHERE row_id IN (SELECT MIN(row_id) FROM stg_orders_raw GROUP BY TRIM(order_id));

DROP TABLE IF EXISTS dup_log;
CREATE TABLE dup_log AS
SELECT r.row_id, r.order_id, k.row_id AS kept_row_id,
       CASE WHEN r.order_date IS k.order_date AND r.customer_name IS k.customer_name AND r.phone IS k.phone
             AND r.email IS k.email AND r.city IS k.city AND r.product IS k.product AND r.category IS k.category
             AND r.quantity IS k.quantity AND r.unit_price IS k.unit_price AND r.discount IS k.discount
             AND r.total IS k.total AND r.payment_method IS k.payment_method AND r.status IS k.status
             AND r.delivery_date IS k.delivery_date
            THEN 'exact' ELSE 'near (same order_id, formatting differs)' END AS duplicate_type
FROM stg_orders_raw r
JOIN s0_dedup k ON k.order_id = r.order_id
WHERE r.row_id <> k.row_id;

-- ---------------------------------------------------------------- s1: placeholders, trim, strip symbols
DROP TABLE IF EXISTS s1;
CREATE TABLE s1 AS
WITH t AS (
  SELECT row_id,
    TRIM(order_id) AS order_id,
    TRIM(customer_id) AS customer_id,
    CASE WHEN lower(trim(order_date))    IN ('','n/a','null','-','unknown') THEN NULL ELSE trim(order_date) END    AS order_date,
    CASE WHEN lower(trim(customer_name)) IN ('','n/a','null','-','unknown') THEN NULL ELSE trim(customer_name) END AS customer_name,
    CASE WHEN lower(trim(phone))         IN ('','n/a','null','-','unknown') THEN NULL ELSE trim(phone) END         AS phone,
    CASE WHEN lower(trim(email))         IN ('','n/a','null','-','unknown') THEN NULL ELSE lower(trim(email)) END  AS email,
    CASE WHEN lower(trim(city))          IN ('','n/a','null','-','unknown') THEN NULL ELSE lower(trim(city)) END   AS city,
    CASE WHEN lower(trim(product))       IN ('','n/a','null','-','unknown') THEN NULL ELSE lower(trim(product)) END AS product,
    CASE WHEN lower(trim(quantity))      IN ('','n/a','null','-','unknown') THEN NULL ELSE upper(trim(quantity)) END AS quantity,
    CASE WHEN lower(trim(unit_price))    IN ('','n/a','null','-','unknown') THEN NULL ELSE upper(trim(unit_price)) END AS unit_price,
    CASE WHEN lower(trim(discount))      IN ('','n/a','null','-','unknown') THEN NULL ELSE upper(trim(discount)) END AS discount,
    CASE WHEN lower(trim(total))         IN ('','n/a','null','-','unknown') THEN NULL ELSE upper(trim(total)) END   AS total,
    CASE WHEN lower(trim(payment_method)) IN ('','n/a','null','-','unknown') THEN NULL ELSE lower(trim(payment_method)) END AS payment_method,
    CASE WHEN lower(trim(status))        IN ('','n/a','null','-','unknown') THEN NULL ELSE lower(trim(status)) END  AS status,
    CASE WHEN lower(trim(delivery_date)) IN ('','n/a','null','-','unknown') THEN NULL ELSE trim(delivery_date) END AS delivery_date
  FROM s0_dedup
)
SELECT row_id, order_id, customer_id, order_date, customer_name, phone, email,
       replace(replace(city,'  ',' '),'  ',' ') AS city,
       replace(replace(product,'  ',' '),'  ',' ') AS product,
       payment_method, status, delivery_date,
       -- strip currency words, spaces and % ; then decide which of , or . is the decimal mark
       CASE WHEN unit_price IS NULL THEN NULL ELSE replace(replace(replace(replace(unit_price,'MZN',''),'MT',''),' ',''),'%','') END AS price_k,
       CASE WHEN total      IS NULL THEN NULL ELSE replace(replace(replace(replace(total,'MZN',''),'MT',''),' ',''),'%','') END AS total_k,
       CASE WHEN discount   IS NULL THEN NULL ELSE replace(replace(replace(replace(discount,'MZN',''),'MT',''),' ',''),'%','') END AS disc_k,
       CASE quantity WHEN 'ONE' THEN '1' WHEN 'TWO' THEN '2' WHEN 'THREE' THEN '3' WHEN 'FOUR' THEN '4' WHEN 'FIVE' THEN '5'
            ELSE replace(replace(replace(quantity,' ',''),'UNITS',''),'PCS','') END AS qty_k,
       unit_price AS price_raw, total AS total_raw, discount AS disc_raw, quantity AS qty_raw
FROM t;

-- ---------------------------------------------------------------- s2: typed values
DROP TABLE IF EXISTS s2;
CREATE TABLE s2 AS
WITH n AS (
  SELECT *,
    CASE WHEN price_k IS NULL THEN NULL WHEN instr(price_k,',')>0 AND instr(price_k,'.')>0
         THEN CASE WHEN instr(price_k,',')>instr(price_k,'.') THEN replace(replace(price_k,'.',''),',','.') ELSE replace(price_k,',','') END
         WHEN instr(price_k,',')>0 THEN replace(price_k,',','.') ELSE price_k END AS price_n,
    CASE WHEN total_k IS NULL THEN NULL WHEN instr(total_k,',')>0 AND instr(total_k,'.')>0
         THEN CASE WHEN instr(total_k,',')>instr(total_k,'.') THEN replace(replace(total_k,'.',''),',','.') ELSE replace(total_k,',','') END
         WHEN instr(total_k,',')>0 THEN replace(total_k,',','.') ELSE total_k END AS total_n,
    CASE WHEN disc_k IS NULL THEN NULL WHEN instr(disc_k,',')>0 THEN replace(disc_k,',','.') ELSE disc_k END AS disc_n,
    -- candidate ISO dates
    CASE WHEN order_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]' THEN order_date
         WHEN order_date GLOB '[0-9][0-9]/[0-9][0-9]/[0-9][0-9][0-9][0-9]' THEN substr(order_date,7,4)||'-'||substr(order_date,4,2)||'-'||substr(order_date,1,2)
         WHEN order_date GLOB '[0-9][0-9]-[A-Za-z][A-Za-z][A-Za-z]-[0-9][0-9][0-9][0-9]'
         THEN substr(order_date,8,4)||'-'||printf('%02d',(instr('JanFebMarAprMayJunJulAugSepOctNovDec',substr(order_date,4,3))+2)/3)||'-'||substr(order_date,1,2) END AS od_c,
    CASE WHEN delivery_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]' THEN delivery_date
         WHEN delivery_date GLOB '[0-9][0-9]/[0-9][0-9]/[0-9][0-9][0-9][0-9]' THEN substr(delivery_date,7,4)||'-'||substr(delivery_date,4,2)||'-'||substr(delivery_date,1,2)
         WHEN delivery_date GLOB '[0-9][0-9]-[A-Za-z][A-Za-z][A-Za-z]-[0-9][0-9][0-9][0-9]'
         THEN substr(delivery_date,8,4)||'-'||printf('%02d',(instr('JanFebMarAprMayJunJulAugSepOctNovDec',substr(delivery_date,4,3))+2)/3)||'-'||substr(delivery_date,1,2) END AS dd_c,
    -- phone digits only
    replace(replace(replace(replace(replace(phone,' ',''),'-',''),'(',''),')',''),'+','') AS ph_d
  FROM s1
)
SELECT row_id, order_id, customer_id,
  -- dates: must survive a round-trip through date() (catches 31/02, month 13, ...)
  CASE WHEN od_c IS NOT NULL AND date(od_c) = od_c THEN od_c END AS order_date,
  CASE WHEN dd_c IS NOT NULL AND date(dd_c) = dd_c THEN dd_c END AS delivery_date,
  order_date AS order_date_raw, delivery_date AS delivery_date_raw,
  -- names: trim, collapse spaces, Capitalise Each Word (two words in this data)
  CASE WHEN customer_name IS NULL THEN NULL ELSE
    upper(substr(trim(replace(replace(lower(customer_name),'  ',' '),'  ',' ')),1,1)) ||
    substr(trim(replace(replace(lower(customer_name),'  ',' '),'  ',' ')),2,
           instr(trim(replace(replace(lower(customer_name),'  ',' '),'  ',' ')),' ') - 1) ||
    upper(substr(trim(replace(replace(lower(customer_name),'  ',' '),'  ',' ')),
           instr(trim(replace(replace(lower(customer_name),'  ',' '),'  ',' ')),' ') + 1, 1)) ||
    substr(trim(replace(replace(lower(customer_name),'  ',' '),'  ',' ')),
           instr(trim(replace(replace(lower(customer_name),'  ',' '),'  ',' ')),' ') + 2)
  END AS customer_name,
  -- phone -> +258 8[2-7]xxxxxxx  (else NULL)
  CASE WHEN ph_d IS NULL OR ph_d GLOB '*[^0-9]*' THEN NULL
       WHEN length(ph_d)=12 AND ph_d LIKE '258%' THEN '+'||ph_d
       WHEN length(ph_d)=10 AND ph_d LIKE '0%'   THEN '+258'||substr(ph_d,2)
       WHEN length(ph_d)=9                      THEN '+258'||ph_d END AS phone_try,
  phone AS phone_raw,
  -- email: one @, no spaces, a dot after the @, not ending in a dot
  CASE WHEN email IS NULL THEN NULL
       WHEN email LIKE '% %' OR length(email)-length(replace(email,'@','')) <> 1 OR email NOT LIKE '%@%.%'
            OR email LIKE '%.' OR email LIKE '@%' OR email NOT LIKE '%.com' THEN NULL ELSE email END AS email,
  email AS email_present_raw,
  (SELECT city FROM map_city m WHERE m.raw_key = s1.city) AS city,
  city AS city_raw,
  (SELECT product FROM map_product m WHERE m.raw_key = s1.product) AS product,
  product AS product_raw,
  (SELECT payment_method FROM map_payment m WHERE m.raw_key = s1.payment_method) AS payment_method,
  payment_method AS payment_raw,
  (SELECT status FROM map_status m WHERE m.raw_key = s1.status) AS status,
  status AS status_raw,
  qty_raw, price_raw, disc_raw, total_raw,
  CASE WHEN qty_k  IS NOT NULL AND qty_k  NOT GLOB '*[^0-9-]*' AND qty_k  GLOB '*[0-9]*' THEN CAST(qty_k AS INTEGER) END AS qty_p,
  CASE WHEN price_n IS NOT NULL AND price_n NOT GLOB '*[^0-9.-]*' AND price_n GLOB '*[0-9]*' THEN CAST(price_n AS REAL) END AS price_p,
  CASE WHEN disc_n IS NOT NULL AND disc_n NOT GLOB '*[^0-9.-]*' AND disc_n GLOB '*[0-9]*'
       THEN CASE WHEN disc_n LIKE '%.%' AND CAST(disc_n AS REAL) <= 1 THEN CAST(disc_n AS REAL) * 100   -- 0.10 -> 10
                 ELSE CAST(disc_n AS REAL) END END AS disc_p,
  CASE WHEN total_n IS NOT NULL AND total_n NOT GLOB '*[^0-9.-]*' AND total_n GLOB '*[0-9]*' THEN CAST(total_n AS REAL) END AS total_p
FROM n AS s1;

-- ---------------------------------------------------------------- s3: business rules + recovery
-- Rules:  quantity 1-20 | unit price = catalogue price | discount 0-50 and a multiple of 5
--         total = quantity x unit_price x (1 - discount/100) | delivery between order date and +30 days
--         order date inside 2025 | category comes from the catalogue, never from the raw text
DROP TABLE IF EXISTS s3;
CREATE TABLE s3 AS
WITH a AS (
  SELECT s2.*, c.category AS cat_ref, c.unit_price_mzn AS price_ref,
         CASE WHEN qty_p BETWEEN 1 AND 20 THEN 1 ELSE 0 END AS qty_ok,
         CASE WHEN disc_p BETWEEN 0 AND 50 AND CAST(disc_p AS INTEGER) % 5 = 0 AND disc_p = CAST(disc_p AS INTEGER) THEN 1 ELSE 0 END AS disc_ok
  FROM s2 LEFT JOIN ref_catalogue c ON c.product = s2.product
), b AS (
  SELECT a.*,
    -- discount implied by the total, when quantity is trusted
    CASE WHEN qty_ok = 1 AND total_p IS NOT NULL AND price_ref IS NOT NULL
         THEN ROUND((1 - total_p / (qty_p * price_ref)) * 100 / 5.0) * 5 END AS disc_implied,
    -- quantity implied by the total, when discount is trusted
    CASE WHEN disc_ok = 1 AND total_p IS NOT NULL AND price_ref IS NOT NULL AND price_ref * (1 - disc_p/100.0) > 0
         THEN total_p / (price_ref * (1 - disc_p/100.0)) END AS qty_implied_raw
  FROM a
), c AS (
  SELECT b.*,
    CASE WHEN qty_implied_raw IS NOT NULL AND ABS(qty_implied_raw - ROUND(qty_implied_raw)) < 0.02
              AND ROUND(qty_implied_raw) BETWEEN 1 AND 20 THEN CAST(ROUND(qty_implied_raw) AS INTEGER) END AS qty_implied
  FROM b
)
SELECT c.*,
  CASE WHEN qty_ok = 1 THEN qty_p WHEN disc_ok = 1 THEN qty_implied END AS qty_final,
  CASE WHEN disc_ok = 1 THEN CAST(disc_p AS INTEGER)
       WHEN qty_ok = 1 AND disc_implied IN (0,5,10,15,20) THEN CAST(disc_implied AS INTEGER) END AS disc_final
FROM c;

-- ---------------------------------------------------------------- customer master
-- Every order carries a customer_id (never damaged), so a missing / invalid name, phone, e-mail
-- or city can be filled with the most frequent VALID value seen for that customer.
DROP TABLE IF EXISTS dim_customer;
CREATE TABLE dim_customer AS
WITH nm AS (SELECT customer_id, customer_name v, COUNT(*) n FROM s3 WHERE customer_name IS NOT NULL GROUP BY 1,2),
     ph AS (SELECT customer_id, phone_try v, COUNT(*) n FROM s3 WHERE phone_try GLOB '+2588[2-7][0-9][0-9][0-9][0-9][0-9][0-9][0-9]' GROUP BY 1,2),
     em AS (SELECT customer_id, email v, COUNT(*) n FROM s3 WHERE email IS NOT NULL GROUP BY 1,2),
     ct AS (SELECT customer_id, city v, COUNT(*) n FROM s3 WHERE city IS NOT NULL GROUP BY 1,2),
     top AS (
       SELECT 'name' k, customer_id, v FROM (SELECT *, ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY n DESC, v) r FROM nm) WHERE r=1 UNION ALL
       SELECT 'phone', customer_id, v FROM (SELECT *, ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY n DESC, v) r FROM ph) WHERE r=1 UNION ALL
       SELECT 'email', customer_id, v FROM (SELECT *, ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY n DESC, v) r FROM em) WHERE r=1 UNION ALL
       SELECT 'city',  customer_id, v FROM (SELECT *, ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY n DESC, v) r FROM ct) WHERE r=1)
SELECT d.customer_id,
  (SELECT v FROM top WHERE k='name'  AND top.customer_id=d.customer_id) AS customer_name,
  (SELECT v FROM top WHERE k='phone' AND top.customer_id=d.customer_id) AS phone,
  (SELECT v FROM top WHERE k='email' AND top.customer_id=d.customer_id) AS email,
  (SELECT v FROM top WHERE k='city'  AND top.customer_id=d.customer_id) AS city
FROM (SELECT DISTINCT customer_id FROM s3) d;

-- ---------------------------------------------------------------- final layers
DROP TABLE IF EXISTS s4;
CREATE TABLE s4 AS
SELECT s3.row_id, s3.order_id, s3.customer_id,
  s3.order_date,
  COALESCE(s3.customer_name, m.customer_name) AS customer_name,
  COALESCE(CASE WHEN s3.phone_try GLOB '+2588[2-7][0-9][0-9][0-9][0-9][0-9][0-9][0-9]' THEN s3.phone_try END, m.phone) AS phone,
  COALESCE(s3.email, m.email) AS email,
  COALESCE(s3.city, m.city) AS city,
  s3.product, s3.cat_ref AS category, s3.qty_final AS quantity, s3.price_ref AS unit_price, s3.disc_final AS discount,
  CASE WHEN s3.qty_final IS NOT NULL AND s3.disc_final IS NOT NULL AND s3.price_ref IS NOT NULL
       THEN ROUND(s3.qty_final * s3.price_ref * (1 - s3.disc_final / 100.0), 2) END AS total,
  COALESCE(s3.payment_method, 'Unknown') AS payment_method,
  COALESCE(s3.status, 'Unknown') AS status,
  CASE WHEN s3.delivery_date IS NOT NULL AND s3.order_date IS NOT NULL
        AND s3.delivery_date >= s3.order_date AND s3.delivery_date <= date(s3.order_date, '+30 day')
       THEN s3.delivery_date END AS delivery_date,
  s3.order_date IS NULL OR s3.order_date NOT BETWEEN '2025-01-01' AND '2025-12-31' AS bad_order_date
FROM s3 LEFT JOIN dim_customer m ON m.customer_id = s3.customer_id;

-- Rows that cannot be repaired safely go to quarantine (never silently dropped).
DROP TABLE IF EXISTS orders_quarantine;
CREATE TABLE orders_quarantine AS
SELECT s4.row_id, s4.order_id, s4.customer_id,
  CASE WHEN s4.bad_order_date = 1       THEN 'order_date missing, impossible or outside 2025'
       WHEN s4.product IS NULL          THEN 'product missing or unrecognised'
       WHEN s4.quantity IS NULL         THEN 'quantity invalid and cannot be recovered from total'
       WHEN s4.discount IS NULL         THEN 'discount invalid and cannot be recovered from total'
       WHEN s4.customer_name IS NULL OR s4.phone IS NULL OR s4.email IS NULL OR s4.city IS NULL
                                        THEN 'customer attribute missing and customer has no valid value elsewhere'
  END AS reason,
  r.order_date, r.product, r.quantity, r.unit_price, r.discount, r.total
FROM s4 JOIN stg_orders_raw r ON r.row_id = s4.row_id
WHERE s4.bad_order_date = 1 OR s4.product IS NULL OR s4.quantity IS NULL OR s4.discount IS NULL
   OR s4.customer_name IS NULL OR s4.phone IS NULL OR s4.email IS NULL OR s4.city IS NULL;

DROP TABLE IF EXISTS orders_clean;
CREATE TABLE orders_clean (
    order_id       TEXT PRIMARY KEY CHECK (order_id GLOB 'ORD-[0-9][0-9][0-9][0-9][0-9]'),
    order_date     TEXT NOT NULL CHECK (date(order_date) = order_date AND order_date BETWEEN '2025-01-01' AND '2025-12-31'),
    customer_id    TEXT NOT NULL,
    customer_name  TEXT NOT NULL,
    phone          TEXT NOT NULL CHECK (phone GLOB '+2588[2-7][0-9][0-9][0-9][0-9][0-9][0-9][0-9]'),
    email          TEXT NOT NULL CHECK (email LIKE '%_@_%.com' AND email NOT LIKE '% %'),
    city           TEXT NOT NULL,
    product        TEXT NOT NULL REFERENCES ref_catalogue(product),
    category       TEXT NOT NULL,
    quantity       INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 20),
    unit_price     REAL NOT NULL CHECK (unit_price > 0),
    discount       INTEGER NOT NULL CHECK (discount BETWEEN 0 AND 50),
    total          REAL NOT NULL CHECK (ABS(total - ROUND(quantity * unit_price * (1 - discount / 100.0), 2)) < 0.005),
    payment_method TEXT NOT NULL,
    status         TEXT NOT NULL,
    delivery_date  TEXT CHECK (delivery_date IS NULL OR (date(delivery_date) = delivery_date AND delivery_date >= order_date))
);
INSERT INTO orders_clean
SELECT order_id, order_date, customer_id, customer_name, phone, email, city, product, category,
       quantity, unit_price, discount, total, payment_method, status, delivery_date
FROM s4 WHERE row_id NOT IN (SELECT row_id FROM orders_quarantine);

-- ---------------------------------------------------------------- data-quality log (one row per fix)
DROP TABLE IF EXISTS dq_log;
CREATE TABLE dq_log (order_id TEXT, field TEXT, issue TEXT, action TEXT, in_clean INTEGER);
INSERT INTO dq_log
SELECT order_id, field, issue, action, order_id IN (SELECT order_id FROM orders_clean) FROM (
  SELECT s3.order_id, 'order_date' field,
         CASE WHEN s3.order_date_raw IS NULL THEN 'missing'
              WHEN s3.order_date IS NULL THEN 'impossible date'
              WHEN s3.order_date NOT BETWEEN '2025-01-01' AND '2025-12-31' THEN 'out of range'
              WHEN s3.order_date_raw NOT GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]' THEN 'mixed date format' END issue,
         CASE WHEN s3.order_date IS NULL OR s3.order_date NOT BETWEEN '2025-01-01' AND '2025-12-31' THEN 'quarantined'
              ELSE 'converted to ISO' END action
  FROM s3
  UNION ALL SELECT order_id, 'customer_name', 'missing', 'filled from customer master' FROM s3 WHERE customer_name IS NULL
  UNION ALL SELECT s3.order_id, 'customer_name', 'case / spacing variant', 'standardised to Title Case' FROM s3
     JOIN stg_orders_raw r USING (row_id) WHERE s3.customer_name IS NOT NULL AND r.customer_name <> s3.customer_name
  UNION ALL SELECT s3.order_id, 'email', 'upper-case variant', 'converted to lower case' FROM s3
     JOIN stg_orders_raw r USING (row_id) WHERE s3.email IS NOT NULL AND r.email <> s3.email
  UNION ALL SELECT order_id, 'phone', CASE WHEN phone_raw IS NULL THEN 'missing' ELSE 'invalid' END, 'filled from customer master'
     FROM s3 WHERE phone_try IS NULL OR phone_try NOT GLOB '+2588[2-7][0-9][0-9][0-9][0-9][0-9][0-9][0-9]'
  UNION ALL SELECT order_id, 'phone', 'mixed phone format', 'standardised to +258XXXXXXXXX' FROM s3
     WHERE phone_try GLOB '+2588[2-7][0-9][0-9][0-9][0-9][0-9][0-9][0-9]' AND phone_raw <> phone_try
  UNION ALL SELECT order_id, 'email', CASE WHEN email_present_raw IS NULL THEN 'missing' ELSE 'invalid' END, 'filled from customer master'
     FROM s3 WHERE email IS NULL
  UNION ALL SELECT order_id, 'city', CASE WHEN city_raw IS NULL THEN 'missing' ELSE 'typo / unknown spelling' END, 'filled from customer master'
     FROM s3 WHERE city IS NULL
  UNION ALL SELECT s3.order_id, 'city', 'case / spacing variant', 'mapped to canonical name' FROM s3
     JOIN stg_orders_raw r USING (row_id) WHERE s3.city IS NOT NULL AND r.city <> s3.city
  UNION ALL SELECT order_id, 'product', CASE WHEN product_raw IS NULL THEN 'missing' ELSE 'unknown spelling' END, 'quarantined' FROM s3 WHERE product IS NULL
  UNION ALL SELECT s3.order_id, 'product', 'typo / case / spacing variant', 'mapped to catalogue name' FROM s3
     JOIN stg_orders_raw r USING (row_id) WHERE s3.product IS NOT NULL AND r.product <> s3.product
  UNION ALL SELECT s3.order_id, 'category', 'does not match catalogue', 'taken from catalogue' FROM s3
     JOIN stg_orders_raw r USING (row_id) WHERE s3.cat_ref IS NOT NULL AND lower(trim(r.category)) <> lower(s3.cat_ref) AND lower(trim(r.category)) IN
       (SELECT lower(category) FROM ref_catalogue)
  UNION ALL SELECT s3.order_id, 'category', 'case variant', 'standardised from catalogue' FROM s3
     JOIN stg_orders_raw r USING (row_id) WHERE s3.cat_ref IS NOT NULL AND r.category = lower(s3.cat_ref) AND r.category <> s3.cat_ref
  UNION ALL SELECT order_id, 'quantity',
         CASE WHEN qty_raw IS NULL THEN 'missing' WHEN qty_p IS NULL THEN 'text value' WHEN qty_p <= 0 THEN 'zero or negative' ELSE 'outlier' END,
         CASE WHEN qty_final IS NOT NULL THEN 'recovered from total / discount / price' ELSE 'quarantined' END
     FROM s3 WHERE qty_ok = 0
  UNION ALL SELECT order_id, 'quantity', 'text value', 'converted to number' FROM s3
     WHERE qty_ok = 1 AND qty_raw NOT GLOB '[0-9]' AND qty_raw NOT GLOB '[0-9][0-9]'
  UNION ALL SELECT order_id, 'unit_price', CASE WHEN price_raw IS NULL THEN 'missing' WHEN price_p IS NULL THEN 'invalid'
         WHEN price_p <= 0 THEN 'zero or negative' ELSE 'differs from catalogue (x10 slip)' END, 'taken from catalogue'
     FROM s3 WHERE price_ref IS NOT NULL AND (price_p IS NULL OR ABS(price_p - price_ref) > 0.005)
  UNION ALL SELECT order_id, 'unit_price', 'currency symbols / mixed separators', 'parsed to number' FROM s3
     WHERE price_p IS NOT NULL AND ABS(price_p - COALESCE(price_ref, -1)) <= 0.005 AND price_raw NOT GLOB '[0-9]*' OR
           (price_p IS NOT NULL AND ABS(price_p - COALESCE(price_ref, -1)) <= 0.005 AND (price_raw LIKE '%,%' OR price_raw LIKE '%MZN%'))
  UNION ALL SELECT order_id, 'discount', CASE WHEN disc_raw IS NULL THEN 'missing' ELSE 'out of range' END,
         CASE WHEN disc_final IS NOT NULL THEN 'recovered from total' ELSE 'quarantined' END
     FROM s3 WHERE disc_ok = 0
  UNION ALL SELECT order_id, 'discount', 'percent sign / fraction format', 'converted to whole percent' FROM s3
     WHERE disc_ok = 1 AND (disc_raw LIKE '%\%%' ESCAPE '\' OR disc_raw LIKE '%.%')
  UNION ALL SELECT order_id, 'total', CASE WHEN total_raw IS NULL THEN 'missing' ELSE 'does not equal qty x price x (1-disc)' END, 'recomputed'
     FROM s3 JOIN s4 USING (order_id)
     WHERE s4.total IS NOT NULL AND (s3.total_p IS NULL OR ABS(s3.total_p - s4.total) > 0.01) AND s3.qty_ok = 1 AND s3.disc_ok = 1 AND ABS(COALESCE(s3.price_p,-1) - s3.price_ref) <= 0.005
  UNION ALL SELECT order_id, 'total', 'currency symbols / mixed separators', 'parsed to number' FROM s3
     WHERE total_p IS NOT NULL AND (total_raw LIKE '%,%' OR total_raw LIKE '%MZN%' OR total_raw LIKE 'MT%')
  UNION ALL SELECT order_id, 'payment_method', CASE WHEN payment_raw IS NULL THEN 'missing' ELSE 'unknown spelling' END, 'set to Unknown' FROM s3 WHERE payment_method IS NULL
  UNION ALL SELECT s3.order_id, 'payment_method', 'spelling / case variant', 'mapped to canonical name' FROM s3
     JOIN stg_orders_raw r USING (row_id) WHERE s3.payment_method IS NOT NULL AND r.payment_method <> s3.payment_method
  UNION ALL SELECT order_id, 'status', CASE WHEN status_raw IS NULL THEN 'missing' ELSE 'unknown spelling' END, 'set to Unknown' FROM s3 WHERE status IS NULL
  UNION ALL SELECT s3.order_id, 'status', 'spelling / language / case variant', 'mapped to canonical name' FROM s3
     JOIN stg_orders_raw r USING (row_id) WHERE s3.status IS NOT NULL AND r.status <> s3.status
  UNION ALL SELECT order_id, 'delivery_date', 'before order date or >30 days later', 'set to NULL' FROM s3 JOIN s4 USING (order_id)
     WHERE s3.delivery_date IS NOT NULL AND s4.delivery_date IS NULL AND s3.order_date IS NOT NULL
  UNION ALL SELECT order_id, 'delivery_date', 'mixed date format', 'converted to ISO' FROM s3
     WHERE delivery_date IS NOT NULL AND delivery_date_raw NOT GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'
  UNION ALL SELECT s3.order_id, 'delivery_date', 'missing for delivered / returned order', 'left empty and flagged' FROM s3 JOIN s4 USING (order_id)
     JOIN stg_orders_raw r ON r.row_id = s3.row_id
     WHERE s4.status IN ('Delivered','Returned') AND s4.delivery_date IS NULL AND s3.delivery_date_raw IS NULL AND r.delivery_date NOT IN ('N/A','-','null')
  UNION ALL SELECT s3.order_id, 'delivery_date', 'placeholder (N/A, -, null) for undelivered order', 'set to NULL' FROM s3
     JOIN stg_orders_raw r USING (row_id) WHERE r.delivery_date IN ('N/A','-','null')
)
WHERE issue IS NOT NULL;
