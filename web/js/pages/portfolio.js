// =====================================================================
// pages/portfolio.js — the investor's investments and certificates
// =====================================================================

function initPortfolioPage() {
  let investments = null;
  const box = document.getElementById('portfolio');
  const notice = document.getElementById('portfolio-notice');

  // One row of the table
  function investmentRow(inv) {
    const row = document.createElement('tr');

    const companyCell = document.createElement('td');
    const link = el('a', '', inv.company_name);
    link.href = `company.html?id=${inv.company_id}`;
    companyCell.append(link);

    const statusCell = document.createElement('td');
    const statusClass = { paid: 'raising', pending: 'under_review', failed: 'closed' }[inv.status];
    statusCell.append(el('span', `status status-${statusClass}`, t(`investment.${inv.status}`)));

    const actionCell = document.createElement('td');
    if (inv.status === 'paid') {
      const download = el('button', 'link-btn', t('portfolio.download'));
      download.type = 'button';
      download.addEventListener('click', () => {
        downloadFile(`/api/investments/${inv.id}/certificate`, `ORTAQ-certificate-${inv.certificate_no}.pdf`)
          .catch((err) => showNotice(notice, err.message, 'error'));
      });
      actionCell.append(download);
    } else if (inv.status === 'pending') {
      const pay = el('a', '', t('portfolio.completePayment'));
      pay.href = `payment.html?ref=${encodeURIComponent(inv.pending_reference)}`;
      actionCell.append(pay);
    } else if (inv.round_status === 'raising') {
      // The payment failed, but the round is still open: start a new attempt
      const retry = el('button', 'link-btn', t('portfolio.tryAgain'));
      retry.type = 'button';
      retry.addEventListener('click', async () => {
        try {
          const data = await api(`/api/investments/${inv.id}/retry`, { method: 'POST', body: {} });
          location.href = `payment.html?ref=${encodeURIComponent(data.reference)}`;
        } catch (err) {
          showNotice(notice, err.message, 'error');
        }
      });
      actionCell.append(retry);
    } else {
      actionCell.append(el('span', 'muted', '—'));
    }

    // How to reach the company (its owner's phone and email)
    const contactCell = document.createElement('td');
    contactCell.append(el('div', '', inv.company_phone || '—'), el('div', 'muted small', inv.company_email || ''));

    row.append(
      companyCell,
      contactCell,
      el('td', 'num', moneyFull(inv.amount)),
      el('td', 'num', percent(inv.equity_pct, 4)),
      statusCell,
      el('td', '', formatDate(inv.paid_at || inv.created_at)),
      actionCell,
    );
    return row;
  }

  function renderPortfolio() {
    box.replaceChildren();

    if (investments.length === 0) {
      const empty = el('div', 'empty');
      empty.append(el('p', '', t('portfolio.empty')));
      const link = el('a', 'btn btn-primary', t('entry.investCta'));
      link.href = 'marketplace.html';
      empty.append(link);
      box.append(empty);
      return;
    }

    const paid = investments.filter((inv) => inv.status === 'paid');
    const total = paid.reduce((sum, inv) => sum + inv.amount, 0);
    const companies = new Set(paid.map((inv) => inv.company_id)).size;

    const summary = el('div', 'summary-row');
    summary.append(
      summaryCard(moneyFull(total), t('portfolio.total')),
      summaryCard(String(companies), t('portfolio.companies')),
      summaryCard(String(paid.length), t('portfolio.certificates')),
    );

    const headRow = document.createElement('tr');
    const columns = [
      ['portfolio.colCompany', ''], ['portfolio.colContact', ''], ['portfolio.colAmount', 'num'], ['portfolio.colShare', 'num'],
      ['portfolio.colStatus', ''], ['portfolio.colDate', ''], ['portfolio.colCertificate', ''],
    ];
    for (const [key, cls] of columns) {
      const th = el('th', cls, t(key));
      th.scope = 'col';
      headRow.append(th);
    }
    const head = document.createElement('thead');
    head.append(headRow);

    const body = document.createElement('tbody');
    investments.forEach((inv) => body.append(investmentRow(inv)));
    const table = document.createElement('table');
    table.append(head, body);

    const wrap = el('div', 'table-wrap');
    wrap.append(table);

    // Chart: how the money is spread across industries
    const totals = {};
    paid.forEach((inv) => { totals[inv.industry] = (totals[inv.industry] || 0) + inv.amount; });
    const chartPanel = el('section', 'panel chart-panel');
    const chart = el('div', 'bar-chart');
    chartPanel.append(el('h2', '', t('portfolio.chartTitle')), chart);
    renderBarChart(chart, Object.entries(totals)
      .sort((a, b) => b[1] - a[1])
      .map(([industry, amount]) => ({ label: t(`industry.${industry}`), value: amount, text: moneyShort(amount) })));

    box.append(summary, chartPanel, wrap);
  }

  async function load() {
    if (!requireUser('investor')) return;
    try {
      investments = (await api('/api/investments')).investments;
      renderPortfolio();
    } catch (err) {
      box.replaceChildren();
      showNotice(notice, err.message, 'error');
    }
  }

  document.addEventListener('languagechange', () => {
    if (investments) renderPortfolio();
  });

  load();
}

document.addEventListener('DOMContentLoaded', initPortfolioPage);
