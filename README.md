# ORTAQ — database for an equity marketplace

A PostgreSQL database project. **ORTAQ** (Kazakh *ортақ*, "shared") is a marketplace
where Kazakhstan's small businesses raise money by selling a share of the company, and
investors buy that share online. ORTAQ keeps a 5% fee from every successful payment.

**Team:** Zoirov Anushervon, Serikkazin Alikhan, Gurkin Alexey

![ER diagram](docs/er-diagram.svg)

## The database at a glance

- **16 normalized tables:** 8 lookup tables (roles, regions, cities, industries,
  stages, statuses, payment methods), plus users, companies, funding rounds, round
  status history, investments, payments, certificates and watchlist.
- **Keys and constraints:**
  - composite primary and unique keys
  - composite foreign keys that enforce roles (only businesses own companies, only
    investors invest, only admins review rounds)
  - CHECK constraints on every business rule a single row can express
- **5 triggers** for the rules that span tables:
  - validate an investment
  - prevent overfunding (with row locking)
  - mark rounds funded
  - issue certificates
  - log every round status change
- **4 views** calculate every derived number (amount raised, investor count, equity,
  the 5% fee) in one place. Nothing calculable is stored.
- **Indexes** on foreign keys and filters, including partial UNIQUE indexes for "one
  open round per company" and "one successful payment per investment".
- **Sample data:** two years of history with 2,603 users (1,500 investors and 1,100
  business owners, generated separately), 1,100 companies, 1,372 rounds, 28,803
  investments and 30,738 payment attempts. Every row passed through the triggers.
- **Admin panel:** revenue, rounds review, live investments, users, companies, and an
  **SQL insights** page that shows one query per course topic next to its live result.

Full explanation of every decision: **[docs/database-design.md](docs/database-design.md)**

## Project structure

```
database/                 the database (the main part of the project)
  schema/
    01_tables.sql         16 tables with keys and constraints
    02_indexes.sql        indexes, including partial unique indexes
    03_views.sql          paid_investments, round_progress, company_cards, platform_revenue
    04_triggers.sql       the 5 triggers and their functions
  data/
    01_lookups.sql        roles, regions, cities, industries, statuses, payment methods
    02_sample_data.sql    generated sample data (do not edit by hand)
  generator/              generate.js + word lists that produce 02_sample_data.sql
  queries/
    admin_queries.sql     every admin-panel query (the server runs this file)
  setup.sql               builds everything in order with psql
server/                   Node.js + Express API
  app.js                  starts the server, serves the website
  db.js                   connection pool and "npm run db:setup"
  routes/                 auth, lookups, companies, investments, watchlist, admin
  middleware/auth.js      login tokens and role checks
  lib/                    validation, database error messages, query loader
  certificate/            PDF ownership certificate
web/                      the website: pages, css/, js/ (shared code + one file per page)
  admin/                  the admin panel pages
docs/                     ER diagram and database design notes
```

## Run it on your computer

You need **PostgreSQL** (tested with 18) and **Node.js 22+**.

1. Create an empty database (once):
   ```bash
   /Library/PostgreSQL/18/bin/createdb -U postgres -h localhost ortaq
   ```
2. Copy `server/.env.example` to `server/.env` and put your PostgreSQL password in
   `DATABASE_URL`. `.env` is ignored by git, so the password never reaches GitHub.
3. Install, build the database, start:
   ```bash
   cd server
   npm install
   npm run db:setup     # all tables, views, triggers and data (~15 s; deletes old data!)
   npm start
   ```
4. Open **http://localhost:3000**. The admin panel is at **http://localhost:3000/admin/**.

Without Node.js, the database alone can be built with psql:
```bash
cd database
/Library/PostgreSQL/18/bin/psql -U postgres -h localhost -d ortaq -f setup.sql
```

To regenerate the sample data (same result every time): `npm run db:generate` in `server/`.

### Demo accounts

Every password is `demo12345`.

| Role | Email |
|---|---|
| Admin | `anushervon@ortaq.kz`, `alikhan@ortaq.kz`, `alexey@ortaq.kz` |
| Investor | `investor@ortaq.demo` |
| Business (owns Bilim Lab) | `business@ortaq.demo` |

## Disclaimer

A university project. All companies and people are fictional, payments are simulated,
and certificates are not legal documents.
