// =====================================================================
// lib/queries.js — loads the named queries from database/queries/*.sql
//
// A query in the .sql file looks like:
//   -- name: top_investors
//   -- title: Top 10 investors ...      (optional, shown in the admin panel)
//   -- topics: GROUP BY, HAVING          (optional, shown in the admin panel)
//   SELECT ...;
//
// The server runs exactly the text from the file, so the SQL file is the
// single place where these queries are written.
// =====================================================================

const fs = require('fs');
const path = require('path');

function loadQueries(file) {
  const source = fs.readFileSync(path.join(__dirname, '..', '..', 'database', 'queries', file), 'utf8');
  const queries = {};
  // Split before every "-- name:" line; the first piece is the file header
  for (const block of source.split(/^-- name:\s*/m).slice(1)) {
    const lines = block.split('\n');
    const name = lines.shift().trim();
    const meta = {};
    while (lines.length && /^--\s*(title|topics|params):/.test(lines[0])) {
      const [, key, value] = lines.shift().match(/^--\s*(\w+):\s*(.*)$/);
      meta[key] = value.trim();
    }
    // The SQL ends at the first semicolon that closes a line
    const sql = lines.join('\n').split(/;\s*$/m)[0].trim();
    queries[name] = { name, sql, ...meta };
  }
  return queries;
}

module.exports = { loadQueries };
