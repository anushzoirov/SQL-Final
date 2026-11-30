// =====================================================================
// server.js — the ORTAQ API server (Node.js + Express + PostgreSQL)
// Locally it also serves the website, so everything runs at
// http://localhost:3000
//
//   1. Setup (Express, CORS, JSON)
//   2. Login tokens (JWT)
//   3. Checking incoming data (never trust the browser)
//   4. Routes: register / login
//   5. Routes: companies, stats, dashboard
//   6. Routes: investing, demo payment, portfolio, certificate
//   7. PDF certificate
//   8. Website files and start
// =====================================================================

const path = require('path');
const fs = require('fs');
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const PDFDocument = require('pdfkit');
const pool = require('./db');


// =====================================================================
// 1. Setup
// =====================================================================

const app = express();
const PORT = process.env.PORT || 3000;
const SITE = path.join(__dirname, '..');

// Which websites may call this API from the browser (GitHub Pages + local development)
const allowed = (process.env.FRONTEND_ORIGIN || '').split(',').map((s) => s.trim()).filter(Boolean);
app.use(cors({
  origin: (origin, done) => {
    const ok = !origin || allowed.includes(origin) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
    done(null, ok);
  },
}));
app.use(express.json({ limit: '100kb' }));


// =====================================================================
// 2. Login tokens (JWT) and the middleware that protects routes
// =====================================================================

const SECRET = process.env.JWT_SECRET;
if (!SECRET) {
  console.error('JWT_SECRET is not set. Add it to server/.env');
  process.exit(1);
}

// A token that proves who the user is. Valid for 7 days.
function createToken(user) {
  return jwt.sign({ id: user.id, role: user.role }, SECRET, { expiresIn: '7d' });
}

// Only lets the request through if it carries a valid token.
// Optionally also checks the role ('investor' or 'business').
function requireAuth(role) {
  return (req, res, next) => {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) return res.status(401).json({ error: 'Please log in first.' });

    try {
      req.user = jwt.verify(token, SECRET);
    } catch {
      return res.status(401).json({ error: 'Your session has expired. Please log in again.' });
    }

    if (role && req.user.role !== role) {
      return res.status(403).json({ error: `This action is only for ${role} accounts.` });
    }
    next();
  };
}

const investorOnly = requireAuth('investor');
const businessOnly = requireAuth('business');


// =====================================================================
// 3. Checking incoming data. The browser checks forms too, but anyone
//    can skip the browser, so the server must never trust it.
// =====================================================================

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_RE = /^\+7\d{10}$/;
const INDUSTRIES = ['food', 'tech', 'health', 'education', 'energy', 'agriculture',
  'retail', 'tourism', 'logistics', 'construction'];
const STAGES = ['early', 'growth', 'expansion'];

function ageFrom(birthDate) {
  const b = new Date(birthDate);
  if (Number.isNaN(b.getTime())) return -1;
  const now = new Date();
  let age = now.getFullYear() - b.getFullYear();
  const beforeBirthday = now.getMonth() < b.getMonth() ||
    (now.getMonth() === b.getMonth() && now.getDate() < b.getDate());
  if (beforeBirthday) age -= 1;
  return age;
}

const text = (v) => (typeof v === 'string' ? v.trim() : '');
const int = (v) => (Number.isInteger(Number(v)) ? Number(v) : NaN);

function validateRegistration(body) {
  const data = {
    role: body.role,
    full_name: text(body.full_name),
    email: text(body.email).toLowerCase(),
    phone: text(body.phone).replace(/[\s()-]/g, ''),
    birth_date: text(body.birth_date),
    password: typeof body.password === 'string' ? body.password : '',
  };
  const errors = {};
  if (!['investor', 'business'].includes(data.role)) errors.role = 'Choose investor or business.';
  if (data.full_name.length < 2) errors.full_name = 'Please enter your full name.';
  if (!EMAIL_RE.test(data.email)) errors.email = 'Enter an email like name@mail.kz.';
  if (!PHONE_RE.test(data.phone)) errors.phone = 'Enter a phone number like +7 701 234 56 78.';
  const age = ageFrom(data.birth_date);
  if (age < 18 || age > 120) errors.birth_date = 'You must be at least 18 years old.';
  if (data.password.length < 8) errors.password = 'Use at least 8 characters.';
  return { data, errors };
}

function validateListing(body) {
  const data = {
    name: text(body.name),
    industry: body.industry,
    city: text(body.city),
    stage: body.stage,
    tagline: text(body.tagline),
    description: text(body.description),
    use_of_funds: text(body.use_of_funds),
    funding_goal: int(body.funding_goal),
    valuation: int(body.valuation),
    min_investment: int(body.min_investment),
    founded: body.founded ? int(body.founded) : null,
    employees: body.employees ? int(body.employees) : null,
  };
  const errors = {};
  if (data.name.length < 2) errors.name = 'Please enter the company name.';
  if (!INDUSTRIES.includes(data.industry)) errors.industry = 'Choose an industry.';
  if (data.city.length < 2) errors.city = 'Please enter the city.';
  if (!STAGES.includes(data.stage)) errors.stage = 'Choose a stage.';
  if (data.tagline.length < 10 || data.tagline.length > 80) errors.tagline = 'Write 10–80 characters.';
  if (data.description.length < 50) errors.description = 'Write at least 50 characters.';
  if (data.use_of_funds.length < 20) errors.use_of_funds = 'Write at least 20 characters.';
  if (!(data.funding_goal >= 1000000)) errors.funding_goal = 'The goal must be at least ₸1,000,000.';
  if (!(data.valuation > data.funding_goal)) errors.valuation = 'Valuation must be higher than the goal.';
  const equity = (data.funding_goal / data.valuation) * 100;
  if (!errors.valuation && (equity < 1 || equity > 49)) {
    errors.valuation = 'Equity offered must be between 1% and 49%.';
  }
  if (!(data.min_investment >= 1000) || data.min_investment > data.funding_goal) {
    errors.min_investment = 'Minimum investment must be between ₸1,000 and the goal.';
  }
  return { data, errors };
}


// =====================================================================
// 4. Register, log in, "who am I"
// =====================================================================

// The fields of a user that are safe to send to the browser (never the password hash)
const PUBLIC_USER = 'id, role, full_name, email, phone';

app.get('/api/health', (req, res) => res.json({ ok: true }));

app.post('/api/auth/register', async (req, res) => {
  const { data, errors } = validateRegistration(req.body);
  if (Object.keys(errors).length > 0) return res.status(400).json({ error: 'Check the form.', fields: errors });

  const taken = await pool.query('SELECT 1 FROM users WHERE email = $1', [data.email]);
  if (taken.rowCount > 0) {
    return res.status(409).json({ error: 'Check the form.', fields: { email: 'An account with this email already exists.' } });
  }

  const hash = await bcrypt.hash(data.password, 10);
  const result = await pool.query(
    `INSERT INTO users (role, full_name, email, phone, birth_date, password_hash)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING ${PUBLIC_USER}`,
    [data.role, data.full_name, data.email, data.phone, data.birth_date, hash]
  );
  const user = result.rows[0];
  res.status(201).json({ token: createToken(user), user });
});

app.post('/api/auth/login', async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');

  const result = await pool.query(`SELECT ${PUBLIC_USER}, password_hash FROM users WHERE email = $1`, [email]);
  const row = result.rows[0];
  // Same message whether the email or the password is wrong, so nobody can test which emails exist
  if (!row || !(await bcrypt.compare(password, row.password_hash))) {
    return res.status(401).json({ error: 'Wrong email or password.' });
  }

  delete row.password_hash;
  res.json({ token: createToken(row), user: row });
});

app.get('/api/auth/me', requireAuth(), async (req, res) => {
  const result = await pool.query(`SELECT ${PUBLIC_USER}, birth_date FROM users WHERE id = $1`, [req.user.id]);
  if (result.rowCount === 0) return res.status(404).json({ error: 'Account not found.' });
  res.json({ user: result.rows[0] });
});

// PUT /api/auth/me — profile page: change name, phone, date of birth
// (the email is the login, so it stays the same)
app.put('/api/auth/me', requireAuth(), async (req, res) => {
  const current = await pool.query('SELECT role, email FROM users WHERE id = $1', [req.user.id]);
  if (current.rowCount === 0) return res.status(404).json({ error: 'Account not found.' });

  // Reuse the registration checks; role, email and password are not changed here
  const { data, errors } = validateRegistration({
    ...req.body, role: current.rows[0].role, email: current.rows[0].email, password: 'unchanged',
  });
  if (Object.keys(errors).length > 0) return res.status(400).json({ error: 'Check the form.', fields: errors });

  const result = await pool.query(
    `UPDATE users SET full_name = $2, phone = $3, birth_date = $4 WHERE id = $1
     RETURNING ${PUBLIC_USER}, birth_date`,
    [req.user.id, data.full_name, data.phone, data.birth_date]
  );
  res.json({ user: result.rows[0] });
});

// PUT /api/auth/password  { current_password, new_password }
app.put('/api/auth/password', requireAuth(), async (req, res) => {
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


// =====================================================================
// 5. Companies: browse, view one, create, dashboard, stats
// =====================================================================

const COVERS = ['wheat', 'sage', 'slate', 'clay', 'plum', 'moss'];

// Simulated review: listings waiting longer than one minute are approved automatically.
async function approvePending() {
  await pool.query(
    `UPDATE companies SET status = 'raising', approved_at = now()
     WHERE status = 'under_review' AND created_at < now() - interval '1 minute'`
  );
}

// Sorting options the browser may ask for → safe SQL (never put user text into SQL directly)
const SORTS = {
  newest: 'created_at DESC',
  raised_desc: 'raised DESC',
  raised_asc: 'raised ASC',
  valuation_desc: 'valuation DESC',
  valuation_asc: 'valuation ASC',
  name_asc: 'name ASC',
  name_desc: 'name DESC',
  progress_desc: '(raised::float / funding_goal) DESC',
};

// GET /api/companies?q=&industry=&city=&status=&sort=
app.get('/api/companies', async (req, res) => {
  await approvePending();

  // Values go in `params` ($1, $2, …), so user input is never pasted
  // into the SQL text (prevents SQL injection).
  const where = ["status <> 'under_review'"];
  const params = [];
  if (req.query.q) {
    params.push(`%${req.query.q}%`);
    const n = params.length;
    where.push(`(name ILIKE $${n} OR tagline ILIKE $${n} OR description ILIKE $${n})`);
  }
  for (const field of ['industry', 'city', 'status']) {
    if (req.query[field]) {
      params.push(req.query[field]);
      where.push(`${field} = $${params.length}`);
    }
  }

  const order = SORTS[req.query.sort] || 'featured DESC, created_at DESC';
  const result = await pool.query(
    `SELECT * FROM companies WHERE ${where.join(' AND ')} ORDER BY ${order}`,
    params
  );
  res.json({ companies: result.rows });
});

// GET /api/stats — numbers for the entry page
app.get('/api/stats', async (req, res) => {
  await approvePending();
  const result = await pool.query(
    `SELECT COUNT(*) FILTER (WHERE status = 'raising')::int AS raising,
            COALESCE(SUM(raised), 0)::bigint                AS total_raised,
            COALESCE(SUM(investors), 0)::int                AS investors
     FROM companies WHERE status <> 'under_review'`
  );
  res.json(result.rows[0]);
});

// GET /api/companies/:id
app.get('/api/companies/:id', async (req, res) => {
  await approvePending();
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(404).json({ error: 'Company not found.' });

  const result = await pool.query('SELECT * FROM companies WHERE id = $1', [id]);
  if (result.rowCount === 0) return res.status(404).json({ error: 'Company not found.' });
  res.json({ company: result.rows[0] });
});

// POST /api/companies — a business creates its listing
app.post('/api/companies', businessOnly, async (req, res) => {
  const { data, errors } = validateListing(req.body);
  if (Object.keys(errors).length > 0) return res.status(400).json({ error: 'Check the form.', fields: errors });

  const existing = await pool.query('SELECT id FROM companies WHERE owner_id = $1', [req.user.id]);
  if (existing.rowCount > 0) return res.status(409).json({ error: 'Your account already has a listing.' });

  const cover = COVERS[Math.floor(Math.random() * COVERS.length)];
  const result = await pool.query(
    `INSERT INTO companies (owner_id, name, industry, city, stage, tagline, description, use_of_funds,
       funding_goal, valuation, min_investment, founded, employees, cover)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING *`,
    [req.user.id, data.name, data.industry, data.city, data.stage, data.tagline, data.description,
      data.use_of_funds, data.funding_goal, data.valuation, data.min_investment, data.founded,
      data.employees, cover]
  );
  res.status(201).json({ company: result.rows[0] });
});

// PUT /api/companies/mine — the business edits the description of its listing.
// Money terms (goal, valuation, minimum) stay fixed, because investors
// already bought shares at those terms.
app.put('/api/companies/mine', businessOnly, async (req, res) => {
  const found = await pool.query('SELECT * FROM companies WHERE owner_id = $1', [req.user.id]);
  if (found.rowCount === 0) return res.status(404).json({ error: 'You do not have a listing yet.' });
  const company = found.rows[0];

  const editable = ['name', 'industry', 'city', 'stage', 'tagline', 'description', 'use_of_funds', 'founded', 'employees'];
  const merged = { ...company };
  for (const key of editable) if (key in req.body) merged[key] = req.body[key];

  const { data, errors } = validateListing(merged);
  if (Object.keys(errors).length > 0) return res.status(400).json({ error: 'Check the form.', fields: errors });

  const result = await pool.query(
    `UPDATE companies SET name = $2, industry = $3, city = $4, stage = $5, tagline = $6, description = $7,
       use_of_funds = $8, founded = $9, employees = $10
     WHERE id = $1 RETURNING *`,
    [company.id, data.name, data.industry, data.city, data.stage, data.tagline, data.description,
      data.use_of_funds, data.founded, data.employees]
  );
  res.json({ company: result.rows[0] });
});

// GET /api/dashboard — the business's own listing and who invested in it
app.get('/api/dashboard', businessOnly, async (req, res) => {
  await approvePending();
  const company = await pool.query('SELECT * FROM companies WHERE owner_id = $1', [req.user.id]);
  if (company.rowCount === 0) return res.json({ company: null, investments: [] });

  const investments = await pool.query(
    `SELECT i.id, i.amount, i.equity_pct, i.paid_at, u.full_name, u.phone, u.email
     FROM investments i JOIN users u ON u.id = i.investor_id
     WHERE i.company_id = $1 AND i.status = 'paid'
     ORDER BY i.paid_at DESC`,
    [company.rows[0].id]
  );
  res.json({ company: company.rows[0], investments: investments.rows });
});


// =====================================================================
// 6. Investing, demo payment, portfolio, certificate
// =====================================================================

// POST /api/investments  { company_id, amount }  → pending investment + payment reference
app.post('/api/investments', investorOnly, async (req, res) => {
  const companyId = Number(req.body.company_id);
  const amount = Number(req.body.amount);
  if (!Number.isInteger(amount) || amount <= 0) {
    return res.status(400).json({ error: 'Enter the amount in whole tenge.' });
  }

  const result = await pool.query('SELECT * FROM companies WHERE id = $1', [companyId]);
  const company = result.rows[0];
  if (!company) return res.status(404).json({ error: 'Company not found.' });
  if (company.status !== 'raising') return res.status(400).json({ error: 'This company is not raising money right now.' });

  const remaining = company.funding_goal - company.raised;
  if (amount < company.min_investment) {
    return res.status(400).json({ error: `The minimum investment is ₸${company.min_investment.toLocaleString('en-US')}.` });
  }
  if (amount > remaining) {
    return res.status(400).json({ error: `Only ₸${remaining.toLocaleString('en-US')} is left in this round.` });
  }

  const equity = (amount / company.valuation) * 100;
  // Reference shown on the payment page, e.g. UL-48392017
  const ref = `UL-${Date.now().toString().slice(-6)}${Math.floor(Math.random() * 90 + 10)}`;
  const inserted = await pool.query(
    `INSERT INTO investments (investor_id, company_id, amount, equity_pct, payment_ref)
     VALUES ($1, $2, $3, $4, $5) RETURNING id, payment_ref`,
    [req.user.id, company.id, amount, equity, ref]
  );
  res.status(201).json({ investment: inserted.rows[0] });
});

// GET /api/investments/ref/:ref — details for the payment page (own investments only)
app.get('/api/investments/ref/:ref', investorOnly, async (req, res) => {
  const result = await pool.query(
    `SELECT i.id, i.amount, i.equity_pct, i.status, i.payment_ref, c.name AS company_name, c.id AS company_id
     FROM investments i JOIN companies c ON c.id = i.company_id
     WHERE i.payment_ref = $1 AND i.investor_id = $2`,
    [req.params.ref, req.user.id]
  );
  if (result.rowCount === 0) return res.status(404).json({ error: 'Payment not found.' });
  res.json({ investment: result.rows[0] });
});

// POST /api/payments/confirm  { ref, success }
// In real life the bank calls this after the payment. In the demo, the payment page does.
app.post('/api/payments/confirm', investorOnly, async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // FOR UPDATE locks the rows so the same payment cannot be confirmed twice at once
    const found = await client.query(
      `SELECT i.*, c.funding_goal, c.raised FROM investments i JOIN companies c ON c.id = i.company_id
       WHERE i.payment_ref = $1 AND i.investor_id = $2 FOR UPDATE OF i, c`,
      [req.body.ref, req.user.id]
    );
    const inv = found.rows[0];
    if (!inv) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Payment not found.' }); }
    if (inv.status !== 'pending') { await client.query('ROLLBACK'); return res.status(400).json({ error: 'This payment is already finished.' }); }

    if (req.body.success !== true) {
      await client.query(`UPDATE investments SET status = 'failed' WHERE id = $1`, [inv.id]);
      await client.query('COMMIT');
      return res.json({ status: 'failed' });
    }
    if (inv.raised + inv.amount > inv.funding_goal) {
      await client.query(`UPDATE investments SET status = 'failed' WHERE id = $1`, [inv.id]);
      await client.query('COMMIT');
      return res.status(400).json({ error: 'The round filled up before your payment. You were not charged.' });
    }

    const certificateNo = `ULS-${new Date().getFullYear()}-${String(inv.id).padStart(6, '0')}`;
    await client.query(
      `UPDATE investments SET status = 'paid', paid_at = now(), certificate_no = $2 WHERE id = $1`,
      [inv.id, certificateNo]
    );
    await client.query(
      `UPDATE companies SET raised = raised + $2, investors = investors + 1,
         status = CASE WHEN raised + $2 >= funding_goal THEN 'funded' ELSE status END
       WHERE id = $1`,
      [inv.company_id, inv.amount]
    );
    await client.query('COMMIT');
    res.json({ status: 'paid', investment_id: inv.id, certificate_no: certificateNo });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

// GET /api/investments — the investor's portfolio
app.get('/api/investments', investorOnly, async (req, res) => {
  const result = await pool.query(
    `SELECT i.id, i.amount, i.equity_pct, i.status, i.payment_ref, i.certificate_no, i.created_at, i.paid_at,
            c.id AS company_id, c.name AS company_name, c.industry, c.city, c.cover, c.status AS company_status,
            o.phone AS company_phone, o.email AS company_email
     FROM investments i
     JOIN companies c ON c.id = i.company_id
     JOIN users o ON o.id = c.owner_id
     WHERE i.investor_id = $1 AND i.status <> 'failed'
     ORDER BY i.created_at DESC`,
    [req.user.id]
  );
  res.json({ investments: result.rows });
});

// GET /api/investments/:id/certificate — PDF ownership certificate (demo)
app.get('/api/investments/:id/certificate', investorOnly, async (req, res) => {
  const result = await pool.query(
    `SELECT i.*, c.name AS company_name, c.city, c.valuation, u.full_name
     FROM investments i
     JOIN companies c ON c.id = i.company_id
     JOIN users u ON u.id = i.investor_id
     WHERE i.id = $1 AND i.investor_id = $2 AND i.status = 'paid'`,
    [Number(req.params.id), req.user.id]
  );
  if (result.rowCount === 0) return res.status(404).json({ error: 'Certificate not found.' });

  const inv = result.rows[0];
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="ORTAQ-certificate-${inv.certificate_no}.pdf"`);
  writeCertificate(inv, res);
});

app.use('/api', (req, res) => res.status(404).json({ error: 'Not found.' }));


// =====================================================================
// 7. PDF certificate. A DEMO document, watermarked as not legally valid.
// =====================================================================

const INK = '#1C2B2D';
const OCHRE = '#C08A2E';
const FELT = '#F3EFE6';
const MUTED = '#5E6B6C';
const FONT = path.join(__dirname, 'fonts', 'IBMPlexSans-Regular.ttf');
const FONT_BOLD = path.join(__dirname, 'fonts', 'IBMPlexSans-SemiBold.ttf');

const tenge = (n) => `₸${Math.round(n).toLocaleString('ru-RU').replace(/ /g, ' ')}`;
const longDate = (d) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

function writeCertificate(inv, stream) {
  const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 0 });
  doc.pipe(stream);
  doc.registerFont('regular', FONT);
  doc.registerFont('bold', FONT_BOLD);

  const W = doc.page.width;   // 842
  const H = doc.page.height;  // 595

  // Background and frame
  doc.rect(0, 0, W, H).fill(FELT);
  doc.lineWidth(1.5).rect(28, 28, W - 56, H - 56).stroke(INK);
  doc.lineWidth(0.5).rect(36, 36, W - 72, H - 72).stroke(OCHRE);

  // Watermark
  doc.save();
  doc.rotate(-24, { origin: [W / 2, H / 2] });
  doc.font('bold').fontSize(64).fillColor(OCHRE).opacity(0.13)
    .text('DEMO — NOT A LEGAL DOCUMENT', 0, H / 2 - 40, { width: W, align: 'center' });
  doc.restore();
  doc.opacity(1);

  // Wordmark
  doc.font('bold').fontSize(30).fillColor(INK).text('ORTAQ', 70, 66);
  doc.font('regular').fontSize(9).fillColor(MUTED).text('Equity marketplace for Kazakhstan’s small businesses', 70, 104);
  doc.font('regular').fontSize(9).fillColor(MUTED)
    .text(`Certificate No. ${inv.certificate_no}`, W - 300, 74, { width: 230, align: 'right' })
    .text(`Issued ${longDate(inv.paid_at)}`, W - 300, 88, { width: 230, align: 'right' });

  // Title
  doc.font('bold').fontSize(26).fillColor(INK).text('Certificate of Equity Investment', 70, 160);
  doc.moveTo(70, 200).lineTo(190, 200).lineWidth(2).stroke(OCHRE);

  // Statement
  doc.font('regular').fontSize(13).fillColor(INK)
    .text('This certifies that', 70, 228)
    .font('bold').fontSize(22).text(inv.full_name, 70, 248)
    .font('regular').fontSize(13)
    .text(`has invested in ${inv.company_name} (${inv.city}, Kazakhstan) through the ORTAQ platform and holds the share stated below.`, 70, 284, { width: 560 });

  // Key figures
  const figures = [
    ['Amount invested', tenge(inv.amount)],
    ['Equity share', `${Number(inv.equity_pct).toFixed(4)}%`],
    ['Company valuation', tenge(inv.valuation)],
    ['Payment reference', inv.payment_ref],
  ];
  figures.forEach(([label, value], i) => {
    const x = 70 + i * 178;
    doc.font('regular').fontSize(9).fillColor(MUTED).text(label, x, 360);
    doc.font('bold').fontSize(16).fillColor(INK).text(value, x, 374, { width: 170 });
  });

  // Footer
  doc.moveTo(70, 440).lineTo(W - 70, 440).lineWidth(0.5).stroke(MUTED);
  doc.font('regular').fontSize(8.5).fillColor(MUTED).text(
    'Demo document created for a university project (CSS 2001, Fundamentals of Web Technologies). ' +
    'It does not prove legal ownership of shares. In a real launch, ownership would be registered with ' +
    'the company and the state register, and payments handled by a licensed provider.',
    70, 452, { width: W - 140 }
  );
  doc.font('bold').fontSize(9).fillColor(INK).text(`Verification code: ${inv.certificate_no}-${inv.id * 7919 % 100000}`, 70, 500);

  doc.end();
}


// =====================================================================
// 8. Website files and start.
// Only these folders and the root .html pages are public — never the
// server folder, .env or .git.
// =====================================================================

for (const dir of ['css', 'js', 'data', 'images']) {
  app.use(`/${dir}`, express.static(path.join(SITE, dir)));
}
const pages = fs.readdirSync(SITE).filter((f) => f.endsWith('.html'));
app.get('/', (req, res) => res.sendFile(path.join(SITE, 'index.html')));
app.get('/:page', (req, res, next) => {
  // Accept both /marketplace.html and /marketplace (fix by Dimeisi)
  const page = req.params.page.endsWith('.html') ? req.params.page : `${req.params.page}.html`;
  if (!pages.includes(page)) return next();
  res.sendFile(path.join(SITE, page));
});

// Anything that throws ends up here instead of crashing the server
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on the server. Please try again.' });
});

app.listen(PORT, () => console.log(`ORTAQ running at http://localhost:${PORT}`));
