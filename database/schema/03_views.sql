-- =====================================================================
-- 03_views.sql — views (saved queries)
--
-- The tables store only facts. Everything that can be calculated from
-- them (amount raised, investor count, equity %, the 5% fee in tenge) is
-- calculated here, in one place, so no page can calculate it differently.
--
--   paid_investments   investments that have a successful payment, with fee and equity
--   round_progress     every round with raised amount, investors, % funded
--   company_cards      what the marketplace shows: company + its latest public round
--   platform_revenue   ORTAQ's fee income per month
-- =====================================================================

-- ---------------------------------------------------------------------
-- paid_investments: one row per investment whose money arrived.
-- "Paid" means: there is a payment with status 'success' (payments are
-- the only source of truth). Failed and pending attempts are left out.
-- ---------------------------------------------------------------------
CREATE VIEW paid_investments AS
SELECT
  i.id                                   AS investment_id,
  i.investor_id,
  i.round_id,
  r.company_id,
  i.amount,
  i.created_at,
  p.id                                   AS payment_id,
  p.method,
  p.reference,
  p.paid_at,
  p.fee_rate,
  ROUND(i.amount * p.fee_rate, 2)            AS fee_amount,    -- what ORTAQ keeps
  i.amount - ROUND(i.amount * p.fee_rate, 2) AS net_amount,    -- what the business receives
  ROUND(i.amount / r.valuation * 100, 5)     AS equity_pct,    -- share of the company bought
  ce.certificate_no
FROM investments i
JOIN payments p        ON p.investment_id = i.id AND p.status = 'success'
JOIN funding_rounds r  ON r.id = i.round_id
LEFT JOIN certificates ce ON ce.payment_id = p.id;


-- ---------------------------------------------------------------------
-- round_progress: every round with its live numbers.
-- The totals come from a subquery that groups paid investments by round.
-- LEFT JOIN keeps rounds that have no investments yet (raised = 0).
-- ---------------------------------------------------------------------
CREATE VIEW round_progress AS
SELECT
  r.id                                         AS round_id,
  r.company_id,
  r.round_number,
  r.stage,
  r.status,
  -- A raising round whose deadline has passed is shown as closed
  CASE WHEN r.status = 'raising' AND r.closes_at < CURRENT_DATE
       THEN 'closed' ELSE r.status END          AS display_status,
  r.use_of_funds,
  r.funding_goal,
  r.valuation,
  r.min_investment,
  r.opens_at,
  r.closes_at,
  r.created_at,
  r.reviewed_by,
  r.reviewed_at,
  COALESCE(t.raised, 0)                        AS raised,
  r.funding_goal - COALESCE(t.raised, 0)       AS remaining,
  COALESCE(t.investor_count, 0)                AS investor_count,
  COALESCE(t.investment_count, 0)              AS investment_count,
  ROUND(COALESCE(t.raised, 0) / r.funding_goal * 100, 1) AS progress_pct,
  ROUND(r.funding_goal / r.valuation * 100, 2) AS equity_offered_pct
FROM funding_rounds r
LEFT JOIN (
  SELECT round_id,
         SUM(amount)                 AS raised,
         COUNT(DISTINCT investor_id) AS investor_count,
         COUNT(*)                    AS investment_count
  FROM paid_investments
  GROUP BY round_id
) t ON t.round_id = r.id;


-- ---------------------------------------------------------------------
-- company_cards: one row per company that has a public round
-- (raising, funded or closed), showing its LATEST public round.
-- The correlated subquery finds that round number for each company.
-- Companies whose only round is under review or rejected are not listed.
-- ---------------------------------------------------------------------
CREATE VIEW company_cards AS
SELECT
  c.id,
  c.owner_id,
  c.name,
  c.industry,
  c.tagline,
  c.description,
  c.founded_year,
  c.employees,
  c.featured,
  c.created_at,
  c.city_id,
  ci.name_en         AS city,
  ci.name_ru         AS city_ru,
  rg.name_en         AS region,
  rp.round_id,
  rp.round_number,
  rp.stage,
  rp.display_status  AS status,
  rp.use_of_funds,
  rp.funding_goal,
  rp.valuation,
  rp.min_investment,
  rp.opens_at,
  rp.closes_at,
  rp.raised,
  rp.remaining,
  rp.investor_count,
  rp.progress_pct,
  rp.equity_offered_pct
FROM companies c
JOIN cities ci         ON ci.id = c.city_id
JOIN regions rg        ON rg.id = ci.region_id
JOIN round_progress rp ON rp.company_id = c.id
WHERE rp.round_number = (
  SELECT MAX(r2.round_number)
  FROM funding_rounds r2
  WHERE r2.company_id = c.id
    AND r2.status IN ('raising', 'funded', 'closed')
);


-- ---------------------------------------------------------------------
-- platform_revenue: what ORTAQ earned each month from the 5% fee.
-- ---------------------------------------------------------------------
CREATE VIEW platform_revenue AS
SELECT
  date_trunc('month', paid_at)::date AS month,
  COUNT(*)                           AS payments,
  SUM(amount)                        AS gross_amount,        -- money investors paid
  SUM(fee_amount)                    AS fee_revenue,         -- ORTAQ's income
  SUM(net_amount)                    AS paid_to_businesses
FROM paid_investments
GROUP BY date_trunc('month', paid_at);
