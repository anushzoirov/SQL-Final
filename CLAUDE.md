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
Roles: `investor`, `business` and `admin` (admins review rounds; platform keeps a 5% fee). Fictional Kazakh companies only. EN + RU UI.

## Current stack and layout
Team: Zoirov Anushervon, Serikkazin Alikhan, Gurkin Alexey (README lists names only).
Runs locally only for now (Render deploy removed); may move to an online Postgres later.

- `database/` — the graded part: `schema/` (numbered SQL: tables, indexes, views, triggers),
  `data/` (lookups + generated sample data), `generator/` (data generator; `featured-companies.js`
  = 12 hand-written companies placed first), `queries/` (admin-panel queries by syllabus topic).
- `server/` — Node 22 + Express 5 + `pg`. `app.js` (API + serves `web/`), `db.js` (pool + `npm run db:setup`),
  `certificate/` (PDF fonts). `.env` from `.env.example` (`DATABASE_URL` → db `ortaq`, `JWT_SECRET`).
- `web/` — HTML pages, `css/`, `images/`, `js/` = `i18n.js` (EN/RU), `api.js`, `helpers.js`,
  `components.js`, `layout.js`, plus `js/pages/<page>.js` (one per page, index → home.js).
- `docs/` — ER diagram and design notes.

## Status (2026-12-01): all three goals built and committed locally (not pushed)
1. Web-class leftovers removed; new folder structure.
2. New schema: 16 tables, composite-FK role enforcement, partial unique indexes,
   4 views, 5 triggers (T1 validate investment, T2 no overfunding, T3 mark funded,
   T4 issue certificate, T5 status history). Design doc: `docs/database-design.md`.
3. Sample data generator (`database/generator/generate.js`, fixed seed) →
   `database/data/02_sample_data.sql`: 2,603 users, 1,100 companies, ~28.8k investments.
   Events are time-ordered so all rows pass through the triggers; periodic ANALYZE keeps
   the load ~15 s.
- Admin panel (`web/admin/`, `server/routes/admin.js`) runs named queries from
  `database/queries/admin_queries.sql` (loaded by `server/lib/queries.js`).
- Demo password for every account: `demo12345` (admins: anushervon@/alikhan@/alexey@ortaq.kz).
- The user's real Postgres has not been set up yet: needs `server/.env` with their password,
  then `createdb ortaq` and `npm run db:setup`.

## How to work with this user
- New to git. They create the GitHub repo and push themselves — explain git steps simply
  when asked; never push for them unless asked.
- Wants to **brainstorm before building**: discuss options and trade-offs, don't silently
  pick defaults. Wants a solid foundation and to understand the design (they must be able
  to defend the database to the professor).
- Dislikes generic "AI-looking" output; wants professional quality.
- Explain database design choices in plain language (they may need to present them).
