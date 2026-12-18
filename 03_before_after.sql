-- =====================================================================
-- 03_before_after.sql : measuring what the cleaning changed
-- Run after 02_clean_pipeline.sql (scripts/run_pipeline.py does both).
-- =====================================================================

-- name: m01_pipeline_funnel
SELECT 1 AS step, 'Rows in raw export' AS stage, COUNT(*) AS rows_n FROM stg_orders_raw UNION ALL
SELECT 2, 'After removing duplicate order_ids', COUNT(*) FROM s0_dedup UNION ALL
SELECT 3, 'Quarantined (cannot be repaired safely)', COUNT(*) FROM orders_quarantine UNION ALL
SELECT 4, 'Clean orders delivered to analysis', COUNT(*) FROM orders_clean;

-- name: m02_duplicates_by_type
SELECT duplicate_type, COUNT(*) AS rows_removed FROM dup_log GROUP BY 1 ORDER BY 2 DESC;

-- name: m03_issues_by_field
SELECT field, COUNT(*) AS issues_fixed, COUNT(DISTINCT order_id) AS orders_affected FROM dq_log GROUP BY 1 ORDER BY 2 DESC;

-- name: m04_issues_by_type
SELECT field, issue, action, COUNT(*) AS cases FROM dq_log GROUP BY 1,2,3 ORDER BY 4 DESC;

-- name: m05_completeness_before_after
-- Before = unique orders in the raw export; after = orders_clean. "Missing" = NULL or placeholder token.
WITH b AS (
  SELECT 'order_date' f, SUM(lower(trim(order_date)) IN ('','n/a','null','-','unknown')) n FROM s0_dedup UNION ALL
  SELECT 'customer_name', SUM(lower(trim(customer_name)) IN ('','n/a','null','-','unknown')) FROM s0_dedup UNION ALL
  SELECT 'phone', SUM(lower(trim(phone)) IN ('','n/a','null','-','unknown')) FROM s0_dedup UNION ALL
  SELECT 'email', SUM(lower(trim(email)) IN ('','n/a','null','-','unknown')) FROM s0_dedup UNION ALL
  SELECT 'city', SUM(lower(trim(city)) IN ('','n/a','null','-','unknown')) FROM s0_dedup UNION ALL
  SELECT 'product', SUM(lower(trim(product)) IN ('','n/a','null','-','unknown')) FROM s0_dedup UNION ALL
  SELECT 'quantity', SUM(lower(trim(quantity)) IN ('','n/a','null','-','unknown')) FROM s0_dedup UNION ALL
  SELECT 'unit_price', SUM(lower(trim(unit_price)) IN ('','n/a','null','-','unknown')) FROM s0_dedup UNION ALL
  SELECT 'discount', SUM(lower(trim(discount)) IN ('','n/a','null','-','unknown')) FROM s0_dedup UNION ALL
  SELECT 'total', SUM(lower(trim(total)) IN ('','n/a','null','-','unknown')) FROM s0_dedup UNION ALL
  SELECT 'payment_method', SUM(lower(trim(payment_method)) IN ('','n/a','null','-','unknown')) FROM s0_dedup UNION ALL
  SELECT 'status', SUM(lower(trim(status)) IN ('','n/a','null','-','unknown')) FROM s0_dedup),
a AS (
  SELECT 'order_date' f, SUM(order_date IS NULL) n FROM orders_clean UNION ALL
  SELECT 'customer_name', SUM(customer_name IS NULL) FROM orders_clean UNION ALL
  SELECT 'phone', SUM(phone IS NULL) FROM orders_clean UNION ALL
  SELECT 'email', SUM(email IS NULL) FROM orders_clean UNION ALL
  SELECT 'city', SUM(city IS NULL) FROM orders_clean UNION ALL
  SELECT 'product', SUM(product IS NULL) FROM orders_clean UNION ALL
  SELECT 'quantity', SUM(quantity IS NULL) FROM orders_clean UNION ALL
  SELECT 'unit_price', SUM(unit_price IS NULL) FROM orders_clean UNION ALL
  SELECT 'discount', SUM(discount IS NULL) FROM orders_clean UNION ALL
  SELECT 'total', SUM(total IS NULL) FROM orders_clean UNION ALL
  SELECT 'payment_method', SUM(payment_method IN ('Unknown')) FROM orders_clean UNION ALL
  SELECT 'status', SUM(status IN ('Unknown')) FROM orders_clean)
SELECT b.f AS column_name, (SELECT COUNT(*) FROM s0_dedup) AS rows_before, b.n AS missing_before,
       (SELECT COUNT(*) FROM orders_clean) AS rows_after, a.n AS missing_after
FROM b JOIN a USING (f);

-- name: m06_distinct_values_before_after
SELECT 'city' AS column_name, (SELECT COUNT(DISTINCT city) FROM s0_dedup) AS distinct_before, (SELECT COUNT(DISTINCT city) FROM orders_clean) AS distinct_after UNION ALL
SELECT 'product', (SELECT COUNT(DISTINCT product) FROM s0_dedup), (SELECT COUNT(DISTINCT product) FROM orders_clean) UNION ALL
SELECT 'category', (SELECT COUNT(DISTINCT category) FROM s0_dedup), (SELECT COUNT(DISTINCT category) FROM orders_clean) UNION ALL
SELECT 'payment_method', (SELECT COUNT(DISTINCT payment_method) FROM s0_dedup), (SELECT COUNT(DISTINCT payment_method) FROM orders_clean) UNION ALL
SELECT 'status', (SELECT COUNT(DISTINCT status) FROM s0_dedup), (SELECT COUNT(DISTINCT status) FROM orders_clean) UNION ALL
SELECT 'order_date (formats)', 3, 1 UNION ALL
SELECT 'unit_price (formats)', 7, 1;

-- name: m07_validation_rules
-- Rule violations counted on the unique raw orders (text rules) vs on orders_clean (typed rules).
SELECT 'V01 order_date is a real calendar date in 2025' AS rule,
  (SELECT COUNT(*) FROM s2 WHERE order_date IS NULL OR order_date NOT BETWEEN '2025-01-01' AND '2025-12-31') AS violations_before,
  (SELECT COUNT(*) FROM orders_clean WHERE date(order_date) IS NOT order_date OR order_date NOT BETWEEN '2025-01-01' AND '2025-12-31') AS violations_after
UNION ALL SELECT 'V02 order_date stored in one format (YYYY-MM-DD)',
  (SELECT COUNT(*) FROM s0_dedup WHERE order_date NOT GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  (SELECT COUNT(*) FROM orders_clean WHERE order_date NOT GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]')
UNION ALL SELECT 'V03 phone is +258 8[2-7]xxxxxxx',
  (SELECT COUNT(*) FROM s0_dedup WHERE phone NOT GLOB '+2588[2-7][0-9][0-9][0-9][0-9][0-9][0-9][0-9]' OR phone IS NULL),
  (SELECT COUNT(*) FROM orders_clean WHERE phone NOT GLOB '+2588[2-7][0-9][0-9][0-9][0-9][0-9][0-9][0-9]')
UNION ALL SELECT 'V04 e-mail is lower-case, has one @ and no spaces',
  (SELECT COUNT(*) FROM s0_dedup WHERE email IS NULL OR email <> lower(email) OR email LIKE '% %' OR length(email)-length(replace(email,'@','')) <> 1 OR email NOT LIKE '%@%.com'),
  (SELECT COUNT(*) FROM orders_clean WHERE email <> lower(email) OR email LIKE '% %' OR length(email)-length(replace(email,'@','')) <> 1 OR email NOT LIKE '%@%.com')
UNION ALL SELECT 'V05 city belongs to the list of 10 official cities',
  (SELECT COUNT(*) FROM s0_dedup WHERE city NOT IN (SELECT DISTINCT city FROM map_city WHERE raw_key = lower(city) AND city = (SELECT city FROM map_city m2 WHERE m2.raw_key = lower(s0_dedup.city) ) ) OR city IS NULL),
  (SELECT COUNT(*) FROM orders_clean WHERE city NOT IN (SELECT DISTINCT city FROM map_city))
UNION ALL SELECT 'V06 product exists in catalogue (exact spelling)',
  (SELECT COUNT(*) FROM s0_dedup WHERE product NOT IN (SELECT product FROM ref_catalogue) OR product IS NULL),
  (SELECT COUNT(*) FROM orders_clean WHERE product NOT IN (SELECT product FROM ref_catalogue))
UNION ALL SELECT 'V07 category agrees with catalogue',
  (SELECT COUNT(*) FROM s0_dedup d LEFT JOIN ref_catalogue c ON lower(trim(c.product)) = lower(trim(d.product)) WHERE c.category IS NOT NULL AND d.category <> c.category),
  (SELECT COUNT(*) FROM orders_clean o JOIN ref_catalogue c USING (product) WHERE o.category <> c.category)
UNION ALL SELECT 'V08 quantity is an integer between 1 and 20',
  (SELECT COUNT(*) FROM s2 WHERE qty_p IS NULL OR qty_p NOT BETWEEN 1 AND 20 OR qty_raw NOT GLOB '[0-9]*' OR qty_raw LIKE '%[^0-9]%'),
  (SELECT COUNT(*) FROM orders_clean WHERE quantity NOT BETWEEN 1 AND 20)
UNION ALL SELECT 'V09 unit price equals the catalogue price',
  (SELECT COUNT(*) FROM s3 WHERE price_p IS NULL OR ABS(price_p - price_ref) > 0.005),
  (SELECT COUNT(*) FROM orders_clean o JOIN ref_catalogue c USING (product) WHERE ABS(o.unit_price - c.unit_price_mzn) > 0.005)
UNION ALL SELECT 'V10 discount between 0 and 50, multiple of 5',
  (SELECT COUNT(*) FROM s3 WHERE disc_ok = 0),
  (SELECT COUNT(*) FROM orders_clean WHERE discount NOT BETWEEN 0 AND 50 OR discount % 5 <> 0)
UNION ALL SELECT 'V11 total = quantity x price x (1 - discount)',
  (SELECT COUNT(*) FROM s3 WHERE total_p IS NULL OR qty_final IS NULL OR disc_final IS NULL OR ABS(total_p - ROUND(qty_final*price_ref*(1-disc_final/100.0),2)) > 0.01),
  (SELECT COUNT(*) FROM orders_clean WHERE ABS(total - ROUND(quantity*unit_price*(1-discount/100.0),2)) > 0.005)
UNION ALL SELECT 'V12 delivery date is on/after order date (and within 30 days)',
  (SELECT COUNT(*) FROM s2 WHERE delivery_date IS NOT NULL AND order_date IS NOT NULL AND (delivery_date < order_date OR delivery_date > date(order_date,'+30 day'))),
  (SELECT COUNT(*) FROM orders_clean WHERE delivery_date IS NOT NULL AND (delivery_date < order_date OR delivery_date > date(order_date,'+30 day')))
UNION ALL SELECT 'V13 order_id is unique',
  (SELECT COUNT(*) - COUNT(DISTINCT TRIM(order_id)) FROM stg_orders_raw),
  (SELECT COUNT(*) - COUNT(DISTINCT order_id) FROM orders_clean)
UNION ALL SELECT 'V14 payment method and status use the standard lists',
  (SELECT COUNT(*) FROM s0_dedup WHERE payment_method NOT IN (SELECT DISTINCT payment_method FROM map_payment) OR status NOT IN (SELECT DISTINCT status FROM map_status)),
  (SELECT COUNT(*) FROM orders_clean WHERE payment_method NOT IN ('Cash on Delivery','Mobile Money','Card','Bank Transfer','Unknown') OR status NOT IN ('Delivered','Shipped','Pending','Cancelled','Returned','Unknown'));

-- name: m08_impact_on_business_numbers
-- What a careless analyst would report from the raw file vs the clean table vs the truth (answer key)
SELECT 'Orders counted' AS metric,
       (SELECT COUNT(*) FROM stg_orders_raw) AS raw_naive,
       (SELECT COUNT(*) FROM orders_clean) AS clean_table,
       (SELECT COUNT(*) FROM truth) AS ground_truth
UNION ALL SELECT 'Distinct cities (should be 10)',
       (SELECT COUNT(DISTINCT city) FROM stg_orders_raw), (SELECT COUNT(DISTINCT city) FROM orders_clean), (SELECT COUNT(DISTINCT city) FROM truth)
UNION ALL SELECT 'Distinct products (should be 20)',
       (SELECT COUNT(DISTINCT product) FROM stg_orders_raw), (SELECT COUNT(DISTINCT product) FROM orders_clean), (SELECT COUNT(DISTINCT product) FROM truth)
UNION ALL SELECT 'Total revenue, MZN (SUM of total)',
       (SELECT ROUND(SUM(CAST(total AS REAL)),0) FROM stg_orders_raw), (SELECT ROUND(SUM(total),0) FROM orders_clean), (SELECT ROUND(SUM(CAST(total AS REAL)),0) FROM truth)
UNION ALL SELECT 'Delivered orders (status = Delivered)',
       (SELECT COUNT(*) FROM stg_orders_raw WHERE status = 'Delivered'), (SELECT COUNT(*) FROM orders_clean WHERE status = 'Delivered'), (SELECT COUNT(*) FROM truth WHERE status = 'Delivered')
UNION ALL SELECT 'Orders paid by Mobile Money',
       (SELECT COUNT(*) FROM stg_orders_raw WHERE payment_method = 'Mobile Money'), (SELECT COUNT(*) FROM orders_clean WHERE payment_method = 'Mobile Money'), (SELECT COUNT(*) FROM truth WHERE payment_method = 'Mobile Money')
UNION ALL SELECT 'Orders placed in March 2025 (date text starts 2025-03)',
       (SELECT COUNT(*) FROM stg_orders_raw WHERE order_date LIKE '2025-03%'), (SELECT COUNT(*) FROM orders_clean WHERE order_date LIKE '2025-03%'), (SELECT COUNT(*) FROM truth WHERE order_date LIKE '2025-03%');

-- name: m09_revenue_by_city_naive_vs_clean
SELECT city AS city_label_in_raw, COUNT(*) AS rows_n FROM stg_orders_raw GROUP BY city ORDER BY rows_n DESC;

-- name: m10_clean_revenue_by_city
SELECT city, COUNT(*) AS orders, ROUND(SUM(total),0) AS revenue_mzn FROM orders_clean GROUP BY city ORDER BY revenue_mzn DESC;

-- name: m11_clean_revenue_by_category
SELECT category, COUNT(*) AS orders, ROUND(SUM(total),0) AS revenue_mzn FROM orders_clean GROUP BY category ORDER BY revenue_mzn DESC;

-- name: m12_clean_monthly_revenue
SELECT substr(order_date,1,7) AS month, COUNT(*) AS orders, ROUND(SUM(total),0) AS revenue_mzn FROM orders_clean GROUP BY 1 ORDER BY 1;

-- name: m13_detection_vs_injection_log
-- Error detection check: for each injected error type, how many orders did the pipeline log an issue for in that field?
SELECT i.field, i.error_type, COUNT(DISTINCT i.order_id) AS injected_orders,
       COUNT(DISTINCT CASE WHEN d.order_id IS NOT NULL THEN i.order_id END) AS orders_with_logged_issue
FROM injection_log i
LEFT JOIN dq_log d ON d.order_id = i.order_id AND d.field = i.field
WHERE i.field <> 'ALL' AND i.order_id IN (SELECT order_id FROM s0_dedup)
GROUP BY 1,2 ORDER BY 1,2;
