-- =====================================================================
-- 01_profile.sql : profiling the RAW export (before any cleaning)
-- Every query is tagged "-- name:" so scripts/run_pipeline.py can export it.
-- =====================================================================

-- name: p01_row_counts
SELECT COUNT(*)                         AS raw_rows,
       COUNT(DISTINCT TRIM(order_id))   AS distinct_order_ids,
       COUNT(*) - COUNT(DISTINCT TRIM(order_id)) AS surplus_rows
FROM stg_orders_raw;

-- name: p02_missing_by_column
-- Missing = empty string or a placeholder token (N/A, null, -, unknown)
WITH m AS (
  SELECT 'order_date' col, SUM(lower(trim(order_date)) IN ('','n/a','null','-','unknown')) n FROM stg_orders_raw UNION ALL
  SELECT 'customer_name', SUM(lower(trim(customer_name)) IN ('','n/a','null','-','unknown')) FROM stg_orders_raw UNION ALL
  SELECT 'phone',         SUM(lower(trim(phone)) IN ('','n/a','null','-','unknown')) FROM stg_orders_raw UNION ALL
  SELECT 'email',         SUM(lower(trim(email)) IN ('','n/a','null','-','unknown')) FROM stg_orders_raw UNION ALL
  SELECT 'city',          SUM(lower(trim(city)) IN ('','n/a','null','-','unknown')) FROM stg_orders_raw UNION ALL
  SELECT 'product',       SUM(lower(trim(product)) IN ('','n/a','null','-','unknown')) FROM stg_orders_raw UNION ALL
  SELECT 'quantity',      SUM(lower(trim(quantity)) IN ('','n/a','null','-','unknown')) FROM stg_orders_raw UNION ALL
  SELECT 'unit_price',    SUM(lower(trim(unit_price)) IN ('','n/a','null','-','unknown')) FROM stg_orders_raw UNION ALL
  SELECT 'discount',      SUM(lower(trim(discount)) IN ('','n/a','null','-','unknown')) FROM stg_orders_raw UNION ALL
  SELECT 'total',         SUM(lower(trim(total)) IN ('','n/a','null','-','unknown')) FROM stg_orders_raw UNION ALL
  SELECT 'payment_method',SUM(lower(trim(payment_method)) IN ('','n/a','null','-','unknown')) FROM stg_orders_raw UNION ALL
  SELECT 'status',        SUM(lower(trim(status)) IN ('','n/a','null','-','unknown')) FROM stg_orders_raw
)
SELECT col AS column_name, n AS missing_rows, ROUND(100.0 * n / (SELECT COUNT(*) FROM stg_orders_raw), 2) AS missing_pct
FROM m ORDER BY n DESC;

-- name: p03_order_date_formats
SELECT CASE
         WHEN order_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'       THEN 'YYYY-MM-DD'
         WHEN order_date GLOB '[0-9][0-9]/[0-9][0-9]/[0-9][0-9][0-9][0-9]'       THEN 'DD/MM/YYYY'
         WHEN order_date GLOB '[0-9][0-9]-[A-Za-z][A-Za-z][A-Za-z]-[0-9][0-9][0-9][0-9]' THEN 'DD-Mon-YYYY'
         WHEN lower(trim(order_date)) IN ('','n/a','null','-','unknown')         THEN 'missing'
         ELSE 'other' END AS date_format,
       COUNT(*) AS rows_n
FROM stg_orders_raw GROUP BY 1 ORDER BY 2 DESC;

-- name: p04_numeric_formats_unit_price
SELECT CASE
         WHEN unit_price GLOB 'MT *'                       THEN 'MT prefix'
         WHEN unit_price LIKE '%MZN'                       THEN 'MZN suffix'
         WHEN unit_price LIKE '%,%' AND unit_price LIKE '%.%' AND instr(unit_price, ',') > instr(unit_price, '.') THEN 'European 1.500,00'
         WHEN unit_price LIKE '%,%' AND unit_price LIKE '%.%' THEN 'Thousands comma 1,500.00'
         WHEN unit_price LIKE '%,%'                        THEN 'Decimal comma 1500,00'
         WHEN unit_price GLOB '*.[0-9][0-9]'               THEN 'Plain with decimals'
         WHEN unit_price GLOB '[0-9]*'                     THEN 'Plain integer'
         WHEN lower(trim(unit_price)) IN ('','n/a','null','-','unknown') THEN 'missing'
         ELSE 'other' END AS number_format,
       COUNT(*) AS rows_n
FROM stg_orders_raw GROUP BY 1 ORDER BY 2 DESC;

-- name: p05_distinct_spellings
-- How many different spellings exist for values that should have a small, fixed set?
SELECT 'city' AS column_name, COUNT(DISTINCT city) AS distinct_raw_values, 10 AS expected_values FROM stg_orders_raw UNION ALL
SELECT 'product', COUNT(DISTINCT product), 20 FROM stg_orders_raw UNION ALL
SELECT 'category', COUNT(DISTINCT category), 3 FROM stg_orders_raw UNION ALL
SELECT 'payment_method', COUNT(DISTINCT payment_method), 4 FROM stg_orders_raw UNION ALL
SELECT 'status', COUNT(DISTINCT status), 5 FROM stg_orders_raw;

-- name: p06_payment_spellings
SELECT payment_method AS raw_value, COUNT(*) AS rows_n FROM stg_orders_raw GROUP BY 1 ORDER BY 2 DESC;

-- name: p07_quantity_profile
SELECT CASE
         WHEN quantity GLOB '[1-9]' OR quantity GLOB '1[0-9]' OR quantity = '20' THEN 'plausible 1-20'
         WHEN quantity GLOB '-*' OR quantity = '0'                       THEN 'zero or negative'
         WHEN quantity GLOB '[0-9][0-9]*'                                THEN 'outlier (>=21)'
         WHEN lower(trim(quantity)) IN ('','n/a','null','-','unknown')   THEN 'missing'
         ELSE 'text ("2 units", "two")' END AS quantity_class,
       COUNT(*) AS rows_n
FROM stg_orders_raw GROUP BY 1 ORDER BY 2 DESC;

-- name: p08_quantity_extremes
SELECT quantity AS raw_quantity, COUNT(*) AS rows_n
FROM stg_orders_raw
WHERE quantity GLOB '[0-9][0-9][0-9]*' OR quantity GLOB '-*' OR quantity = '0'
GROUP BY 1 ORDER BY CAST(quantity AS INTEGER);

-- name: p09_phone_length_profile
-- Digits only: a valid Mozambican mobile is +258 8[2-7]xxxxxxx
SELECT LENGTH(replace(replace(replace(replace(replace(phone,' ',''),'-',''),'(',''),')',''),'+','')) AS digits_count,
       COUNT(*) AS rows_n
FROM stg_orders_raw GROUP BY 1 ORDER BY 2 DESC;

-- name: p10_exact_duplicate_rows
SELECT COUNT(*) AS rows_that_are_exact_copies
FROM (SELECT 1 FROM stg_orders_raw
      GROUP BY order_id, order_date, customer_id, customer_name, phone, email, city, product, category,
               quantity, unit_price, discount, total, payment_method, status, delivery_date
      HAVING COUNT(*) > 1);

-- name: p11_duplicate_ids_with_different_text
-- Same order_id but the rows are not byte-identical => "near" duplicates (case / format differences)
SELECT COUNT(*) AS order_ids_with_near_duplicates
FROM (SELECT order_id FROM stg_orders_raw GROUP BY order_id
      HAVING COUNT(*) > 1 AND COUNT(DISTINCT customer_name || order_date || city) > 1);

-- name: p12_total_vs_components_raw
-- Rows where total is numeric-plain and disagrees with qty * price * (1 - discount%)  (quick screen only)
SELECT COUNT(*) AS plain_rows_checked,
       SUM(ABS(CAST(total AS REAL) - CAST(quantity AS REAL) * CAST(unit_price AS REAL) * (1 - CAST(discount AS REAL)/100.0)) > 0.01) AS mismatching
FROM stg_orders_raw
WHERE total GLOB '[0-9]*.[0-9][0-9]' AND quantity GLOB '[1-9]' AND unit_price GLOB '[0-9]*'
  AND unit_price NOT LIKE '%,%' AND unit_price NOT LIKE '%.%' AND discount GLOB '[0-9]' || '*'
  AND discount NOT LIKE '%.%' AND discount NOT LIKE '%\%%' ESCAPE '\';
