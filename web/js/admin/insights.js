// =====================================================================
// admin/insights.js — one card per SQL topic: the question, the live
// result, and the exact query text from database/queries/admin_queries.sql
// =====================================================================

// Column names → readable headers ("total_invested" → "Total invested")
const header = (key) => key.charAt(0).toUpperCase() + key.slice(1).replaceAll('_', ' ');
const MONEY_COLUMNS = /(amount|raised|revenue|goal)$|^total_invested$/;   // which numbers are tenge

function formatCell(key, value) {
  if (value === null) return '—';
  if (typeof value === 'number') return MONEY_COLUMNS.test(key) ? tenge(value) : count(value);
  if (/_at$/.test(key)) return dateTime(value);
  return String(value);
}

async function initInsights() {
  try {
    const { insights } = await api('/api/admin/insights');
    document.getElementById('insights').replaceChildren(...insights.map((q) => {
      const card = el('section', 'card insight');
      card.append(el('h2', '', q.title));
      const topics = el('div', 'topics');
      topics.append(...q.topics.split(',').map((topic) => el('span', '', topic.trim())));
      card.append(topics);

      const keys = q.rows.length > 0 ? Object.keys(q.rows[0]) : [];
      card.append(buildTable(keys.map((key) => ({
        label: header(key),
        cls: typeof q.rows[0][key] === 'number' ? 'num' : '',
        value: (row) => formatCell(key, row[key]),
      })), q.rows, null, 'No rows.'));

      const details = document.createElement('details');
      details.append(el('summary', '', 'Show the SQL'), el('pre', '', q.sql));
      card.append(details, el('p', 'meta', `${q.rows.length} row(s) · ran in ${q.ms} ms · query "${q.name}"`));
      return card;
    }));
  } catch (err) {
    showNotice(document.getElementById('insights-notice'), err.message, 'error');
  }
}

if (IS_ADMIN) document.addEventListener('DOMContentLoaded', initInsights);
