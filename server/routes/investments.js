// =====================================================================
// routes/investments.js — investing, the demo payment, the portfolio
//
//   POST /api/investments                   create an investment + a pending payment
//   GET  /api/payments/:reference           details for the payment page
//   POST /api/payments/:reference/confirm   the demo bank: pay or cancel
//   POST /api/investments/:id/retry         a new payment attempt after a failed one
//   GET  /api/investments                   the investor's portfolio
//   GET  /api/investments/:id/certificate   the PDF certificate
//
// Most rules are enforced by the database itself (04_triggers.sql):
// the round must be raising, the amount must fit, the round cannot be
// overfunded, and the certificate is issued automatically.
// =====================================================================

const express = require('express');
const pool = require('../db');
const { investorOnly } = require('../middleware/auth');
const { writeCertificate } = require('../certificate/certificate');

const router = express.Router();
const METHODS = ['kaspi', 'card', 'bank_transfer'];

// POST /api/investments  { round_id, amount, method }
router.post('/investments', investorOnly, async (req, res) => {
  const roundId = Number(req.body.round_id);
  const amount = Number(req.body.amount);
  const method = METHODS.includes(req.body.method) ? req.body.method : 'kaspi';
  if (!Number.isInteger(amount) || amount <= 0) {
    return res.status(400).json({ error: 'Enter the amount in whole tenge.' });
  }

  // Investment and its first payment attempt are saved together.
  // Trigger T1 refuses the investment if the round does not accept it.
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const investment = await client.query(
      'INSERT INTO investments (investor_id, round_id, amount) VALUES ($1, $2, $3) RETURNING id',
      [req.user.id, roundId, amount]
    );
    const payment = await client.query(
      'INSERT INTO payments (investment_id, method) VALUES ($1, $2) RETURNING reference',
      [investment.rows[0].id, method]
    );
    await client.query('COMMIT');
    res.status(201).json({ reference: payment.rows[0].reference });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

// The payment row with everything the payment page shows (own payments only)
const PAYMENT_DETAILS = `
  SELECT p.reference, p.status, p.method, i.id AS investment_id, i.amount,
         ROUND(i.amount / r.valuation * 100, 5) AS equity_pct,
         c.id AS company_id, c.name AS company_name
  FROM payments p
  JOIN investments i    ON i.id = p.investment_id
  JOIN funding_rounds r ON r.id = i.round_id
  JOIN companies c      ON c.id = r.company_id
  WHERE p.reference = $1 AND i.investor_id = $2`;

// GET /api/payments/:reference
router.get('/payments/:reference', investorOnly, async (req, res) => {
  const result = await pool.query(PAYMENT_DETAILS, [req.params.reference, req.user.id]);
  if (result.rowCount === 0) return res.status(404).json({ error: 'Payment not found.' });
  res.json({ payment: result.rows[0] });
});

// POST /api/payments/:reference/confirm  { success: true | false }
// In real life the bank calls this. In the demo, the payment page does.
router.post('/payments/:reference/confirm', investorOnly, async (req, res) => {
  const found = await pool.query(PAYMENT_DETAILS, [req.params.reference, req.user.id]);
  const payment = found.rows[0];
  if (!payment) return res.status(404).json({ error: 'Payment not found.' });
  if (payment.status !== 'pending') return res.status(400).json({ error: 'This payment is already finished.' });

  if (req.body.success !== true) {
    await pool.query(`UPDATE payments SET status = 'failed' WHERE reference = $1`, [payment.reference]);
    return res.json({ status: 'failed' });
  }

  try {
    // Triggers T2–T4 run here: check the round has room, mark it funded
    // if this payment completes it, and issue the certificate.
    await pool.query(
      `UPDATE payments SET status = 'success', paid_at = now() WHERE reference = $1 AND status = 'pending'`,
      [payment.reference]
    );
  } catch (err) {
    if (err.code !== 'P0001') throw err;
    // The round filled up or closed: the payment did not go through
    await pool.query(`UPDATE payments SET status = 'failed' WHERE reference = $1`, [payment.reference]);
    return res.status(400).json({ error: err.message });
  }

  const certificate = await pool.query(
    `SELECT ce.certificate_no FROM certificates ce JOIN payments p ON p.id = ce.payment_id WHERE p.reference = $1`,
    [payment.reference]
  );
  res.json({ status: 'paid', investment_id: payment.investment_id, certificate_no: certificate.rows[0].certificate_no });
});

// POST /api/investments/:id/retry — start a new payment attempt.
// Allowed only while the investment has no successful payment.
router.post('/investments/:id/retry', investorOnly, async (req, res) => {
  const id = Number(req.params.id);
  const found = await pool.query(
    `SELECT i.id,
            EXISTS (SELECT 1 FROM payments p WHERE p.investment_id = i.id AND p.status = 'success') AS paid,
            (SELECT p.reference FROM payments p
             WHERE p.investment_id = i.id AND p.status = 'pending'
             ORDER BY p.created_at DESC LIMIT 1) AS pending_reference
     FROM investments i
     WHERE i.id = $1 AND i.investor_id = $2`,
    [id, req.user.id]
  );
  const investment = found.rows[0];
  if (!investment) return res.status(404).json({ error: 'Investment not found.' });
  if (investment.paid) return res.status(400).json({ error: 'This investment is already paid.' });
  if (investment.pending_reference) return res.json({ reference: investment.pending_reference });

  const method = METHODS.includes(req.body.method) ? req.body.method : 'kaspi';
  const payment = await pool.query(
    'INSERT INTO payments (investment_id, method) VALUES ($1, $2) RETURNING reference',
    [id, method]
  );
  res.status(201).json({ reference: payment.rows[0].reference });
});

// GET /api/investments — every investment of the logged-in investor.
// "status" is worked out from the payments: paid, pending or failed.
router.get('/investments', investorOnly, async (req, res) => {
  const result = await pool.query(
    `SELECT i.id, i.amount, i.created_at,
            ROUND(i.amount / r.valuation * 100, 5) AS equity_pct,
            r.round_number, rp.display_status AS round_status,
            c.id AS company_id, c.name AS company_name, c.industry, ci.name_en AS city,
            o.phone AS company_phone, o.email AS company_email,
            pi.paid_at, pi.certificate_no,
            CASE
              WHEN pi.investment_id IS NOT NULL THEN 'paid'
              WHEN EXISTS (SELECT 1 FROM payments p WHERE p.investment_id = i.id AND p.status = 'pending') THEN 'pending'
              ELSE 'failed'
            END AS status,
            (SELECT p.reference FROM payments p
             WHERE p.investment_id = i.id AND p.status = 'pending'
             ORDER BY p.created_at DESC LIMIT 1) AS pending_reference
     FROM investments i
     JOIN funding_rounds r   ON r.id = i.round_id
     JOIN round_progress rp  ON rp.round_id = r.id
     JOIN companies c        ON c.id = r.company_id
     JOIN cities ci          ON ci.id = c.city_id
     JOIN users o            ON o.id = c.owner_id
     LEFT JOIN paid_investments pi ON pi.investment_id = i.id
     WHERE i.investor_id = $1
     ORDER BY i.created_at DESC`,
    [req.user.id]
  );
  res.json({ investments: result.rows });
});

// GET /api/investments/:id/certificate — PDF ownership certificate (demo)
router.get('/investments/:id/certificate', investorOnly, async (req, res) => {
  const result = await pool.query(
    `SELECT pi.certificate_no, pi.paid_at AS issued_at, pi.amount, pi.equity_pct, pi.reference, pi.investment_id,
            c.name AS company_name, ci.name_en AS city, r.valuation,
            u.first_name || ' ' || u.last_name AS investor_name
     FROM paid_investments pi
     JOIN funding_rounds r ON r.id = pi.round_id
     JOIN companies c      ON c.id = pi.company_id
     JOIN cities ci        ON ci.id = c.city_id
     JOIN users u          ON u.id = pi.investor_id
     WHERE pi.investment_id = $1 AND pi.investor_id = $2`,
    [Number(req.params.id), req.user.id]
  );
  if (result.rowCount === 0) return res.status(404).json({ error: 'Certificate not found.' });

  const data = result.rows[0];
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="ORTAQ-certificate-${data.certificate_no}.pdf"`);
  writeCertificate(data, res);
});

module.exports = router;
