// =====================================================================
// admin/users.js — all users with what they invested, and a detail view
// Queries: users_list, users_count, user_detail (self join: who referred
// them), user_investments, user_referrals, user_company, set_user_active
// =====================================================================

const ROLE_TABS = [['', 'Everyone'], ['investor', 'Investors'], ['business', 'Business owners'], ['admin', 'Admins']];
const USERS_PAGE = 25;

function initUsers() {
  let role = '';
  let offset = 0;
  let searchTimer = null;
  const search = document.getElementById('search');
  const sort = document.getElementById('sort');
  const notice = document.getElementById('users-notice');

  function renderTabs() {
    document.getElementById('role-tabs').replaceChildren(...ROLE_TABS.map(([value, label]) => {
      const button = el('button', '', label);
      button.type = 'button';
      button.setAttribute('aria-pressed', String(value === role));
      button.addEventListener('click', () => { role = value; offset = 0; renderTabs(); load(); });
      return button;
    }));
  }

  async function load() {
    try {
      const params = new URLSearchParams({ role, q: search.value.trim(), sort: sort.value, limit: USERS_PAGE, offset });
      const { users, total } = await api(`/api/admin/users?${params}`);
      document.getElementById('users-table').replaceChildren(buildTable([
        { label: 'Name', value: (u) => twoLines(`${u.first_name} ${u.last_name}`, u.email) },
        { label: 'Role', value: (u) => pill(u.role) },
        { label: 'Phone', value: (u) => u.phone },
        { label: 'City', value: (u) => u.city || '—' },
        { label: 'Invested', cls: 'num', value: (u) => (u.role === 'investor' ? tenge(u.invested) : '—') },
        { label: 'Companies', cls: 'num', value: (u) => (u.role === 'investor' ? count(u.companies_backed) : u.company || '—') },
        { label: 'Invited', cls: 'num', value: (u) => count(u.referrals) },
        { label: 'Status', value: (u) => pill(u.is_active ? 'active' : 'inactive') },
        { label: 'Joined', value: (u) => shortDate(u.created_at) },
      ], users, (u) => openUser(u.id), 'No users match.'));
      renderPager(document.getElementById('users-pager'), { total, offset, limit: USERS_PAGE, onChange: (o) => { offset = o; load(); } });
    } catch (err) {
      showNotice(notice, err.message, 'error');
    }
  }

  async function openUser(id) {
    const body = openDrawer('User');
    try {
      const { user: u, investments, referrals, company } = await api(`/api/admin/users/${id}`);
      document.querySelector('#drawer h2').textContent = [u.first_name, u.middle_name, u.last_name].filter(Boolean).join(' ');
      const paid = investments.filter((i) => i.status === 'paid');
      const parts = [facts([
        ['Role', pill(u.role)], ['Status', pill(u.is_active ? 'active' : 'inactive')],
        ['Email', u.email], ['Phone', u.phone],
        ['City', u.city ? `${u.city}, ${u.region}` : '—'], ['Born', shortDate(u.birth_date)],
        ['Joined', dateTime(u.created_at)], ['Invited by', u.referrer || '—'],
        ['Paid investments', count(paid.length)], ['Total invested', tenge(paid.reduce((s, i) => s + i.amount, 0))],
      ])];

      if (u.role !== 'admin') {
        const actions = el('div', 'actions');
        const toggle = el('button', 'btn btn-outline', u.is_active ? 'Deactivate account' : 'Reactivate account');
        toggle.type = 'button';
        toggle.addEventListener('click', async () => {
          try {
            await api(`/api/admin/users/${id}/active`, { method: 'POST', body: { active: !u.is_active } });
            load();
            openUser(id);
          } catch (err) {
            showNotice(body, err.message, 'error');
          }
        });
        actions.append(toggle);
        parts.push(actions);
      }

      if (company) {
        parts.push(el('h3', '', 'Company'));
        parts.push(facts([['Name', company.name], ['Latest round', company.status ? pill(company.status) : 'not public yet'],
          ['Raised', company.raised === null ? '—' : tenge(company.raised)], ['Goal', company.funding_goal === null ? '—' : tenge(company.funding_goal)]]));
      }
      if (u.role === 'investor') {
        parts.push(el('h3', '', `Investments (${investments.length})`));
        parts.push(buildTable([
          { label: 'Date', value: (i) => shortDate(i.created_at) },
          { label: 'Company', value: (i) => twoLines(i.company, `Round ${i.round_number}`) },
          { label: 'Amount', cls: 'num', value: (i) => tenge(i.amount) },
          { label: 'Fee', cls: 'num', value: (i) => (i.fee_amount === null ? '—' : tenge(i.fee_amount)) },
          { label: 'Status', value: (i) => pill(i.status === 'paid' ? 'success' : i.status, i.status) },
        ], investments, null, 'No investments.'));
      }
      parts.push(el('h3', '', `People this user invited (${referrals.length})`));
      parts.push(buildTable([
        { label: 'Name', value: (r) => r.name },
        { label: 'Role', value: (r) => pill(r.role) },
        { label: 'Joined', value: (r) => shortDate(r.created_at) },
      ], referrals, (r) => openUser(r.id), 'Nobody yet.'));
      body.replaceChildren(...parts);
    } catch (err) {
      showNotice(body, err.message, 'error');
    }
  }

  search.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => { offset = 0; load(); }, 300);
  });
  sort.addEventListener('change', () => { offset = 0; load(); });
  renderTabs();
  load();
}

if (IS_ADMIN) document.addEventListener('DOMContentLoaded', initUsers);
