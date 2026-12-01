// =====================================================================
// admin/rounds.js — every funding round, by status, with review actions
// Queries: rounds_list, rounds_count, round_detail, round_history,
//          round_investors, approve_round, reject_round, close_expired_rounds
// =====================================================================

const ROUND_TABS = [
  ['under_review', 'Waiting for review'], ['raising', 'Raising'], ['funded', 'Funded'],
  ['closed', 'Closed'], ['rejected', 'Rejected'], ['', 'All'],
];
const PAGE = 25;

function initRounds() {
  let status = 'under_review';
  let offset = 0;
  let searchTimer = null;
  const notice = document.getElementById('rounds-notice');
  const search = document.getElementById('search');

  function renderTabs() {
    const box = document.getElementById('status-tabs');
    box.replaceChildren(...ROUND_TABS.map(([value, label]) => {
      const button = el('button', '', label);
      button.type = 'button';
      button.setAttribute('aria-pressed', String(value === status));
      button.addEventListener('click', () => { status = value; offset = 0; renderTabs(); load(); });
      return button;
    }));
  }

  async function load() {
    try {
      const params = new URLSearchParams({ status, q: search.value.trim(), limit: PAGE, offset });
      const { rounds, total } = await api(`/api/admin/rounds?${params}`);
      document.getElementById('rounds-table').replaceChildren(buildTable([
        { label: 'Company', value: (r) => twoLines(r.company, `${r.industry} · ${r.city}`) },
        { label: 'Round', value: (r) => twoLines(`Round ${r.round_number}`, t(`stage.${r.stage}`)) },
        { label: 'Goal', cls: 'num', value: (r) => tenge(r.funding_goal) },
        { label: 'Raised', cls: 'num', value: (r) => tenge(r.raised) },
        { label: 'Progress', cls: 'num', value: (r) => progressCell(r.progress_pct) },
        { label: 'Investors', cls: 'num', value: (r) => count(r.investor_count) },
        { label: 'Status', value: (r) => pill(r.display_status) },
        { label: 'Submitted', value: (r) => twoLines(shortDate(r.created_at), r.owner) },
      ], rounds, (r) => openRound(r.round_id), 'No rounds here.'));
      renderPager(document.getElementById('rounds-pager'), { total, offset, limit: PAGE, onChange: (o) => { offset = o; load(); } });
    } catch (err) {
      showNotice(notice, err.message, 'error');
    }
  }

  async function openRound(id) {
    const body = openDrawer('Funding round');
    try {
      const { round: r, history, investors } = await api(`/api/admin/rounds/${id}`);
      document.querySelector('#drawer h2').textContent = `${r.company} · round ${r.round_number}`;
      const parts = [];
      parts.push(el('p', '', r.tagline));
      parts.push(facts([
        ['Status', pill(r.display_status)], ['Stage', t(`stage.${r.stage}`)],
        ['Funding goal', tenge(r.funding_goal)], ['Valuation', tenge(r.valuation)],
        ['Equity offered', `${r.equity_offered_pct}%`], ['Minimum investment', tenge(r.min_investment)],
        ['Raised', `${tenge(r.raised)} (${Math.round(r.progress_pct)}%)`], ['Investors', count(r.investor_count)],
        ['Opens', shortDate(r.opens_at)], ['Closes', shortDate(r.closes_at)],
        ['Industry', r.industry], ['City', `${r.city}, ${r.region}`],
        ['Owner', twoLines(r.owner, `${r.owner_email} · ${r.owner_phone}`)], ['Reviewed by', r.reviewer || '—'],
      ]));

      if (r.status === 'under_review') {
        const actions = el('div', 'actions');
        const approve = el('button', 'btn btn-primary', 'Approve and open the round');
        const reject = el('button', 'btn btn-outline', 'Reject');
        approve.type = 'button';
        reject.type = 'button';
        const act = async (verb) => {
          approve.disabled = true;
          reject.disabled = true;
          try {
            await api(`/api/admin/rounds/${id}/${verb}`, { method: 'POST' });
            closeDrawer();
            showNotice(notice, `${r.company}: round ${verb === 'approve' ? 'approved and open for investment' : 'rejected'}.`, 'success');
            load();
            updatePendingBadge();
          } catch (err) {
            showNotice(body, err.message, 'error');
          }
        };
        approve.addEventListener('click', () => act('approve'));
        reject.addEventListener('click', () => act('reject'));
        actions.append(approve, reject);
        parts.push(actions);
      }

      parts.push(el('h3', '', 'What the business does'), el('p', '', r.description));
      parts.push(el('h3', '', 'What the money is for'), el('p', '', r.use_of_funds));

      // Written automatically by trigger T5
      parts.push(el('h3', '', 'Status history'));
      const timeline = el('ol', 'timeline');
      for (const h of history) {
        const li = document.createElement('li');
        li.append(el('time', '', dateTime(h.changed_at)), `${h.old_status ? `${h.old_status.replace('_', ' ')} → ` : 'created as '}${h.new_status.replace('_', ' ')}`);
        timeline.append(li);
      }
      parts.push(timeline);

      parts.push(el('h3', '', `Investors (${investors.length})`));
      parts.push(buildTable([
        { label: 'Investor', value: (i) => i.investor },
        { label: 'Amount', cls: 'num', value: (i) => tenge(i.amount) },
        { label: 'Fee', cls: 'num', value: (i) => tenge(i.fee_amount) },
        { label: 'Share', cls: 'num', value: (i) => `${i.equity_pct}%` },
        { label: 'Certificate', value: (i) => i.certificate_no },
      ], investors, null, 'No paid investments yet.'));
      body.replaceChildren(...parts);
    } catch (err) {
      showNotice(body, err.message, 'error');
    }
  }

  document.getElementById('close-expired').addEventListener('click', async () => {
    try {
      const { closed } = await api('/api/admin/rounds/close-expired', { method: 'POST' });
      showNotice(notice, closed === 0 ? 'No raising rounds are past their deadline.' : `Closed ${closed} round(s) past their deadline.`, 'success');
      load();
    } catch (err) {
      showNotice(notice, err.message, 'error');
    }
  });
  search.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => { offset = 0; load(); }, 300);
  });

  renderTabs();
  load();
}

if (IS_ADMIN) document.addEventListener('DOMContentLoaded', initRounds);
