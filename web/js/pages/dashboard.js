// =====================================================================
// pages/dashboard.js — the business sees its company, the current
// round's progress, the investors of that round and all past rounds.
// GET /api/dashboard returns { company, rounds (newest first), investments }.
// =====================================================================

function initDashboardPage() {
  let dashboard = null;
  let refreshTimer = null;
  const box = document.getElementById('dashboard');
  const notice = document.getElementById('dash-notice');

  function renderNoListing() {
    document.getElementById('dash-status').textContent = '';
    const empty = el('div', 'empty');
    empty.append(el('p', '', t('dash.noListing')));
    const link = el('a', 'btn btn-primary', t('entry.raiseCta'));
    link.href = 'listing-new.html';
    empty.append(link);
    box.replaceChildren(empty);
  }

  function table(columns, rows) {
    const headRow = document.createElement('tr');
    for (const [key, cls] of columns) {
      const th = el('th', cls, t(key));
      th.scope = 'col';
      headRow.append(th);
    }
    const head = document.createElement('thead');
    head.append(headRow);
    const body = document.createElement('tbody');
    body.append(...rows);
    const element = document.createElement('table');
    element.append(head, body);
    const wrap = el('div', 'table-wrap');
    wrap.append(element);
    return wrap;
  }

  function investorsTable(investments) {
    if (investments.length === 0) return el('p', 'muted', t('dash.noInvestors'));
    return table(
      [['dash.colInvestor', ''], ['dash.colContact', ''], ['portfolio.colAmount', 'num'], ['portfolio.colShare', 'num'], ['portfolio.colDate', '']],
      investments.map((inv) => {
        const row = document.createElement('tr');
        row.append(
          el('td', '', `${inv.first_name} ${inv.last_name}`),   // typed by the investor: textContent
          el('td', '', `${inv.phone} · ${inv.email}`),
          el('td', 'num', moneyFull(inv.amount)),
          el('td', 'num', percent(inv.equity_pct, 4)),
          el('td', '', formatDate(inv.paid_at)),
        );
        return row;
      }),
    );
  }

  function roundsTable(rounds) {
    return table(
      [['company.round', ''], ['company.stage', ''], ['company.goalLabel', 'num'], ['dash.raised', 'num'], ['dash.investors', 'num'], ['market.status', ''], ['company.closes', '']],
      rounds.map((r) => {
        const row = document.createElement('tr');
        const status = document.createElement('td');
        status.append(createStatus(r.display_status));
        row.append(
          el('td', '', t('company.roundNumber').replace('{n}', r.round_number)),
          el('td', '', t(`stage.${r.stage}`)),
          el('td', 'num', moneyFull(r.funding_goal)),
          el('td', 'num', `${moneyFull(r.raised)} · ${Math.round(r.progress_pct)}%`),
          el('td', 'num', String(r.investor_count)),
          status,
          el('td', '', formatDate(r.closes_at)),
        );
        return row;
      }),
    );
  }

  function renderDashboard() {
    const { company, rounds, investments } = dashboard;
    if (!company) return renderNoListing();
    const round = rounds[0];   // the latest round

    document.getElementById('dash-title').textContent = company.name;
    document.getElementById('dash-status').replaceChildren(createStatus(round.display_status));

    const parts = [];
    if (round.status === 'under_review') parts.push(el('div', 'notice', t('dash.underReview')));
    if (round.status === 'rejected') parts.push(el('div', 'notice notice-error', t('dash.rejected')));

    const summary = el('div', 'summary-row');
    summary.append(
      summaryCard(moneyFull(round.raised), t('dash.raised')),
      summaryCard(moneyFull(round.funding_goal), t('dash.goal')),
      summaryCard(String(round.investor_count), t('dash.investors')),
      summaryCard(percent((round.raised / round.valuation) * 100, 2), t('dash.equitySold')),
    );
    parts.push(summary, createShareBar({ ...round, status: round.display_status }));

    const links = el('p', 'dash-link');
    if (['raising', 'funded', 'closed'].includes(round.status)) {
      const view = el('a', '', t('dash.viewListing'));
      view.href = `company.html?id=${company.id}`;
      links.append(view);
    }
    // When the last round has ended, the business may apply for the next one
    if (!['under_review', 'raising'].includes(round.status) || round.display_status === 'closed') {
      const next = el('a', 'btn btn-primary', t('dash.nextRound'));
      next.href = 'listing-new.html';
      links.append(' ', next);
    }
    parts.push(links);

    // Chart: the biggest investors of this round (one bar per person)
    if (investments.length > 0) {
      const byInvestor = {};
      investments.forEach((inv) => {
        const name = `${inv.first_name} ${inv.last_name}`;
        byInvestor[name] = (byInvestor[name] || 0) + inv.amount;
      });
      const chartPanel = el('section', 'panel chart-panel');
      const chart = el('div', 'bar-chart');
      chartPanel.append(el('h2', '', t('dash.chartTitle')), chart);
      renderBarChart(chart, Object.entries(byInvestor)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6)
        .map(([name, amount]) => ({ label: name, value: amount, text: moneyShort(amount) })));
      parts.push(chartPanel);
    }

    const investorsSection = el('section');
    investorsSection.append(el('h2', '', t('dash.recentInvestors')), investorsTable(investments));
    const roundsSection = el('section');
    roundsSection.append(el('h2', '', t('company.history')), roundsTable(rounds));
    parts.push(investorsSection, roundsSection);

    box.replaceChildren(...parts);
  }

  async function loadDashboard() {
    try {
      dashboard = await api('/api/dashboard');
      renderDashboard();
      // While the round is waiting for an admin, check again every 20 seconds
      clearTimeout(refreshTimer);
      if (dashboard.company && dashboard.rounds[0].status === 'under_review') {
        refreshTimer = setTimeout(loadDashboard, 20000);
      }
    } catch (err) {
      box.replaceChildren();
      showNotice(notice, err.message, 'error');
    }
  }

  document.addEventListener('languagechange', () => {
    if (dashboard) renderDashboard();
  });

  if (requireUser('business')) loadDashboard();
}

document.addEventListener('DOMContentLoaded', initDashboardPage);
