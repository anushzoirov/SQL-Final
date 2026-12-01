-- =====================================================================
-- admin_queries.sql — every query behind the admin panel.
--
-- The server reads THIS file and runs these exact queries
-- (server/lib/queries.js), so what you read here is what the app runs.
-- Each query starts with "-- name: <name>" and a line naming the SQL
-- topics it shows. $1, $2, … are parameters filled in by the server
-- (never pasted into the text, so no SQL injection is possible).
-- A parameter that is NULL means "no filter".
-- =====================================================================


-- =====================================================================
-- 1. Overview page
-- =====================================================================

-- name: kpis
-- topics: aggregate functions (COUNT, SUM, AVG), COUNT(DISTINCT), subqueries in SELECT
SELECT
  (SELECT COUNT(*) FROM users WHERE role = 'investor')                     AS investors,
  (SELECT COUNT(*) FROM users WHERE role = 'business')                     AS businesses,
  (SELECT COUNT(*) FROM companies)                                         AS companies,
  (SELECT COUNT(*) FROM funding_rounds WHERE status = 'under_review')      AS pending_reviews,
  (SELECT COUNT(*) FROM company_cards WHERE status = 'raising')            AS raising_now,
  (SELECT COUNT(*) FROM paid_investments)                                  AS paid_investments,
  (SELECT COUNT(DISTINCT investor_id) FROM paid_investments)               AS active_investors,
  (SELECT COUNT(DISTINCT company_id) FROM paid_investments)                AS companies_with_money,
  (SELECT COALESCE(SUM(amount), 0) FROM paid_investments)                  AS gross_invested,
  (SELECT COALESCE(SUM(fee_amount), 0) FROM paid_investments)              AS platform_revenue,
  (SELECT ROUND(AVG(amount)) FROM paid_investments)                        AS average_ticket,
  (SELECT COALESCE(SUM(fee_amount), 0) FROM paid_investments
    WHERE paid_at >= date_trunc('month', now()) - INTERVAL '1 month'
      AND paid_at <  date_trunc('month', now()))                           AS revenue_last_month,
  (SELECT COALESCE(SUM(fee_amount), 0) FROM paid_investments
    WHERE paid_at >= date_trunc('month', now()) - INTERVAL '2 months'
      AND paid_at <  date_trunc('month', now()) - INTERVAL '1 month')      AS revenue_month_before;

-- name: revenue_by_month
-- topics: view with GROUP BY, ORDER BY
SELECT month, payments, gross_amount, fee_revenue, paid_to_businesses
FROM platform_revenue
ORDER BY month;

-- name: revenue_by_industry
-- topics: INNER JOIN of three tables, GROUP BY, aggregate functions, ORDER BY
SELECT ind.name_en          AS industry,
       COUNT(*)             AS payments,
       SUM(pi.amount)       AS gross_amount,
       SUM(pi.fee_amount)   AS fee_revenue
FROM paid_investments pi
JOIN companies c    ON c.id = pi.company_id
JOIN industries ind ON ind.code = c.industry
GROUP BY ind.name_en
ORDER BY fee_revenue DESC;

-- name: invested_by_region
-- topics: LEFT OUTER JOIN (regions with no money still appear, with 0), GROUP BY, COALESCE
SELECT rg.name_en                          AS region,
       COUNT(DISTINCT c.id)                AS companies,
       COALESCE(SUM(pi.amount), 0)         AS gross_amount
FROM regions rg
LEFT JOIN cities ci            ON ci.region_id = rg.id
LEFT JOIN companies c          ON c.city_id = ci.id
LEFT JOIN paid_investments pi  ON pi.company_id = c.id
GROUP BY rg.name_en
ORDER BY gross_amount DESC;

-- name: payment_methods
-- topics: LEFT JOIN, GROUP BY, CASE inside SUM, calculated percentage
SELECT pm.name                                                    AS method,
       COUNT(p.id)                                                AS attempts,
       SUM(CASE WHEN p.status = 'success' THEN 1 ELSE 0 END)      AS successful,
       ROUND(100.0 * SUM(CASE WHEN p.status = 'success' THEN 1 ELSE 0 END) / NULLIF(COUNT(p.id), 0), 1) AS success_rate
FROM payment_methods pm
LEFT JOIN payments p ON p.method = pm.code
GROUP BY pm.name
ORDER BY attempts DESC;

-- name: rounds_by_status
-- topics: LEFT JOIN from a lookup table, GROUP BY (statuses with no rounds show 0)
SELECT rs.code AS status, rs.name, COUNT(r.id) AS rounds
FROM round_statuses rs
LEFT JOIN funding_rounds r ON r.status = rs.code
GROUP BY rs.code, rs.name
ORDER BY rounds DESC;


-- =====================================================================
-- 2. Live investments
-- =====================================================================

-- name: live_investments
-- params: $1 payment status or NULL, $2 limit
-- topics: JOIN of five tables, correlated subquery (the latest payment attempt), ORDER BY, LIMIT
SELECT i.id, i.created_at, i.amount,
       u.id AS investor_id, u.first_name || ' ' || u.last_name AS investor,
       c.id AS company_id, c.name AS company,
       lp.status AS payment_status, lp.method, lp.reference,
       CASE WHEN lp.status = 'success' THEN ROUND(i.amount * lp.fee_rate, 2) END AS fee
FROM investments i
JOIN users u          ON u.id = i.investor_id
JOIN funding_rounds r ON r.id = i.round_id
JOIN companies c      ON c.id = r.company_id
JOIN payments lp      ON lp.id = (SELECT p.id FROM payments p
                                  WHERE p.investment_id = i.id
                                  ORDER BY p.created_at DESC, p.id DESC
                                  LIMIT 1)
WHERE ($1::text IS NULL OR lp.status = $1)
ORDER BY i.created_at DESC
LIMIT $2;


-- =====================================================================
-- 3. Funding rounds: list, details, review
-- =====================================================================

-- name: rounds_list
-- params: $1 status or NULL, $2 company name search or NULL, $3 limit, $4 offset
-- topics: view + JOINs, LEFT JOIN (reviewer may be empty), ILIKE search, ORDER BY, LIMIT/OFFSET (paging)
SELECT rp.round_id, rp.round_number, rp.status, rp.display_status, rp.stage,
       rp.funding_goal, rp.valuation, rp.raised, rp.progress_pct, rp.investor_count,
       rp.created_at, rp.opens_at, rp.closes_at,
       c.id AS company_id, c.name AS company, ind.name_en AS industry, ci.name_en AS city,
       o.first_name || ' ' || o.last_name   AS owner,
       rev.first_name || ' ' || rev.last_name AS reviewer
FROM round_progress rp
JOIN companies c    ON c.id = rp.company_id
JOIN industries ind ON ind.code = c.industry
JOIN cities ci      ON ci.id = c.city_id
JOIN users o        ON o.id = c.owner_id
LEFT JOIN users rev ON rev.id = rp.reviewed_by
WHERE ($1::text IS NULL OR rp.status = $1)
  AND ($2::text IS NULL OR c.name ILIKE '%' || $2 || '%')
ORDER BY rp.created_at DESC
LIMIT $3 OFFSET $4;

-- name: rounds_count
-- params: $1 status or NULL, $2 company name search or NULL
SELECT COUNT(*) AS total
FROM funding_rounds r
JOIN companies c ON c.id = r.company_id
WHERE ($1::text IS NULL OR r.status = $1)
  AND ($2::text IS NULL OR c.name ILIKE '%' || $2 || '%');

-- name: round_detail
-- params: $1 round id
SELECT rp.*, c.name AS company, c.tagline, c.description, c.founded_year, c.employees,
       ind.name_en AS industry, ci.name_en AS city, rg.name_en AS region,
       o.first_name || ' ' || o.last_name AS owner, o.email AS owner_email, o.phone AS owner_phone,
       rev.first_name || ' ' || rev.last_name AS reviewer
FROM round_progress rp
JOIN companies c    ON c.id = rp.company_id
JOIN industries ind ON ind.code = c.industry
JOIN cities ci      ON ci.id = c.city_id
JOIN regions rg     ON rg.id = ci.region_id
JOIN users o        ON o.id = c.owner_id
LEFT JOIN users rev ON rev.id = rp.reviewed_by
WHERE rp.round_id = $1;

-- name: round_history
-- params: $1 round id
-- topics: the audit trail written by trigger T5
SELECT old_status, new_status, changed_at
FROM round_status_history
WHERE round_id = $1
ORDER BY changed_at, id;

-- name: round_investors
-- params: $1 round id
SELECT pi.investment_id, pi.amount, pi.fee_amount, pi.equity_pct, pi.paid_at, pi.certificate_no,
       u.id AS investor_id, u.first_name || ' ' || u.last_name AS investor
FROM paid_investments pi
JOIN users u ON u.id = pi.investor_id
WHERE pi.round_id = $1
ORDER BY pi.amount DESC;

-- name: approve_round
-- params: $1 round id, $2 admin id
-- topics: UPDATE with a condition; the round keeps its length but starts today
UPDATE funding_rounds
SET status      = 'raising',
    reviewed_by = $2,
    reviewed_at = now(),
    closes_at   = CURRENT_DATE + (closes_at - opens_at),
    opens_at    = CURRENT_DATE
WHERE id = $1 AND status = 'under_review'
RETURNING id;

-- name: reject_round
-- params: $1 round id, $2 admin id
UPDATE funding_rounds
SET status = 'rejected', reviewed_by = $2, reviewed_at = now()
WHERE id = $1 AND status = 'under_review'
RETURNING id;

-- name: close_expired_rounds
-- topics: UPDATE of many rows at once; trigger T5 logs each change
UPDATE funding_rounds
SET status = 'closed'
WHERE status = 'raising' AND closes_at < CURRENT_DATE
RETURNING id;


-- =====================================================================
-- 4. Users
-- =====================================================================

-- name: users_list
-- params: $1 role or NULL, $2 name/email search or NULL, $3 sort ('newest' | 'invested' | 'name'), $4 limit, $5 offset
-- topics: LEFT JOIN to a grouped subquery (users who never invested still appear),
--         correlated subquery (referral count), CASE in ORDER BY, LIMIT/OFFSET
SELECT u.id, u.role, u.first_name, u.last_name, u.email, u.phone, u.is_active, u.created_at,
       ci.name_en                         AS city,
       COALESCE(t.invested, 0)            AS invested,
       COALESCE(t.investments, 0)         AS investments,
       COALESCE(t.companies_backed, 0)    AS companies_backed,
       co.name                            AS company,
       (SELECT COUNT(*) FROM users x WHERE x.referred_by = u.id) AS referrals
FROM users u
LEFT JOIN cities ci    ON ci.id = u.city_id
LEFT JOIN companies co ON co.owner_id = u.id
LEFT JOIN (
  SELECT investor_id,
         SUM(amount)                AS invested,
         COUNT(*)                   AS investments,
         COUNT(DISTINCT company_id) AS companies_backed
  FROM paid_investments
  GROUP BY investor_id
) t ON t.investor_id = u.id
WHERE ($1::text IS NULL OR u.role = $1)
  AND ($2::text IS NULL OR u.first_name || ' ' || u.last_name ILIKE '%' || $2 || '%' OR u.email ILIKE '%' || $2 || '%')
ORDER BY
  CASE WHEN $3 = 'invested' THEN COALESCE(t.invested, 0) END DESC,
  CASE WHEN $3 = 'name' THEN u.last_name END ASC,
  u.created_at DESC
LIMIT $4 OFFSET $5;

-- name: users_count
-- params: $1 role or NULL, $2 search or NULL
SELECT COUNT(*) AS total
FROM users u
WHERE ($1::text IS NULL OR u.role = $1)
  AND ($2::text IS NULL OR u.first_name || ' ' || u.last_name ILIKE '%' || $2 || '%' OR u.email ILIKE '%' || $2 || '%');

-- name: user_detail
-- params: $1 user id
-- topics: SELF JOIN (users → the user who referred them)
SELECT u.id, u.role, u.first_name, u.last_name, u.middle_name, u.email, u.phone, u.birth_date,
       u.is_active, u.created_at, ci.name_en AS city, rg.name_en AS region,
       ref.id AS referrer_id, ref.first_name || ' ' || ref.last_name AS referrer
FROM users u
LEFT JOIN cities ci   ON ci.id = u.city_id
LEFT JOIN regions rg  ON rg.id = ci.region_id
LEFT JOIN users ref   ON ref.id = u.referred_by
WHERE u.id = $1;

-- name: user_investments
-- params: $1 user id
SELECT i.id, i.amount, i.created_at, c.id AS company_id, c.name AS company, r.round_number,
       pi.paid_at, pi.fee_amount, pi.certificate_no,
       CASE WHEN pi.investment_id IS NOT NULL THEN 'paid'
            WHEN EXISTS (SELECT 1 FROM payments p WHERE p.investment_id = i.id AND p.status = 'pending') THEN 'pending'
            ELSE 'failed' END AS status
FROM investments i
JOIN funding_rounds r ON r.id = i.round_id
JOIN companies c      ON c.id = r.company_id
LEFT JOIN paid_investments pi ON pi.investment_id = i.id
WHERE i.investor_id = $1
ORDER BY i.created_at DESC;

-- name: user_referrals
-- params: $1 user id
SELECT id, role, first_name || ' ' || last_name AS name, created_at
FROM users
WHERE referred_by = $1
ORDER BY created_at DESC;

-- name: user_company
-- params: $1 user id
SELECT c.id, c.name, cc.status, cc.raised, cc.funding_goal
FROM companies c
LEFT JOIN company_cards cc ON cc.id = c.id
WHERE c.owner_id = $1;

-- name: set_user_active
-- params: $1 user id, $2 true/false
UPDATE users SET is_active = $2
WHERE id = $1 AND role <> 'admin'
RETURNING id, is_active;


-- =====================================================================
-- 5. Companies
-- =====================================================================

-- name: companies_list
-- params: $1 industry code or NULL, $2 name search or NULL, $3 limit, $4 offset
-- topics: JOINs + LEFT JOIN, GROUP BY with aggregates, correlated subqueries, ORDER BY, LIMIT/OFFSET
SELECT c.id, c.name, ind.name_en AS industry, ci.name_en AS city, rg.name_en AS region,
       o.first_name || ' ' || o.last_name AS owner, c.created_at, c.featured,
       (SELECT COUNT(*) FROM funding_rounds r WHERE r.company_id = c.id)  AS rounds,
       (SELECT r.status FROM funding_rounds r WHERE r.company_id = c.id
        ORDER BY r.round_number DESC LIMIT 1)                             AS latest_status,
       COUNT(DISTINCT pi.investor_id)       AS investors,
       COALESCE(SUM(pi.amount), 0)          AS total_raised,
       COALESCE(SUM(pi.fee_amount), 0)      AS fees
FROM companies c
JOIN industries ind ON ind.code = c.industry
JOIN cities ci      ON ci.id = c.city_id
JOIN regions rg     ON rg.id = ci.region_id
JOIN users o        ON o.id = c.owner_id
LEFT JOIN paid_investments pi ON pi.company_id = c.id
WHERE ($1::text IS NULL OR c.industry = $1)
  AND ($2::text IS NULL OR c.name ILIKE '%' || $2 || '%')
GROUP BY c.id, ind.name_en, ci.name_en, rg.name_en, o.first_name, o.last_name
ORDER BY total_raised DESC, c.id
LIMIT $3 OFFSET $4;

-- name: companies_count
-- params: $1 industry code or NULL, $2 name search or NULL
SELECT COUNT(*) AS total
FROM companies c
WHERE ($1::text IS NULL OR c.industry = $1)
  AND ($2::text IS NULL OR c.name ILIKE '%' || $2 || '%');


-- =====================================================================
-- 6. Insights — one query per SQL topic of the course
-- =====================================================================

-- name: top_investors
-- title: Top 10 investors who backed at least 5 companies
-- topics: GROUP BY, HAVING, ORDER BY, LIMIT
SELECT u.first_name || ' ' || u.last_name AS investor,
       COUNT(DISTINCT pi.company_id)      AS companies,
       COUNT(*)                           AS investments,
       SUM(pi.amount)                     AS total_invested
FROM paid_investments pi
JOIN users u ON u.id = pi.investor_id
GROUP BY u.id, u.first_name, u.last_name
HAVING COUNT(DISTINCT pi.company_id) >= 5
ORDER BY total_invested DESC
LIMIT 10;

-- name: companies_above_average
-- title: Companies that raised more than the average company
-- topics: subquery in HAVING, subquery in FROM, AVG
SELECT c.name, ind.name_en AS industry, SUM(pi.amount) AS total_raised
FROM paid_investments pi
JOIN companies c    ON c.id = pi.company_id
JOIN industries ind ON ind.code = c.industry
GROUP BY c.id, c.name, ind.name_en
HAVING SUM(pi.amount) > (
  SELECT AVG(company_total)
  FROM (SELECT SUM(amount) AS company_total FROM paid_investments GROUP BY company_id) AS totals
)
ORDER BY total_raised DESC
LIMIT 10;

-- name: watched_never_invested
-- title: Investors who saved companies but never invested (EXCEPT)
-- topics: set operation EXCEPT (MINUS in other databases), subquery in FROM
SELECT u.first_name || ' ' || u.last_name AS investor, u.email,
       (SELECT COUNT(*) FROM watchlist w WHERE w.user_id = u.id) AS saved_companies
FROM users u
WHERE u.id IN (
  SELECT user_id FROM watchlist
  EXCEPT
  SELECT investor_id FROM paid_investments
)
ORDER BY saved_companies DESC, investor
LIMIT 10;

-- name: food_and_tech_investors
-- title: Investors who backed both a food and a technology company (INTERSECT)
-- topics: set operation INTERSECT
SELECT u.first_name || ' ' || u.last_name AS investor, u.email
FROM users u
WHERE u.id IN (
  SELECT pi.investor_id FROM paid_investments pi JOIN companies c ON c.id = pi.company_id WHERE c.industry = 'food'
  INTERSECT
  SELECT pi.investor_id FROM paid_investments pi JOIN companies c ON c.id = pi.company_id WHERE c.industry = 'tech'
)
ORDER BY investor
LIMIT 10;

-- name: recent_activity
-- title: Latest events on the platform (UNION ALL)
-- topics: set operation UNION ALL, ORDER BY over the combined result, LIMIT
SELECT * FROM (
  SELECT created_at AS happened_at, 'New ' || role AS event, first_name || ' ' || last_name AS detail
  FROM users
  UNION ALL
  SELECT r.created_at, 'Round submitted', c.name || ' (round ' || r.round_number || ')'
  FROM funding_rounds r JOIN companies c ON c.id = r.company_id
  UNION ALL
  SELECT pi.paid_at, 'Payment received', c.name || ': ' || to_char(pi.amount, 'FM999,999,999') || ' ₸'
  FROM paid_investments pi JOIN companies c ON c.id = pi.company_id
) AS events
ORDER BY happened_at DESC
LIMIT 12;

-- name: referral_leaders
-- title: Users who invited the most people (SELF JOIN)
-- topics: SELF JOIN (users joined to users), GROUP BY, EXISTS subquery
SELECT r.first_name || ' ' || r.last_name AS referrer,
       COUNT(u.id)                         AS invited,
       SUM(CASE WHEN EXISTS (SELECT 1 FROM paid_investments pi WHERE pi.investor_id = u.id)
                THEN 1 ELSE 0 END)         AS invited_who_invested
FROM users r
JOIN users u ON u.referred_by = r.id
GROUP BY r.id, r.first_name, r.last_name
ORDER BY invited DESC, invited_who_invested DESC
LIMIT 10;

-- name: round_growth
-- title: Companies whose second round was bigger than the first (SELF JOIN)
-- topics: SELF JOIN of funding_rounds (round 1 next to round 2), calculated column
SELECT c.name,
       r1.funding_goal                          AS round_1_goal,
       r2.funding_goal                          AS round_2_goal,
       ROUND(r2.funding_goal / r1.funding_goal, 2) AS growth_multiple
FROM funding_rounds r1
JOIN funding_rounds r2 ON r2.company_id = r1.company_id AND r2.round_number = r1.round_number + 1
JOIN companies c       ON c.id = r1.company_id
WHERE r1.round_number = 1
ORDER BY growth_multiple DESC
LIMIT 10;

-- name: regions_coverage
-- title: Every region with its companies and open rounds (LEFT OUTER JOIN)
-- topics: LEFT OUTER JOIN keeps regions with no companies, COUNT of a nullable column
SELECT rg.name_en AS region,
       COUNT(DISTINCT c.id)  AS companies,
       COUNT(DISTINCT cc.id) AS raising_now
FROM regions rg
LEFT JOIN cities ci        ON ci.region_id = rg.id
LEFT JOIN companies c      ON c.city_id = ci.id
LEFT JOIN company_cards cc ON cc.id = c.id AND cc.status = 'raising'
GROUP BY rg.name_en
ORDER BY companies ASC, region;

-- name: sleeping_investors
-- title: Investors registered over 90 days ago who never invested (NOT EXISTS)
-- topics: NOT EXISTS subquery, date arithmetic, DISTINCT cities
SELECT ci.name_en AS city, COUNT(*) AS investors
FROM users u
LEFT JOIN cities ci ON ci.id = u.city_id
WHERE u.role = 'investor'
  AND u.created_at < now() - INTERVAL '90 days'
  AND NOT EXISTS (SELECT 1 FROM investments i WHERE i.investor_id = u.id)
GROUP BY ci.name_en
ORDER BY investors DESC
LIMIT 10;

-- name: fee_promo_effect
-- title: Revenue under the 3% launch fee versus the standard 5% fee
-- topics: GROUP BY on a stored historical value (fee_rate), aggregates
SELECT fee_rate * 100        AS fee_percent,
       COUNT(*)              AS payments,
       MIN(paid_at)::date    AS first_payment,
       MAX(paid_at)::date    AS last_payment,
       SUM(amount)           AS gross_amount,
       SUM(fee_amount)       AS fee_revenue
FROM paid_investments
GROUP BY fee_rate
ORDER BY fee_rate;
