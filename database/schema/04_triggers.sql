-- =====================================================================
-- 04_triggers.sql — triggers
--
-- Rule of the project: constraints first (CHECK, FOREIGN KEY, UNIQUE),
-- triggers only for rules that compare rows in DIFFERENT tables, which a
-- constraint cannot do. Because these rules live in the database, they
-- hold even when someone writes to it directly, bypassing the app.
--
--   T1  investments     BEFORE INSERT   the round accepts this investment
--   T2  payments        BEFORE success  the payment does not overfund the round
--   T3  payments        AFTER success   mark the round 'funded' when the goal is reached
--   T4  payments        AFTER success   issue the ownership certificate
--   T5  funding_rounds  AFTER status    write the change to round_status_history
--
-- Every trigger calls a function written in PL/pgSQL. Inside it, NEW is
-- the row being inserted/updated and OLD is the row before an update.
-- RAISE EXCEPTION cancels the whole statement, so nothing is saved.
-- =====================================================================


-- ---------------------------------------------------------------------
-- T1 · Validate an investment before it is saved
--   * the round must be 'raising'
--   * the investment date must be inside the round's dates
--   * the amount must be at least the minimum, unless it is exactly
--     what is left (the last investor may take the remainder)
--   * the amount cannot be more than what is left
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION validate_investment() RETURNS trigger AS $$
DECLARE
  r          funding_rounds%ROWTYPE;
  raised     NUMERIC;
  remaining  NUMERIC;
BEGIN
  SELECT * INTO r FROM funding_rounds WHERE id = NEW.round_id;

  IF r.status <> 'raising' THEN
    RAISE EXCEPTION 'This round is not open for investment.';
  END IF;

  IF NEW.created_at::date NOT BETWEEN r.opens_at AND r.closes_at THEN
    RAISE EXCEPTION 'This round accepts investments from % to %.', r.opens_at, r.closes_at;
  END IF;

  SELECT COALESCE(SUM(amount), 0) INTO raised
  FROM paid_investments
  WHERE round_id = NEW.round_id;
  remaining := r.funding_goal - raised;

  IF NEW.amount > remaining THEN
    RAISE EXCEPTION 'Only % tenge is left in this round.', to_char(remaining, 'FM999,999,999,990');
  END IF;

  IF NEW.amount < r.min_investment AND NEW.amount <> remaining THEN
    RAISE EXCEPTION 'The minimum investment in this round is % tenge.', to_char(r.min_investment, 'FM999,999,999,990');
  END IF;

  RETURN NEW;   -- BEFORE trigger: returning NEW lets the row be saved
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_investments_validate
BEFORE INSERT ON investments
FOR EACH ROW
EXECUTE FUNCTION validate_investment();


-- ---------------------------------------------------------------------
-- T2 · Before a payment becomes successful, make sure the round still
--      has room for it. The round row is locked (FOR UPDATE) first, so
--      two payments arriving at the same moment are checked one after
--      the other and cannot both slip past the goal.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION check_round_capacity() RETURNS trigger AS $$
DECLARE
  inv     investments%ROWTYPE;
  r       funding_rounds%ROWTYPE;
  raised  NUMERIC;
BEGIN
  -- Already successful before this update: nothing new to check
  IF TG_OP = 'UPDATE' AND OLD.status = 'success' THEN
    RETURN NEW;
  END IF;

  SELECT * INTO inv FROM investments WHERE id = NEW.investment_id;
  SELECT * INTO r FROM funding_rounds WHERE id = inv.round_id FOR UPDATE;

  IF r.status <> 'raising' THEN
    RAISE EXCEPTION 'This round is no longer raising. You were not charged.';
  END IF;

  SELECT COALESCE(SUM(amount), 0) INTO raised
  FROM paid_investments
  WHERE round_id = r.id;

  IF raised + inv.amount > r.funding_goal THEN
    RAISE EXCEPTION 'The round filled up before your payment. You were not charged.';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_payments_check_capacity
BEFORE INSERT OR UPDATE OF status ON payments
FOR EACH ROW
WHEN (NEW.status = 'success')
EXECUTE FUNCTION check_round_capacity();


-- ---------------------------------------------------------------------
-- T3 · After a successful payment, mark the round 'funded' if the
--      successful payments now add up to the goal.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION mark_round_funded() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.status = 'success' THEN
    RETURN NULL;
  END IF;

  UPDATE funding_rounds r
  SET status = 'funded'
  WHERE r.id = (SELECT round_id FROM investments WHERE id = NEW.investment_id)
    AND r.status = 'raising'
    AND (SELECT SUM(amount) FROM paid_investments WHERE round_id = r.id) >= r.funding_goal;

  RETURN NULL;   -- the return value of an AFTER trigger is ignored
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_payments_mark_round_funded
AFTER INSERT OR UPDATE OF status ON payments
FOR EACH ROW
WHEN (NEW.status = 'success')
EXECUTE FUNCTION mark_round_funded();


-- ---------------------------------------------------------------------
-- T4 · After a successful payment, issue the ownership certificate.
--      Number format: ORT-<year>-<payment id>, e.g. ORT-2026-000123.
--      Together with the composite foreign key on certificates, this
--      means: no certificate without a successful payment, and no
--      successful payment without a certificate.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION issue_certificate() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.status = 'success' THEN
    RETURN NULL;
  END IF;

  INSERT INTO certificates (payment_id, certificate_no, issued_at)
  VALUES (
    NEW.id,
    'ORT-' || to_char(NEW.paid_at, 'YYYY') || '-' || lpad(NEW.id::text, 6, '0'),
    NEW.paid_at
  );

  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_payments_issue_certificate
AFTER INSERT OR UPDATE OF status ON payments
FOR EACH ROW
WHEN (NEW.status = 'success')
EXECUTE FUNCTION issue_certificate();


-- ---------------------------------------------------------------------
-- T5 · Log every status change of a round in round_status_history.
--      The time recorded is the time of the event that caused the change:
--        created            → when the round was created
--        approved/rejected  → when the admin reviewed it
--        funded             → when the last successful payment arrived
--        closed             → the deadline, or now if closed early
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION log_round_status() RETURNS trigger AS $$
DECLARE
  previous  TEXT;          -- NULL when the round is new
  happened  TIMESTAMPTZ;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF OLD.status = NEW.status THEN
      RETURN NULL;   -- the status did not really change
    END IF;
    previous := OLD.status;
  END IF;

  happened := CASE
    WHEN TG_OP = 'INSERT' THEN NEW.created_at
    WHEN NEW.status IN ('raising', 'rejected') THEN COALESCE(NEW.reviewed_at, now())
    WHEN NEW.status = 'funded' THEN
      COALESCE((SELECT MAX(paid_at) FROM paid_investments WHERE round_id = NEW.id), now())
    WHEN NEW.status = 'closed' THEN LEAST(now(), (NEW.closes_at + 1)::timestamptz)
    ELSE now()
  END;

  INSERT INTO round_status_history (round_id, old_status, new_status, changed_at)
  VALUES (NEW.id, previous, NEW.status, happened);

  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_rounds_log_status
AFTER INSERT OR UPDATE OF status ON funding_rounds
FOR EACH ROW
EXECUTE FUNCTION log_round_status();
