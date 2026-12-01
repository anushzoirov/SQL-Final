-- =====================================================================
-- 02_indexes.sql — indexes
--
-- PostgreSQL creates an index automatically for every PRIMARY KEY and
-- UNIQUE constraint, but NOT for foreign keys. The indexes below cover
-- the foreign keys the app joins on and the columns it filters by.
--
-- Two of them are UNIQUE partial indexes: they enforce a business rule
-- for only some rows (WHERE ...), which a normal UNIQUE constraint can't.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Business rules
-- ---------------------------------------------------------------------

-- A company can have only one open round at a time (waiting for review
-- or raising). Finished rounds (funded, closed, rejected) don't count.
CREATE UNIQUE INDEX rounds_one_open_per_company
  ON funding_rounds (company_id)
  WHERE status IN ('under_review', 'raising');

-- An investment can be paid only once. Failed attempts don't count.
CREATE UNIQUE INDEX payments_one_success_per_investment
  ON payments (investment_id)
  WHERE status = 'success';


-- ---------------------------------------------------------------------
-- Foreign keys used in joins
-- ---------------------------------------------------------------------

CREATE INDEX cities_region            ON cities (region_id);
CREATE INDEX users_city               ON users (city_id);
CREATE INDEX users_referred_by        ON users (referred_by);
CREATE INDEX companies_industry       ON companies (industry);
CREATE INDEX companies_city           ON companies (city_id);
-- funding_rounds (company_id) is already covered by UNIQUE (company_id, round_number)
CREATE INDEX history_round            ON round_status_history (round_id);
CREATE INDEX investments_investor     ON investments (investor_id);
CREATE INDEX investments_round        ON investments (round_id);
CREATE INDEX payments_investment      ON payments (investment_id);
-- watchlist (user_id) is already covered by the primary key (user_id, company_id)
CREATE INDEX watchlist_company        ON watchlist (company_id);


-- ---------------------------------------------------------------------
-- Filters the app and the admin panel use often
-- ---------------------------------------------------------------------

-- Marketplace and admin: rounds by status ("raising", "under_review")
CREATE INDEX rounds_status            ON funding_rounds (status);

-- Admin: users by role, and searching people by name
CREATE INDEX users_role               ON users (role);
CREATE INDEX users_name               ON users (last_name, first_name);

-- Revenue reports group successful payments by date. A partial index
-- holds only successful payments, so it stays small.
CREATE INDEX payments_paid_at_success ON payments (paid_at) WHERE status = 'success';
