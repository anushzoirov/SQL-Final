-- =====================================================================
-- 01_tables.sql — every table of the ORTAQ database
--
-- 16 tables in three groups:
--   Lookup tables  roles, regions, cities, industries, company_stages,
--                  round_statuses, payment_statuses, payment_methods
--   People         users
--   Business       companies, funding_rounds, round_status_history,
--                  investments, payments, certificates, watchlist
--
-- Design rules used throughout:
--   * Fixed lists live in lookup tables, never as free text. Most lookup
--     tables use a short text code as the primary key ('investor',
--     'raising', 'kaspi'), so the data stays readable and CHECKs read
--     like plain English.
--   * Money is NUMERIC(14,2): exact (never FLOAT), with tiyn, because a
--     5% fee produces fractions of a tenge.
--   * Numbers that can be calculated (amount raised, investor count,
--     equity %, fee in tenge) are NOT stored. Views calculate them
--     (03_views.sql).
--   * Payments are the only record of whether money arrived. An
--     investment counts as paid when it has a successful payment.
--   * Rows with money attached are never deleted (ON DELETE RESTRICT).
--     Users are deactivated with is_active = false instead.
--
-- Running this file deletes and recreates everything.
-- =====================================================================

DROP TABLE IF EXISTS
  certificates, payments, investments, watchlist, round_status_history,
  funding_rounds, companies, users,
  cities, regions, roles, industries, company_stages,
  round_statuses, payment_statuses, payment_methods
CASCADE;
DROP SEQUENCE IF EXISTS payment_reference_seq;


-- =====================================================================
-- 1. Lookup tables (short fixed lists)
-- =====================================================================

CREATE TABLE roles (
  code  TEXT PRIMARY KEY CHECK (code ~ '^[a-z_]+$'),
  name  TEXT NOT NULL
);

CREATE TABLE regions (
  id       SERIAL PRIMARY KEY,
  name_en  TEXT NOT NULL UNIQUE,
  name_ru  TEXT NOT NULL UNIQUE
);

CREATE TABLE cities (
  id         SERIAL  PRIMARY KEY,
  region_id  INTEGER NOT NULL REFERENCES regions (id),
  name_en    TEXT    NOT NULL,
  name_ru    TEXT    NOT NULL,
  CONSTRAINT cities_unique_name_in_region UNIQUE (region_id, name_en)
);

CREATE TABLE industries (
  code     TEXT PRIMARY KEY CHECK (code ~ '^[a-z_]+$'),
  name_en  TEXT NOT NULL UNIQUE,
  name_ru  TEXT NOT NULL UNIQUE
);

CREATE TABLE company_stages (
  code  TEXT PRIMARY KEY CHECK (code ~ '^[a-z_]+$'),
  name  TEXT NOT NULL
);

CREATE TABLE round_statuses (
  code  TEXT PRIMARY KEY CHECK (code ~ '^[a-z_]+$'),
  name  TEXT NOT NULL
);

CREATE TABLE payment_statuses (
  code  TEXT PRIMARY KEY CHECK (code ~ '^[a-z_]+$'),
  name  TEXT NOT NULL
);

CREATE TABLE payment_methods (
  code  TEXT PRIMARY KEY CHECK (code ~ '^[a-z_]+$'),
  name  TEXT NOT NULL
);


-- =====================================================================
-- 2. Users (investors, business owners and admins)
-- =====================================================================

CREATE TABLE users (
  id             SERIAL      PRIMARY KEY,
  role           TEXT        NOT NULL REFERENCES roles (code),
  first_name     TEXT        NOT NULL CHECK (length(btrim(first_name)) >= 2),
  last_name      TEXT        NOT NULL CHECK (length(btrim(last_name)) >= 2),
  middle_name    TEXT        CHECK (length(btrim(middle_name)) >= 2),   -- patronymic, optional
  email          TEXT        NOT NULL,
  phone          TEXT        NOT NULL,
  birth_date     DATE        NOT NULL,
  city_id        INTEGER     REFERENCES cities (id),
  referred_by    INTEGER     REFERENCES users (id) ON DELETE SET NULL,  -- who invited this user
  password_hash  TEXT        NOT NULL,
  is_active      BOOLEAN     NOT NULL DEFAULT true,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT users_email_unique   UNIQUE (email),
  CONSTRAINT users_phone_unique   UNIQUE (phone),
  -- Emails are stored in lower case, so UNIQUE also ignores case
  CONSTRAINT users_email_format   CHECK (email ~ '^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$'),
  -- Kazakhstan numbers: +7 7XX XXX XX XX, stored without spaces
  CONSTRAINT users_phone_format   CHECK (phone ~ '^\+77[0-9]{9}$'),
  -- Must be 18 or older on the day the account was created
  CONSTRAINT users_adult          CHECK (birth_date <= (created_at - INTERVAL '18 years')::date),
  CONSTRAINT users_birth_realistic CHECK (birth_date >= DATE '1920-01-01'),
  CONSTRAINT users_not_self_referred CHECK (referred_by <> id),
  -- Lets other tables reference "a user who has this role" (see companies)
  CONSTRAINT users_id_role_unique UNIQUE (id, role)
);


-- =====================================================================
-- 3. Companies and their funding rounds
-- =====================================================================

CREATE TABLE companies (
  id            SERIAL      PRIMARY KEY,
  owner_id      INTEGER     NOT NULL,
  -- Always 'business'. Together with owner_id it forms a foreign key to
  -- users (id, role), so only a business account can own a company.
  owner_role    TEXT        NOT NULL DEFAULT 'business' CHECK (owner_role = 'business'),
  name          TEXT        NOT NULL CHECK (length(btrim(name)) >= 2),
  industry      TEXT        NOT NULL REFERENCES industries (code),
  city_id       INTEGER     NOT NULL REFERENCES cities (id),
  tagline       TEXT        NOT NULL CHECK (length(tagline) BETWEEN 10 AND 80),
  description   TEXT        NOT NULL CHECK (length(description) >= 50),
  founded_year  SMALLINT    CHECK (founded_year >= 1990),
  employees     INTEGER     CHECK (employees BETWEEN 1 AND 100000),
  featured      BOOLEAN     NOT NULL DEFAULT false,   -- shown first on the marketplace
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT companies_one_per_owner UNIQUE (owner_id),
  CONSTRAINT companies_founded_not_future CHECK (founded_year <= EXTRACT(YEAR FROM created_at)),
  CONSTRAINT companies_owner_is_business
    FOREIGN KEY (owner_id, owner_role) REFERENCES users (id, role)
);

-- One row per fundraising campaign. A company can raise several times
-- (round 1, round 2, ...), so the money terms live here, not on the company.
CREATE TABLE funding_rounds (
  id              SERIAL        PRIMARY KEY,
  company_id      INTEGER       NOT NULL REFERENCES companies (id),
  round_number    SMALLINT      NOT NULL CHECK (round_number >= 1),
  -- Stage describes the company at the moment it raises, so it belongs to the round
  stage           TEXT          NOT NULL REFERENCES company_stages (code),
  use_of_funds    TEXT          NOT NULL CHECK (length(use_of_funds) >= 20),
  funding_goal    NUMERIC(14,2) NOT NULL CHECK (funding_goal >= 1000000),
  valuation       NUMERIC(14,2) NOT NULL,
  min_investment  NUMERIC(14,2) NOT NULL CHECK (min_investment >= 1000),
  status          TEXT          NOT NULL DEFAULT 'under_review' REFERENCES round_statuses (code),
  opens_at        DATE          NOT NULL DEFAULT CURRENT_DATE,
  closes_at       DATE          NOT NULL,
  created_at      TIMESTAMPTZ   NOT NULL DEFAULT now(),
  -- The admin who approved or rejected the round, and when
  reviewed_by     INTEGER,
  reviewer_role   TEXT          NOT NULL DEFAULT 'admin' CHECK (reviewer_role = 'admin'),
  reviewed_at     TIMESTAMPTZ,

  CONSTRAINT rounds_unique_number      UNIQUE (company_id, round_number),
  CONSTRAINT rounds_valuation_above_goal CHECK (valuation > funding_goal),
  -- The company sells between 1% and 49% of itself, so the founders keep control
  CONSTRAINT rounds_equity_1_to_49     CHECK (funding_goal / valuation BETWEEN 0.01 AND 0.49),
  CONSTRAINT rounds_min_within_goal    CHECK (min_investment <= funding_goal),
  CONSTRAINT rounds_dates_in_order     CHECK (closes_at > opens_at),
  -- A round leaves 'under_review' only after an admin looks at it
  CONSTRAINT rounds_reviewed_unless_pending CHECK ((status = 'under_review') = (reviewed_by IS NULL)),
  CONSTRAINT rounds_review_complete    CHECK ((reviewed_by IS NULL) = (reviewed_at IS NULL)),
  CONSTRAINT rounds_reviewer_is_admin
    FOREIGN KEY (reviewed_by, reviewer_role) REFERENCES users (id, role)
);

-- Every status change of a round, written automatically by a trigger
-- (04_triggers.sql). The admin panel shows it as an audit trail.
CREATE TABLE round_status_history (
  id          SERIAL      PRIMARY KEY,
  round_id    INTEGER     NOT NULL REFERENCES funding_rounds (id) ON DELETE CASCADE,
  old_status  TEXT        REFERENCES round_statuses (code),   -- NULL when the round is created
  new_status  TEXT        NOT NULL REFERENCES round_statuses (code),
  changed_at  TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT history_status_changed CHECK (old_status IS DISTINCT FROM new_status)
);


-- =====================================================================
-- 4. Money: investments, payments, certificates
-- =====================================================================

-- An investor's decision to put an amount into a round. Whether the
-- money arrived is recorded in payments, not here.
CREATE TABLE investments (
  id             SERIAL        PRIMARY KEY,
  investor_id    INTEGER       NOT NULL,
  investor_role  TEXT          NOT NULL DEFAULT 'investor' CHECK (investor_role = 'investor'),
  round_id       INTEGER       NOT NULL REFERENCES funding_rounds (id),
  amount         NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  created_at     TIMESTAMPTZ   NOT NULL DEFAULT now(),

  CONSTRAINT investments_investor_is_investor
    FOREIGN KEY (investor_id, investor_role) REFERENCES users (id, role)
);

-- Payment references look like PAY-10000001 and are handed out by the database
CREATE SEQUENCE payment_reference_seq START 10000001;

-- One row per payment attempt. An attempt can fail and the investor can
-- try again, so one investment can have several payments.
CREATE TABLE payments (
  id             SERIAL       PRIMARY KEY,
  investment_id  INTEGER      NOT NULL REFERENCES investments (id),
  method         TEXT         NOT NULL REFERENCES payment_methods (code),
  status         TEXT         NOT NULL DEFAULT 'pending' REFERENCES payment_statuses (code),
  -- The platform fee in force when the payment was made. Stored, because
  -- the rate may change later and old revenue must stay correct.
  fee_rate       NUMERIC(5,4) NOT NULL DEFAULT 0.05 CHECK (fee_rate >= 0 AND fee_rate < 1),
  reference      TEXT         NOT NULL DEFAULT 'PAY-' || nextval('payment_reference_seq'),
  created_at     TIMESTAMPTZ  NOT NULL DEFAULT now(),
  paid_at        TIMESTAMPTZ,

  CONSTRAINT payments_reference_unique UNIQUE (reference),
  CONSTRAINT payments_reference_format CHECK (reference ~ '^PAY-[0-9]{8}$'),
  -- paid_at is filled exactly when the payment succeeded
  CONSTRAINT payments_paid_at_on_success CHECK ((status = 'success') = (paid_at IS NOT NULL)),
  CONSTRAINT payments_paid_after_created CHECK (paid_at >= created_at),
  -- Lets certificates reference "a payment with this status"
  CONSTRAINT payments_id_status_unique UNIQUE (id, status)
);

-- The ownership certificate. One per successful payment, issued by a trigger.
CREATE TABLE certificates (
  id              SERIAL      PRIMARY KEY,
  payment_id      INTEGER     NOT NULL,
  -- Always 'success'. With payment_id it forms a foreign key to
  -- payments (id, status), so a failed payment can never get a certificate.
  payment_status  TEXT        NOT NULL DEFAULT 'success' CHECK (payment_status = 'success'),
  certificate_no  TEXT        NOT NULL,
  issued_at       TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT certificates_one_per_payment UNIQUE (payment_id),
  CONSTRAINT certificates_number_unique   UNIQUE (certificate_no),
  CONSTRAINT certificates_number_format   CHECK (certificate_no ~ '^ORT-[0-9]{4}-[0-9]{6,}$'),
  CONSTRAINT certificates_payment_succeeded
    FOREIGN KEY (payment_id, payment_status) REFERENCES payments (id, status)
);


-- =====================================================================
-- 5. Watchlist (companies an investor saved) — a many-to-many table
-- =====================================================================

CREATE TABLE watchlist (
  user_id     INTEGER     NOT NULL,
  user_role   TEXT        NOT NULL DEFAULT 'investor' CHECK (user_role = 'investor'),
  company_id  INTEGER     NOT NULL REFERENCES companies (id) ON DELETE CASCADE,
  added_at    TIMESTAMPTZ NOT NULL DEFAULT now(),

  -- The pair is the key, so the same company cannot be saved twice
  PRIMARY KEY (user_id, company_id),
  CONSTRAINT watchlist_user_is_investor
    FOREIGN KEY (user_id, user_role) REFERENCES users (id, role) ON DELETE CASCADE
);
