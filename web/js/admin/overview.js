// =====================================================================
// admin/overview.js — key numbers and charts (GET /api/admin/overview)
// Queries: kpis, revenue_by_month, revenue_by_industry, invested_by_region,
//          payment_methods, rounds_by_status, live_investments
// =====================================================================

function kpi(label, value, note, lead) {
  const box = el('div', `kpi${lead ? ' kpi-lead' : ''}`);
  const strong = el('strong');
  strong.append(value);   // text or a link
  box.append(el('span', '', label), strong);
  if (note instanceof Node) box.append(note); else if (note) box.append(el('small', '', note));
  return box;
}

function renderKpis(k) {
  // Change of last month's revenue against the month before
  const change = k.revenue_month_before > 0 ? ((k.revenue_last_month - k.revenue_month_before) / k.revenue_month_before) * 100 : 0;
  const note = el('small', '');
  note.append(el('span', change >= 0 ? 'up' : 'down', `${change >= 0 ? '+' : ''}${change.toFixed(1)}%`), ` last month (${tengeShort(k.revenue_last_month)})`);

  const pending = el('a', '', count(k.pending_reviews));
  pending.href = 'rounds.html';

  document.getElementById('kpis').replaceChildren(
    kpi('ORTAQ revenue (fees)', tengeShort(k.platform_revenue), note, true),
    kpi('Money invested', tengeShort(k.gross_invested), `${count(k.paid_investments)} paid investments`),
    kpi('Average investment', tenge(k.average_ticket)),
    kpi('Investors', count(k.investors), `${count(k.active_investors)} have invested`),
    kpi('Companies', count(k.companies), `${count(k.companies_with_money)} received money`),
    kpi('Raising now', count(k.raising_now), 'open rounds'),
    kpi('Waiting for review', pending, 'rounds to approve'),
  );
}

async function initOverview() {
  try {
    const data = await api('/api/admin/overview');
    document.getElementById('ov-date').textContent = `Platform totals on ${shortDate(new Date())}`;
    renderKpis(data.kpis);

    const promoEnd = new Date('2025-04-01');
    columnChart(document.getElementById('chart-revenue'), data.months.map((m) => {
      const date = new Date(m.month);
      return {
        label: date.toLocaleDateString('en-GB', { month: 'short', year: '2-digit' }),
        value: m.fee_revenue,
        cls: date < promoEnd ? 'promo' : '',
        title: `${date.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}: ${tenge(m.fee_revenue)} revenue from ${count(m.payments)} payments (${tengeShort(m.gross_amount)} invested)`,
      };
    }), { labelEvery: 2 });

    renderBarChart(document.getElementById('chart-industry'), data.industries.map((r) => ({
      label: r.industry, value: r.fee_revenue, text: tengeShort(r.fee_revenue),
    })));
    renderBarChart(document.getElementById('chart-region'), data.regions.slice(0, 10).map((r) => ({
      label: r.region.replace(' Region', ''), value: r.gross_amount, text: tengeShort(r.gross_amount),
    })));
    renderBarChart(document.getElementById('chart-status'), data.statuses.map((r) => ({
      label: r.name, value: r.rounds, text: count(r.rounds),
    })));

    document.getElementById('table-methods').replaceChildren(buildTable([
      { label: 'Method', value: (r) => r.method },
      { label: 'Attempts', cls: 'num', value: (r) => count(r.attempts) },
      { label: 'Successful', cls: 'num', value: (r) => count(r.successful) },
      { label: 'Success rate', cls: 'num', value: (r) => `${r.success_rate ?? 0}%` },
    ], data.methods));

    document.getElementById('table-latest').replaceChildren(latestTable(data.latest));
  } catch (err) {
    showNotice(document.getElementById('ov-notice'), err.message, 'error');
  }
}

if (IS_ADMIN) document.addEventListener('DOMContentLoaded', initOverview);
