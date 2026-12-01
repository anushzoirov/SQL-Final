-- =====================================================================
-- setup.sql — builds the whole ORTAQ database from scratch.
--
-- Run it with psql from the database/ folder:
--   psql -U postgres -h localhost -d ortaq -f setup.sql
-- (or with "npm run db:setup" from the server/ folder, which runs the
-- same files in the same order).
--
-- Everything runs in one transaction: if any step fails, nothing changes.
-- WARNING: deletes all existing data in these tables.
-- =====================================================================

\set ON_ERROR_STOP on
BEGIN;

\echo '1/6 tables'
\ir schema/01_tables.sql
\echo '2/6 indexes'
\ir schema/02_indexes.sql
\echo '3/6 views'
\ir schema/03_views.sql
\echo '4/6 triggers'
\ir schema/04_triggers.sql
\echo '5/6 lookup data'
\ir data/01_lookups.sql
\echo '6/6 sample data (takes a little while: every row passes through the triggers)'
\ir data/02_sample_data.sql

COMMIT;
\echo 'Done.'
