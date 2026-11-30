// =====================================================================
// db.js — the connection to PostgreSQL, and the database setup.
//
//   npm run db:setup   → creates all tables (schema.sql) and fills them
//                        with demo data. WARNING: deletes existing data.
//   server.js          → only uses the shared connection pool.
//
// DATABASE_URL (in server/.env) looks like:
//   postgres://user:password@host:5432/dbname
// =====================================================================

const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { Pool, types } = require('pg');

// PostgreSQL BIGINT and NUMERIC arrive as strings by default. Our amounts (₸) fit
// safely in a JavaScript number, so convert them to make the API easier to use.
types.setTypeParser(20, (v) => parseInt(v, 10));   // BIGINT
types.setTypeParser(1700, (v) => parseFloat(v));   // NUMERIC
types.setTypeParser(1082, (v) => v);                // DATE stays "2027-01-15" (no time zone shift)

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is not set. Copy server/.env.example to server/.env and fill it in.');
  process.exit(1);
}

// Hosted databases (Render, Neon) require SSL; a local database usually does not.
const isLocal = /localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL);

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: isLocal ? false : { rejectUnauthorized: false },
});

module.exports = pool;


// ---------------------------------------------------------------------
// Database setup (tables + demo data)
// ---------------------------------------------------------------------

const DEMO_PASSWORD = 'demo12345';

async function setup() {
  const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  const companies = require('../data/companies.js');   // same list the browser uses
  const hash = await bcrypt.hash(DEMO_PASSWORD, 10);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(schema);

    // Demo investor that the team can log in with
    const investor = await client.query(
      `INSERT INTO users (role, full_name, email, phone, birth_date, password_hash)
       VALUES ('investor', 'Aigerim Sadykova', 'investor@ortaq.demo', '+77010000001', '1998-04-12', $1)
       RETURNING id`,
      [hash]
    );
    const investorId = investor.rows[0].id;

    // Every seeded company needs an owner (a business account)
    const companyIds = {};
    for (const c of companies) {
      const email = c.id === 3 ? 'business@ortaq.demo' : `owner${c.id}@ortaq.demo`;
      const owner = await client.query(
        `INSERT INTO users (role, full_name, email, phone, birth_date, password_hash)
         VALUES ('business', $1, $2, $3, '1988-01-01', $4) RETURNING id`,
        [`${c.name} owner`, email, `+7701000${String(1000 + c.id)}`, hash]
      );
      const row = await client.query(
        `INSERT INTO companies (owner_id, name, industry, city, stage, tagline, description,
           use_of_funds, funding_goal, valuation, min_investment, raised, investors, founded,
           employees, cover, featured, status, created_at, approved_at, closes_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$19,$20)
         RETURNING id`,
        [owner.rows[0].id, c.name, c.industry, c.city, c.stage, c.tagline, c.description,
          c.use_of_funds, c.funding_goal, c.valuation, c.min_investment, c.raised, c.investors,
          c.founded, c.employees, c.cover, c.featured, c.status, c.created_at, c.closes_at]
      );
      companyIds[c.id] = { id: row.rows[0].id, valuation: c.valuation };
    }

    // Two paid investments so the demo investor's portfolio is not empty
    const demoInvestments = [
      { company: 3, amount: 250000, ref: 'UL-100001', cert: 'ULS-2026-000001' },
      { company: 8, amount: 500000, ref: 'UL-100002', cert: 'ULS-2026-000002' },
    ];
    for (const inv of demoInvestments) {
      const c = companyIds[inv.company];
      await client.query(
        `INSERT INTO investments (investor_id, company_id, amount, equity_pct, status,
           payment_ref, certificate_no, paid_at)
         VALUES ($1, $2, $3, $4, 'paid', $5, $6, now() - interval '5 days')`,
        [investorId, c.id, inv.amount, (inv.amount / c.valuation) * 100, inv.ref, inv.cert]
      );
    }

    await client.query('COMMIT');
    console.log(`Database ready: ${companies.length} companies, demo accounts created.`);
    console.log(`  Investor: investor@ortaq.demo / ${DEMO_PASSWORD}`);
    console.log(`  Business: business@ortaq.demo / ${DEMO_PASSWORD}  (owns Bilim Lab)`);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

// "npm run db:setup" runs this file directly → fill the database.
// server.js only require()s it → just share the pool, do not reset anything.
if (require.main === module) {
  setup().catch((err) => {
    console.error('Setup failed:', err.message);
    process.exit(1);
  });
}
