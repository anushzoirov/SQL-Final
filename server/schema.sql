-- ORTAQ database schema (PostgreSQL)
-- Running this file resets the database: it drops and recreates every table.

DROP TABLE IF EXISTS investments;
DROP TABLE IF EXISTS companies;
DROP TABLE IF EXISTS users;

CREATE TABLE users (
  id             SERIAL PRIMARY KEY,
  role           TEXT        NOT NULL CHECK (role IN ('investor', 'business')),
  full_name      TEXT        NOT NULL,
  email          TEXT        NOT NULL UNIQUE,
  phone          TEXT        NOT NULL,
  birth_date     DATE        NOT NULL,
  password_hash  TEXT        NOT NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE companies (
  id              SERIAL PRIMARY KEY,
  owner_id        INTEGER     NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name            TEXT        NOT NULL,
  industry        TEXT        NOT NULL,
  city            TEXT        NOT NULL,
  stage           TEXT        NOT NULL CHECK (stage IN ('early', 'growth', 'expansion')),
  tagline         TEXT        NOT NULL,
  description     TEXT        NOT NULL,
  use_of_funds    TEXT        NOT NULL,
  funding_goal    BIGINT      NOT NULL CHECK (funding_goal > 0),
  valuation       BIGINT      NOT NULL CHECK (valuation > funding_goal),
  min_investment  BIGINT      NOT NULL CHECK (min_investment > 0),
  raised          BIGINT      NOT NULL DEFAULT 0,
  investors       INTEGER     NOT NULL DEFAULT 0,
  founded         INTEGER,
  employees       INTEGER,
  cover           TEXT        NOT NULL DEFAULT 'wheat',
  featured        BOOLEAN     NOT NULL DEFAULT false,
  status          TEXT        NOT NULL DEFAULT 'under_review'
                  CHECK (status IN ('under_review', 'raising', 'funded', 'closed')),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  closes_at       DATE        NOT NULL DEFAULT (now() + interval '60 days'),  -- last day of the round
  approved_at     TIMESTAMPTZ
);

-- One listing per business account (MVP rule from the spec)
CREATE UNIQUE INDEX companies_one_per_owner ON companies(owner_id);

CREATE TABLE investments (
  id              SERIAL PRIMARY KEY,
  investor_id     INTEGER       NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  company_id      INTEGER       NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  amount          BIGINT        NOT NULL CHECK (amount > 0),
  equity_pct      NUMERIC(9,5)  NOT NULL,
  status          TEXT          NOT NULL DEFAULT 'pending'
                  CHECK (status IN ('pending', 'paid', 'failed')),
  payment_ref     TEXT          NOT NULL UNIQUE,
  certificate_no  TEXT          UNIQUE,
  created_at      TIMESTAMPTZ   NOT NULL DEFAULT now(),
  paid_at         TIMESTAMPTZ
);

CREATE INDEX investments_investor ON investments(investor_id);
CREATE INDEX investments_company  ON investments(company_id);
