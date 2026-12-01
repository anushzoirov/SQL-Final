// =====================================================================
// app.js — the ORTAQ server (Node.js + Express + PostgreSQL)
// It serves the API under /api and the website from the web/ folder,
// so everything runs at http://localhost:3000
//
// Routes live in routes/, one file per area:
//   auth.js         register, log in, profile
//   lookups.js      lists for forms (industries, cities, …)
//   companies.js    marketplace, company page, business dashboard
//   investments.js  investing, payments, portfolio, certificates
//   watchlist.js    saved companies
//   admin.js        the admin panel
// =====================================================================

const path = require('path');
const express = require('express');
const cors = require('cors');
const { friendlyDbError } = require('./lib/db-errors');

const app = express();
const PORT = process.env.PORT || 3000;
const SITE = path.join(__dirname, '..', 'web');

// Which other websites may call this API from the browser (localhost is always allowed)
const allowed = (process.env.FRONTEND_ORIGIN || '').split(',').map((s) => s.trim()).filter(Boolean);
app.use(cors({
  origin: (origin, done) => {
    done(null, !origin || allowed.includes(origin) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin));
  },
}));
app.use(express.json({ limit: '100kb' }));

// ---------------------------------------------------------------------
// API
// ---------------------------------------------------------------------
app.get('/api/health', (req, res) => res.json({ ok: true }));
app.use('/api/auth', require('./routes/auth'));
app.use('/api/lookups', require('./routes/lookups'));
app.use('/api/watchlist', require('./routes/watchlist'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api', require('./routes/companies'));
app.use('/api', require('./routes/investments'));
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found.' }));

// ---------------------------------------------------------------------
// Website: everything in web/ is public (never the server folder or .env).
// "extensions" lets /marketplace work as well as /marketplace.html.
// ---------------------------------------------------------------------
app.use(express.static(SITE, { extensions: ['html'] }));

// Anything that throws ends up here instead of crashing the server.
// Errors from database rules (constraints, triggers) get a clear message.
app.use((err, req, res, next) => {
  const friendly = friendlyDbError(err);
  if (friendly) return res.status(friendly.status).json(friendly.body);
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on the server. Please try again.' });
});

app.listen(PORT, () => console.log(`ORTAQ running at http://localhost:${PORT}`));
