# ORTAQ — database for an equity marketplace

A PostgreSQL database project. **ORTAQ** (Kazakh *ортақ*, "shared") is a marketplace
where Kazakhstan's small businesses raise money by selling a share of the company, and
investors buy that share online. The platform keeps a 5% fee on every successful payment.

The project is built around the database: a normalized schema with lookup tables,
composite keys, CHECK constraints, triggers, views and indexes, filled with more than
1,000 businesses and 1,000 users of realistic sample data. A small web app and an
admin panel run on top of it, so every query can be seen working.

**Team:** Zoirov Anushervon, Serikkazin Alikhan, Gurkin Alexey

> Status: being rebuilt. The folder structure and cleanup are done; the new schema,
> sample data, server and admin panel are next.

## Project structure

```
database/        the database (the main part of the project)
  schema/        tables, indexes, views, triggers, in the order they run
  data/          lookup lists and the generated sample data
  generator/     script that generates the sample data
  queries/       the queries behind the admin panel, grouped by topic
server/          Node.js + Express API that reads and writes the database
  certificate/   PDF ownership certificate (fonts included)
web/             the website: HTML pages, css/, js/ (shared code + one file per page)
docs/            ER diagram and database design notes
```

## Run it on your computer

You need **PostgreSQL** (tested with 18) and **Node.js 22+**.

1. Create the database once:
   ```bash
   /Library/PostgreSQL/18/bin/createdb -U postgres -h localhost ortaq
   ```
2. Copy `server/.env.example` to `server/.env` and put your PostgreSQL password in
   `DATABASE_URL`. `.env` is ignored by git, so the password never reaches GitHub.
3. Install, build the database, start:
   ```bash
   cd server
   npm install
   npm run db:setup     # creates every table and loads the data (deletes old data!)
   npm start
   ```
4. Open **http://localhost:3000**.

## Disclaimer

A university project. All companies and people are fictional, payments are simulated,
and certificates are not legal documents.
