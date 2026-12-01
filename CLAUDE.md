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

## Goals for this project (agreed so far)
1. ~~Strip web-class leftovers~~ — done 2026-12-01 (files renamed, README/LICENSE rewritten).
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
