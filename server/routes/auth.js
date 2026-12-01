// =====================================================================
// routes/auth.js — register, log in, "who am I", profile, password
// =====================================================================

const express = require('express');
const bcrypt = require('bcryptjs');
const pool = require('../db');
const { createToken, requireAuth } = require('../middleware/auth');
const { validateRegistration, validatePerson, hasErrors } = require('../lib/validate');

const router = express.Router();

// The fields of a user that are safe to send to the browser (never the password hash)
const PUBLIC_USER = 'id, role, first_name, last_name, middle_name, email, phone, city_id';

// POST /api/auth/register
router.post('/register', async (req, res) => {
  const { data, errors } = validateRegistration(req.body);
  if (hasErrors(errors)) return res.status(400).json({ error: 'Check the form.', fields: errors });

  // A duplicate email or phone is refused by the UNIQUE constraints;
  // lib/db-errors.js turns that into a message next to the field.
  const hash = await bcrypt.hash(data.password, 10);
  const result = await pool.query(
    `INSERT INTO users (role, first_name, last_name, middle_name, email, phone, birth_date, city_id, password_hash)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     RETURNING ${PUBLIC_USER}`,
    [data.role, data.first_name, data.last_name, data.middle_name, data.email, data.phone, data.birth_date, data.city_id, hash]
  );
  const user = result.rows[0];
  res.status(201).json({ token: createToken(user), user });
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');

  const result = await pool.query(`SELECT ${PUBLIC_USER}, password_hash, is_active FROM users WHERE email = $1`, [email]);
  const row = result.rows[0];
  // Same message whether the email or the password is wrong, so nobody can test which emails exist
  if (!row || !(await bcrypt.compare(password, row.password_hash))) {
    return res.status(401).json({ error: 'Wrong email or password.' });
  }
  if (!row.is_active) return res.status(403).json({ error: 'This account has been deactivated.' });

  delete row.password_hash;
  delete row.is_active;
  res.json({ token: createToken(row), user: row });
});

// GET /api/auth/me
router.get('/me', requireAuth(), async (req, res) => {
  const result = await pool.query(`SELECT ${PUBLIC_USER}, birth_date FROM users WHERE id = $1`, [req.user.id]);
  if (result.rowCount === 0) return res.status(404).json({ error: 'Account not found.' });
  res.json({ user: result.rows[0] });
});

// PUT /api/auth/me — profile page: name, phone, date of birth, city.
// The email is the login, and the role cannot change.
router.put('/me', requireAuth(), async (req, res) => {
  const { data, errors } = validatePerson(req.body);
  if (hasErrors(errors)) return res.status(400).json({ error: 'Check the form.', fields: errors });

  const result = await pool.query(
    `UPDATE users
     SET first_name = $2, last_name = $3, middle_name = $4, phone = $5, birth_date = $6, city_id = $7
     WHERE id = $1
     RETURNING ${PUBLIC_USER}, birth_date`,
    [req.user.id, data.first_name, data.last_name, data.middle_name, data.phone, data.birth_date, data.city_id]
  );
  if (result.rowCount === 0) return res.status(404).json({ error: 'Account not found.' });
  res.json({ user: result.rows[0] });
});

// PUT /api/auth/password  { current_password, new_password }
router.put('/password', requireAuth(), async (req, res) => {
  const current = String(req.body.current_password || '');
  const next = String(req.body.new_password || '');
  const result = await pool.query('SELECT password_hash FROM users WHERE id = $1', [req.user.id]);
  if (result.rowCount === 0) return res.status(404).json({ error: 'Account not found.' });

  if (!(await bcrypt.compare(current, result.rows[0].password_hash))) {
    return res.status(400).json({ error: 'Check the form.', fields: { current_password: 'The current password is wrong.' } });
  }
  if (next.length < 8) {
    return res.status(400).json({ error: 'Check the form.', fields: { new_password: 'Use at least 8 characters.' } });
  }
  await pool.query('UPDATE users SET password_hash = $2 WHERE id = $1', [req.user.id, await bcrypt.hash(next, 10)]);
  res.json({ ok: true });
});

module.exports = router;
