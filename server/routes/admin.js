// =====================================================================
// routes/admin.js — the admin panel API (admin accounts only)
//
// Every query comes from database/queries/admin_queries.sql.
//
//   GET  /api/admin/overview              numbers and charts for the overview page
//   GET  /api/admin/investments           live list of investments
//   GET  /api/admin/rounds                rounds by status (paged)
//   GET  /api/admin/rounds/:id            one round: details, history, investors
//   POST /api/admin/rounds/:id/approve    approve a round under review
//   POST /api/admin/rounds/:id/reject     reject it
//   POST /api/admin/rounds/close-expired  close raising rounds past their deadline
//   GET  /api/admin/users                 users (paged, search, sort)
//   GET  /api/admin/users/:id             one user with investments and referrals
//   POST /api/admin/users/:id/active      deactivate / reactivate a user
//   GET  /api/admin/companies             companies (paged)
//   GET  /api/admin/insights              the "one query per SQL topic" page
//   GET  /api/admin/lookups               industries and statuses for filters
// =====================================================================

const express = require('express');
const pool = require('../db');
const { adminOnly } = require('../middleware/auth');
const { loadQueries } = require('../lib/queries');

const router = express.Router();
const Q = loadQueries('admin_queries.sql');
router.use(adminOnly);

const run = async (name, params = []) => (await pool.query(Q[name].sql, params)).rows;
const orNull = (v) => (v === undefined || v === '' ? null : String(v));
const paging = (query, max = 100) => ({
  limit: Math.min(Math.max(Number(query.limit) || 25, 1), max),
  offset: Math.max(Number(query.offset) || 0, 0),
});

router.get('/overview', async (req, res) => {
  const [kpis, months, industries, regions, methods, statuses, latest] = await Promise.all([
    run('kpis'), run('revenue_by_month'), run('revenue_by_industry'), run('invested_by_region'),
    run('payment_methods'), run('rounds_by_status'), run('live_investments', [null, 8]),
  ]);
  res.json({ kpis: kpis[0], months, industries, regions, methods, statuses, latest });
});

router.get('/investments', async (req, res) => {
  const status = ['success', 'pending', 'failed'].includes(req.query.status) ? req.query.status : null;
  res.json({ investments: await run('live_investments', [status, paging(req.query, 200).limit]) });
});

router.get('/rounds', async (req, res) => {
  const { limit, offset } = paging(req.query);
  const status = orNull(req.query.status);
  const q = orNull(req.query.q);
  const [rounds, count] = await Promise.all([run('rounds_list', [status, q, limit, offset]), run('rounds_count', [status, q])]);
  res.json({ rounds, total: count[0].total });
});

router.post('/rounds/close-expired', async (req, res) => {
  const closed = await run('close_expired_rounds');
  res.json({ closed: closed.length });
});

router.get('/rounds/:id', async (req, res) => {
  const id = Number(req.params.id);
  const [round, history, investors] = await Promise.all([run('round_detail', [id]), run('round_history', [id]), run('round_investors', [id])]);
  if (round.length === 0) return res.status(404).json({ error: 'Round not found.' });
  res.json({ round: round[0], history, investors });
});

router.post('/rounds/:id/approve', async (req, res) => {
  const done = await run('approve_round', [Number(req.params.id), req.user.id]);
  if (done.length === 0) return res.status(400).json({ error: 'Only rounds under review can be approved.' });
  res.json({ ok: true });
});

router.post('/rounds/:id/reject', async (req, res) => {
  const done = await run('reject_round', [Number(req.params.id), req.user.id]);
  if (done.length === 0) return res.status(400).json({ error: 'Only rounds under review can be rejected.' });
  res.json({ ok: true });
});

router.get('/users', async (req, res) => {
  const { limit, offset } = paging(req.query);
  const role = orNull(req.query.role);
  const q = orNull(req.query.q);
  const sort = ['newest', 'invested', 'name'].includes(req.query.sort) ? req.query.sort : 'newest';
  const [users, count] = await Promise.all([run('users_list', [role, q, sort, limit, offset]), run('users_count', [role, q])]);
  res.json({ users, total: count[0].total });
});

router.get('/users/:id', async (req, res) => {
  const id = Number(req.params.id);
  const [user, investments, referrals, company] = await Promise.all([
    run('user_detail', [id]), run('user_investments', [id]), run('user_referrals', [id]), run('user_company', [id]),
  ]);
  if (user.length === 0) return res.status(404).json({ error: 'User not found.' });
  res.json({ user: user[0], investments, referrals, company: company[0] || null });
});

router.post('/users/:id/active', async (req, res) => {
  const done = await run('set_user_active', [Number(req.params.id), req.body.active === true]);
  if (done.length === 0) return res.status(400).json({ error: 'Admin accounts cannot be changed here.' });
  res.json(done[0]);
});

router.get('/companies', async (req, res) => {
  const { limit, offset } = paging(req.query);
  const industry = orNull(req.query.industry);
  const q = orNull(req.query.q);
  const [companies, count] = await Promise.all([run('companies_list', [industry, q, limit, offset]), run('companies_count', [industry, q])]);
  res.json({ companies, total: count[0].total });
});

// Each insight is returned with its title, topics and the SQL text itself,
// so the admin page can show the query next to its result.
const INSIGHTS = ['top_investors', 'companies_above_average', 'watched_never_invested', 'food_and_tech_investors',
  'recent_activity', 'referral_leaders', 'round_growth', 'regions_coverage', 'sleeping_investors', 'fee_promo_effect'];

router.get('/insights', async (req, res) => {
  const results = await Promise.all(INSIGHTS.map(async (name) => {
    const started = Date.now();
    const rows = await run(name);
    return { name, title: Q[name].title, topics: Q[name].topics, sql: Q[name].sql, rows, ms: Date.now() - started };
  }));
  res.json({ insights: results });
});

router.get('/lookups', async (req, res) => {
  const [industries, statuses] = await Promise.all([
    pool.query('SELECT code, name_en FROM industries ORDER BY name_en'),
    pool.query('SELECT code, name FROM round_statuses'),
  ]);
  res.json({ industries: industries.rows, statuses: statuses.rows });
});

module.exports = router;
