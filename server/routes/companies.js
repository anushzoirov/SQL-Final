// =====================================================================
// routes/companies.js — the marketplace and the business side
//
//   GET  /api/companies              list with search, filters, sorting, paging
//   GET  /api/companies/:id          one company, its current round and past rounds
//   GET  /api/stats                  numbers for the home page
//   POST /api/companies              a business creates its company + first round
//   PUT  /api/companies/mine         a business edits its company description
//   POST /api/companies/mine/rounds  a business starts its next round
//   GET  /api/dashboard              the business's company, rounds and investors
// =====================================================================

const express = require('express');
const pool = require('../db');
const { businessOnly } = require('../middleware/auth');
const { validateCompany, validateRound, hasErrors } = require('../lib/validate');

const router = express.Router();

// Sorting options the browser may ask for → fixed SQL (user text never goes into SQL)
const SORTS = {
  recommended: 'featured DESC, (status = \'raising\') DESC, progress_pct DESC, id',
  newest: 'opens_at DESC, id DESC',
  raised_desc: 'raised DESC, id',
  raised_asc: 'raised ASC, id',
  valuation_desc: 'valuation DESC, id',
  valuation_asc: 'valuation ASC, id',
  progress_desc: 'progress_pct DESC, id',
  name_asc: 'name ASC',
  name_desc: 'name DESC',
};
const STATUSES = ['raising', 'funded', 'closed'];

// GET /api/companies?q=&industry=&city_id=&status=&sort=&limit=&offset=
router.get('/companies', async (req, res) => {
  // Values go in `params` ($1, $2, …), so user input is never pasted into
  // the SQL text (this prevents SQL injection).
  const where = [];
  const params = [];
  const add = (sql, value) => { params.push(value); where.push(sql.replaceAll('?', `$${params.length}`)); };

  if (req.query.q) add('(name ILIKE ? OR tagline ILIKE ? OR city ILIKE ?)', `%${req.query.q}%`);
  if (req.query.industry) add('industry = ?', String(req.query.industry));
  if (req.query.city_id) add('city_id = ?', Number(req.query.city_id));
  if (STATUSES.includes(req.query.status)) add('status = ?', req.query.status);

  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  const order = SORTS[req.query.sort] || SORTS.recommended;
  const limit = Math.min(Math.max(Number(req.query.limit) || 24, 1), 60);
  const offset = Math.max(Number(req.query.offset) || 0, 0);

  const [list, count] = await Promise.all([
    pool.query(`SELECT * FROM company_cards ${whereSql} ORDER BY ${order} LIMIT ${limit} OFFSET ${offset}`, params),
    pool.query(`SELECT COUNT(*) AS total FROM company_cards ${whereSql}`, params),
  ]);
  res.json({ companies: list.rows, total: count.rows[0].total });
});

// GET /api/stats — numbers and the industry chart on the home page
router.get('/stats', async (req, res) => {
  const [totals, industries] = await Promise.all([
    pool.query(
      `SELECT (SELECT COUNT(*) FROM company_cards WHERE status = 'raising') AS raising,
              (SELECT COUNT(*) FROM paid_investments)                      AS investments,
              (SELECT COALESCE(SUM(amount), 0) FROM paid_investments)      AS total_raised`
    ),
    pool.query(
      `SELECT c.industry, SUM(pi.amount) AS raised
       FROM paid_investments pi
       JOIN companies c ON c.id = pi.company_id
       GROUP BY c.industry
       ORDER BY raised DESC`
    ),
  ]);
  res.json({ ...totals.rows[0], industries: industries.rows });
});

// GET /api/companies/:id
router.get('/companies/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(404).json({ error: 'Company not found.' });

  const company = await pool.query('SELECT * FROM company_cards WHERE id = $1', [id]);
  if (company.rowCount === 0) return res.status(404).json({ error: 'Company not found.' });

  // All public rounds of the company, newest first (funding history)
  const rounds = await pool.query(
    `SELECT round_id, round_number, stage, display_status AS status, funding_goal, valuation,
            raised, investor_count, progress_pct, opens_at, closes_at
     FROM round_progress
     WHERE company_id = $1 AND status IN ('raising', 'funded', 'closed')
     ORDER BY round_number DESC`,
    [id]
  );
  res.json({ company: company.rows[0], rounds: rounds.rows });
});

// POST /api/companies — a business creates its company and its first round
// in one transaction: either both are saved or neither.
router.post('/companies', businessOnly, async (req, res) => {
  const company = validateCompany(req.body);
  const round = validateRound(req.body);
  const errors = { ...company.errors, ...round.errors };
  if (hasErrors(errors)) return res.status(400).json({ error: 'Check the form.', fields: errors });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const c = company.data;
    const created = await client.query(
      `INSERT INTO companies (owner_id, name, industry, city_id, tagline, description, founded_year, employees)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id`,
      [req.user.id, c.name, c.industry, c.city_id, c.tagline, c.description, c.founded_year, c.employees]
    );
    const companyId = created.rows[0].id;
    await insertRound(client, companyId, 1, round.data);
    await client.query('COMMIT');
    res.status(201).json({ company_id: companyId });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

// The round waits for an admin (status 'under_review' is the default).
// The dates are set again when the admin approves it.
function insertRound(db, companyId, number, r) {
  return db.query(
    `INSERT INTO funding_rounds (company_id, round_number, stage, use_of_funds, funding_goal, valuation,
                                 min_investment, opens_at, closes_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, CURRENT_DATE, CURRENT_DATE + $8::int)
     RETURNING id`,
    [companyId, number, r.stage, r.use_of_funds, r.funding_goal, r.valuation, r.min_investment, r.duration_days]
  );
}

// PUT /api/companies/mine — edit the description of the company.
// Money terms belong to rounds and cannot change once investors joined.
router.put('/companies/mine', businessOnly, async (req, res) => {
  const { data, errors } = validateCompany(req.body);
  if (hasErrors(errors)) return res.status(400).json({ error: 'Check the form.', fields: errors });

  const result = await pool.query(
    `UPDATE companies
     SET name = $2, industry = $3, city_id = $4, tagline = $5, description = $6, founded_year = $7, employees = $8
     WHERE owner_id = $1
     RETURNING id`,
    [req.user.id, data.name, data.industry, data.city_id, data.tagline, data.description, data.founded_year, data.employees]
  );
  if (result.rowCount === 0) return res.status(404).json({ error: 'You do not have a company yet.' });
  res.json({ ok: true });
});

// POST /api/companies/mine/rounds — the next round. The partial unique
// index rounds_one_open_per_company refuses it while another round is
// still open or waiting for review.
router.post('/companies/mine/rounds', businessOnly, async (req, res) => {
  const { data, errors } = validateRound(req.body);
  if (hasErrors(errors)) return res.status(400).json({ error: 'Check the form.', fields: errors });

  const company = await pool.query(
    `SELECT c.id, COALESCE(MAX(r.round_number), 0) + 1 AS next_number
     FROM companies c
     LEFT JOIN funding_rounds r ON r.company_id = c.id
     WHERE c.owner_id = $1
     GROUP BY c.id`,
    [req.user.id]
  );
  if (company.rowCount === 0) return res.status(404).json({ error: 'You do not have a company yet.' });
  const { id, next_number: nextNumber } = company.rows[0];
  await insertRound(pool, id, nextNumber, data);
  res.status(201).json({ ok: true });
});

// GET /api/dashboard — the business's company, all its rounds, and the
// investors of its latest round
router.get('/dashboard', businessOnly, async (req, res) => {
  const company = await pool.query(
    `SELECT c.*, ci.name_en AS city, ci.name_ru AS city_ru
     FROM companies c JOIN cities ci ON ci.id = c.city_id
     WHERE c.owner_id = $1`,
    [req.user.id]
  );
  if (company.rowCount === 0) return res.json({ company: null, rounds: [], investments: [] });

  const rounds = await pool.query(
    'SELECT * FROM round_progress WHERE company_id = $1 ORDER BY round_number DESC',
    [company.rows[0].id]
  );
  const latest = rounds.rows[0];
  const investments = latest
    ? await pool.query(
      `SELECT pi.investment_id, pi.amount, pi.equity_pct, pi.paid_at,
              u.first_name, u.last_name, u.phone, u.email
       FROM paid_investments pi
       JOIN users u ON u.id = pi.investor_id
       WHERE pi.round_id = $1
       ORDER BY pi.paid_at DESC`,
      [latest.round_id]
    )
    : { rows: [] };
  res.json({ company: company.rows[0], rounds: rounds.rows, investments: investments.rows });
});

module.exports = router;
