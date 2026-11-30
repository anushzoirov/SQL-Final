# Final SQL — background for Claude

## What this project is
A **database course project** (SQL class) for Anushervon Zoirov. The grader (the SQL professor)
cares **only about the database**: schema design, normalization, keys, constraints, indexes,
realistic sample data, and the queries the app runs. She will not grade HTML/CSS/JS.

**Database: PostgreSQL.** Local install is Postgres 18 at `/Library/PostgreSQL/18`
(`psql` is NOT on PATH — use `/Library/PostgreSQL/18/bin/psql -U postgres -h localhost`).

## Where it came from
This folder is a copy (made 2026-11-30) of the user's finished **web class** project
"ORTAQ" (`~/Desktop/Final Web`, repo Dimeisi/FinalWeb_MvpFinance). That project is
done and separate — do not touch it from here. Only files committed in git were copied
(no `.git`, no `node_modules`, no `.env`, no course PDF).

ORTAQ = an equity marketplace for Kazakhstan's small businesses: businesses list a
funding round, investors buy a share (equity %), pay (simulated), and get a PDF certificate.
Two roles: `investor` and `business`. Fictional Kazakh companies only. EN + RU UI.

## Current stack and layout
- Frontend: plain HTML pages in the root, `css/styles.css`, `js/*.js` (vanilla JS),
  `js/translations.js` (EN/RU), `data/companies.js` (12 demo companies, also used for seeding).
- Backend: `server/` — Node 22 + Express 5 + `pg`.
  - `server/schema.sql` — the schema (drops and recreates everything).
  - `server/db.js` — connection pool + `npm run db:setup` (runs schema, seeds demo data).
  - `server/server.js` — REST API (`/api/auth/*`, `/api/companies`, `/api/stats`,
    `/api/dashboard`, `/api/investments`, `/api/payments/confirm`, certificate PDF).
- Config: `server/.env` (copy from `.env.example`; `DATABASE_URL`, `JWT_SECRET`, `FRONTEND_ORIGIN`).
- `render.yaml` — Render deploy config from the web class (may be removed/renamed).

Current schema is only 3 tables: `users`, `companies`, `investments` (with text CHECK
constraints for role/stage/status, money as BIGINT tenge, one company per owner).

## Goals for this project (agreed so far)
1. **Rename/strip web-class leftovers** — JS files are named after web-class teammates
   (`anushervon.js`, `darkhan.js`, `sabina.js`, `assem.js`); README and `docs/SPEC.md`
   describe the web-class rubric (Midterm 2 features, per-member ownership, GitHub Pages).
   The user will ask for this renaming after pushing the first version.
2. **Redesign the database to be much better** — properly normalized (e.g. lookup tables
   for industries/cities/stages/statuses instead of free text, separate tables where the
   current design packs data into one row), sensible keys, constraints, indexes, and
   possibly views / functions / triggers. Keep the app working against the new schema.
3. **Large realistic sample data** — **more than 1000 businesses and more than 1000 users,
   generated separately**, plus related rows (investments etc.). Realistic Kazakh names,
   cities, phone formats, dates. Should be reproducible (seed script / SQL file).

## How to work with this user
- New to git. They create the GitHub repo and push themselves — explain git steps simply
  when asked; never push for them unless asked.
- Wants to **brainstorm before building**: discuss options and trade-offs, don't silently
  pick defaults. Wants a solid foundation and to understand the design (they must be able
  to defend the database to the professor).
- Dislikes generic "AI-looking" output; wants professional quality.
- Explain database design choices in plain language (they may need to present them).
