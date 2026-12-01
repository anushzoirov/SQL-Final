// =====================================================================
// admin/admin.js — what every admin page shares
//
//   * access check: only admin accounts may stay on these pages
//   * the sidebar (with the number of rounds waiting for review)
//   * helpers to build tables, paging, the detail drawer and charts
//
// Every number on these pages comes from a query in
// database/queries/admin_queries.sql, run by server/routes/admin.js.
// =====================================================================

const ADMIN_PAGES = [
  { href: 'index.html', label: 'Overview', page: 'overview' },
  { href: 'rounds.html', label: 'Funding rounds', page: 'rounds', badge: 'pending' },
  { href: 'investments.html', label: 'Live investments', page: 'investments' },
  { href: 'users.html', label: 'Users', page: 'users' },
  { href: 'companies.html', label: 'Companies', page: 'companies' },
  { href: 'insights.html', label: 'SQL insights', page: 'insights' },
];

// ---------------------------------------------------------------------
// Access check and page frame
// ---------------------------------------------------------------------
function requireAdmin() {
  const user = getUser();
  if (!user || user.role !== 'admin') {
    location.href = '../login.html';
    return null;
  }
  return user;
}

function renderAdminShell() {
  const user = getUser();
  const main = document.getElementById('admin-main');
  const shell = el('div', 'admin-shell');
  const side = el('aside', 'admin-side');

  const brand = el('a', 'admin-brand');
  brand.href = 'index.html';
  brand.innerHTML = '<img src="../images/favicon.svg" alt="" width="28" height="28">';   // our own markup
  const brandText = el('span', '', 'ORTAQ ');
  brandText.append(el('small', '', 'Admin'));
  brand.append(brandText);

  const nav = el('nav', 'admin-nav');
  nav.setAttribute('aria-label', 'Admin menu');
  for (const item of ADMIN_PAGES) {
    const link = el('a', '', item.label);
    link.href = item.href;
    if (document.body.dataset.page === item.page) link.setAttribute('aria-current', 'page');
    if (item.badge) {
      const badge = el('span', 'badge hidden', '');
      badge.id = 'badge-pending';
      link.append(badge);
    }
    nav.append(link);
  }

  const foot = el('div', 'admin-side-foot');
  foot.append(el('span', '', 'Signed in as'), el('strong', '', `${user.first_name} ${user.last_name}`));
  const site = el('a', '', 'Open the website');
  site.href = '../index.html';
  const logout = el('button', '', 'Log out');
  logout.type = 'button';
  logout.addEventListener('click', () => { clearSession(); location.href = '../index.html'; });
  foot.append(site, logout);

  side.append(brand, nav, foot);
  const content = el('div', 'admin-content');
  main.parentNode.insertBefore(shell, main);
  content.append(main);
  shell.append(side, content);

  // Same light/dark choice as the public site
  try { document.body.classList.toggle('dark', localStorage.getItem('ortaq-theme') === 'dark'); } catch { /* ignore */ }
}

// The yellow number next to "Funding rounds": rounds waiting for review
async function updatePendingBadge() {
  try {
    const { total } = await api('/api/admin/rounds?status=under_review&limit=1');
    const badge = document.getElementById('badge-pending');
    badge.textContent = total;
    badge.classList.toggle('hidden', total === 0);
  } catch { /* the badge is optional */ }
}

// ---------------------------------------------------------------------
// Formatting
// ---------------------------------------------------------------------
const tenge = (n) => moneyFull(n ?? 0);
const tengeShort = (n) => moneyShort(n ?? 0);
const count = (n) => Number(n ?? 0).toLocaleString('en-US');
function dateTime(value) {
  if (!value) return '—';
  return new Date(value).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}
function shortDate(value) {
  return value ? new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
}
function pill(value, label) {
  return el('span', `pill pill-${value}`, label ?? String(value).replace('_', ' '));
}
function progressCell(pct) {
  const td = el('td', 'num');
  const bar = el('span', 'progress-mini');
  const fill = document.createElement('i');
  fill.style.width = `${Math.min(100, pct)}%`;
  bar.append(fill);
  td.append(bar, `${Math.round(pct)}%`);
  return td;
}

// ---------------------------------------------------------------------
// Tables
// columns: [{ label, cls, value: (row) => text | Node | <td> }]
// ---------------------------------------------------------------------
function buildTable(columns, rows, onRowClick, emptyText = 'Nothing here.') {
  const wrap = el('div', 'table-wrap');
  const table = document.createElement('table');
  const headRow = document.createElement('tr');
  for (const col of columns) {
    const th = el('th', col.cls || '', col.label);
    th.scope = 'col';
    headRow.append(th);
  }
  const thead = document.createElement('thead');
  thead.append(headRow);
  const tbody = document.createElement('tbody');
  if (rows.length === 0) {
    const tr = document.createElement('tr');
    const td = el('td', 'muted', emptyText);
    td.colSpan = columns.length;
    tr.append(td);
    tbody.append(tr);
  }
  for (const row of rows) {
    const tr = document.createElement('tr');
    for (const col of columns) {
      const value = col.value(row);
      if (value instanceof HTMLTableCellElement) { tr.append(value); continue; }
      const td = el('td', col.cls || '');
      if (value instanceof Node) td.append(value); else td.textContent = value ?? '—';
      tr.append(td);
    }
    if (onRowClick) {
      tr.classList.add('clickable');
      tr.tabIndex = 0;
      tr.addEventListener('click', () => onRowClick(row));
      tr.addEventListener('keydown', (e) => { if (e.key === 'Enter') onRowClick(row); });
    }
    tbody.append(tr);
  }
  table.append(thead, tbody);
  wrap.append(table);
  return wrap;
}

// Two-line cell: main text and a grey line under it
function twoLines(main, sub) {
  const box = document.createElement('div');
  box.append(document.createTextNode(main ?? '—'));
  if (sub) box.append(el('span', 'sub', sub));
  return box;
}

// "1–25 of 1,372" with Previous / Next (LIMIT / OFFSET on the server)
function renderPager(box, { total, offset, limit, onChange }) {
  box.replaceChildren();
  box.className = 'pager';
  const from = total === 0 ? 0 : offset + 1;
  const to = Math.min(offset + limit, total);
  box.append(el('span', '', `${count(from)}–${count(to)} of ${count(total)}`));
  const buttons = document.createElement('div');
  const prev = el('button', 'btn btn-outline', 'Previous');
  prev.type = 'button';
  prev.disabled = offset === 0;
  prev.addEventListener('click', () => onChange(Math.max(0, offset - limit)));
  const next = el('button', 'btn btn-outline', 'Next');
  next.type = 'button';
  next.disabled = to >= total;
  next.addEventListener('click', () => onChange(offset + limit));
  buttons.append(prev, next);
  box.append(buttons);
}

// The investments table used on the overview and the live page
function latestTable(rows) {
  return buildTable([
    { label: 'Time', value: (r) => dateTime(r.created_at) },
    { label: 'Investor', value: (r) => r.investor },
    { label: 'Company', value: (r) => r.company },
    { label: 'Amount', cls: 'num', value: (r) => tenge(r.amount) },
    { label: 'ORTAQ fee', cls: 'num', value: (r) => (r.fee === null ? '—' : tenge(r.fee)) },
    { label: 'Method', value: (r) => ({ kaspi: 'Kaspi.kz', card: 'Card', bank_transfer: 'Transfer' }[r.method]) },
    { label: 'Payment', value: (r) => pill(r.payment_status) },
    { label: 'Reference', value: (r) => r.reference },
  ], rows, null, 'No investments with this status.');
}

// ---------------------------------------------------------------------
// Detail drawer (slides in from the right)
// ---------------------------------------------------------------------
function openDrawer(title, subtitle) {
  closeDrawer();
  const backdrop = el('div', 'drawer-backdrop');
  backdrop.id = 'drawer-backdrop';
  backdrop.addEventListener('click', closeDrawer);
  const drawer = el('aside', 'drawer');
  drawer.id = 'drawer';
  drawer.setAttribute('role', 'dialog');
  drawer.setAttribute('aria-label', title);
  const head = el('div', 'drawer-head');
  const titles = document.createElement('div');
  titles.append(el('h2', '', title));
  if (subtitle) titles.append(el('p', 'muted', subtitle));
  const close = el('button', 'drawer-close', '×');
  close.type = 'button';
  close.setAttribute('aria-label', 'Close');
  close.addEventListener('click', closeDrawer);
  head.append(titles, close);
  const body = el('div', 'drawer-body');
  body.append(el('p', 'loading', 'Loading…'));
  drawer.append(head, body);
  document.body.append(backdrop, drawer);
  close.focus();
  return body;
}

function closeDrawer() {
  document.getElementById('drawer')?.remove();
  document.getElementById('drawer-backdrop')?.remove();
}
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeDrawer(); });

function facts(pairs) {
  const dl = el('dl', 'facts');
  for (const [label, value] of pairs) {
    const wrap = document.createElement('div');
    const dd = document.createElement('dd');
    if (value instanceof Node) dd.append(value); else dd.textContent = value ?? '—';
    wrap.append(el('dt', '', label), dd);
    dl.append(wrap);
  }
  return dl;
}

// ---------------------------------------------------------------------
// Column chart in SVG, drawn at the real size of its box.
// rows: [{ label, value, title, cls }]
// ---------------------------------------------------------------------
function columnChart(box, rows, { format = tengeShort, labelEvery = 1 } = {}) {
  const draw = () => {
    const W = box.clientWidth;
    const H = box.clientHeight;
    const m = { top: 22, right: 8, bottom: 26, left: 56 };
    const innerW = W - m.left - m.right;
    const innerH = H - m.top - m.bottom;
    const max = Math.max(...rows.map((r) => r.value), 1);
    const step = innerW / rows.length;
    const barW = Math.max(2, step * 0.7);
    const every = W < 560 ? labelEvery * 2 : labelEvery;
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    const add = (parent, tag, attrs, text) => {
      const node = document.createElementNS(ns, tag);
      for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
      if (text !== undefined) node.textContent = text;
      parent.append(node);
      return node;
    };
    const grid = add(svg, 'g', { class: 'grid' });
    for (let i = 0; i <= 4; i++) {
      const y = m.top + innerH - (innerH * i) / 4;
      add(grid, 'line', { x1: m.left, x2: W - m.right, y1: y, y2: y });
      add(svg, 'text', { x: m.left - 8, y: y + 4, 'text-anchor': 'end' }, format((max * i) / 4));
    }
    rows.forEach((r, i) => {
      const h = (r.value / max) * innerH;
      const x = m.left + i * step + (step - barW) / 2;
      const rect = add(svg, 'rect', { class: `bar ${r.cls || ''}`, x, y: m.top + innerH - h, width: barW, height: Math.max(0, h), rx: 2 });
      add(rect, 'title', {}, r.title || `${r.label}: ${format(r.value)}`);
      if (i % every === 0 || i === rows.length - 1) {
        add(svg, 'text', { x: x + barW / 2, y: H - 8, 'text-anchor': 'middle' }, r.label);
      }
    });
    // The latest value, written above its bar
    const last = rows[rows.length - 1];
    if (last) {
      const x = m.left + (rows.length - 1) * step + step / 2;
      add(svg, 'text', { class: 'value', x: Math.min(x, W - 30), y: m.top + innerH - (last.value / max) * innerH - 6, 'text-anchor': 'middle' }, format(last.value));
    }
    box.replaceChildren(svg);
  };
  const observer = new ResizeObserver(draw);
  observer.observe(box);
}

// ---------------------------------------------------------------------
// Start: frame first, then the page's own script runs
// ---------------------------------------------------------------------
const IS_ADMIN = requireAdmin() !== null;   // page scripts start only when this is true
if (IS_ADMIN) {
  document.addEventListener('DOMContentLoaded', () => {
    renderAdminShell();
    updatePendingBadge();
  });
}
