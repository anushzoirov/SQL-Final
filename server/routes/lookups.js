// =====================================================================
// routes/lookups.js — the lookup lists for forms and filters
// GET /api/lookups → industries, cities (with region), stages, payment methods
// =====================================================================

const express = require('express');
const pool = require('../db');

const router = express.Router();

router.get('/', async (req, res) => {
  const [industries, cities, stages, methods] = await Promise.all([
    pool.query('SELECT code, name_en, name_ru FROM industries ORDER BY name_en'),
    pool.query(
      `SELECT ci.id, ci.name_en, ci.name_ru, r.name_en AS region
       FROM cities ci JOIN regions r ON r.id = ci.region_id
       ORDER BY ci.name_en`
    ),
    pool.query('SELECT code, name FROM company_stages'),
    pool.query('SELECT code, name FROM payment_methods'),
  ]);
  res.json({
    industries: industries.rows,
    cities: cities.rows,
    stages: stages.rows,
    payment_methods: methods.rows,
  });
});

module.exports = router;
