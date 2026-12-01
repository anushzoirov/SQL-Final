// =====================================================================
// routes/watchlist.js — companies an investor saved (stored in the
// watchlist table, a many-to-many link between users and companies)
//
//   GET    /api/watchlist              saved companies (as marketplace cards)
//   PUT    /api/watchlist/:companyId   save a company
//   DELETE /api/watchlist/:companyId   remove it
// =====================================================================

const express = require('express');
const pool = require('../db');
const { investorOnly } = require('../middleware/auth');

const router = express.Router();

router.get('/', investorOnly, async (req, res) => {
  const ids = await pool.query(
    'SELECT company_id FROM watchlist WHERE user_id = $1 ORDER BY added_at DESC',
    [req.user.id]
  );
  const companies = await pool.query(
    `SELECT cc.*
     FROM watchlist w
     JOIN company_cards cc ON cc.id = w.company_id
     WHERE w.user_id = $1
     ORDER BY w.added_at DESC`,
    [req.user.id]
  );
  res.json({ ids: ids.rows.map((r) => r.company_id), companies: companies.rows });
});

// ON CONFLICT DO NOTHING: saving twice is harmless (the primary key
// (user_id, company_id) would otherwise refuse the duplicate)
router.put('/:companyId', investorOnly, async (req, res) => {
  await pool.query(
    'INSERT INTO watchlist (user_id, company_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
    [req.user.id, Number(req.params.companyId)]
  );
  res.json({ ok: true });
});

router.delete('/:companyId', investorOnly, async (req, res) => {
  await pool.query('DELETE FROM watchlist WHERE user_id = $1 AND company_id = $2', [req.user.id, Number(req.params.companyId)]);
  res.json({ ok: true });
});

module.exports = router;
