// =====================================================================
// pages/company.js — one company: details, funding progress, calculator
// =====================================================================

function initCompanyPage() {
  let company = null;
  let rounds = [];     // all public rounds of the company (funding history)
  const byId = (id) => document.getElementById(id);

  async function loadCompany(id) {
    try {
      const data = await api(`/api/companies/${id}`);
      rounds = data.rounds;
      return data.company;
    } catch (err) {
      if (err.status === 404) return null;
      throw err;
    }
  }

  function refreshWatchButton() {
    byId('watch-btn').textContent = t(isWatched(company.id) ? 'company.unsave' : 'company.save');
  }

  function fillPage() {
    document.title = `${company.name} — ORTAQ`;

    const mono = byId('c-monogram');
    mono.className = `monogram cover-${INDUSTRY_COVERS[company.industry] || 'wheat'}`;
    mono.textContent = company.name.charAt(0);

    byId('c-name').textContent = company.name;
    byId('c-meta').textContent = `${t(`industry.${company.industry}`)} · ${cityName(company)}`;
    byId('c-tagline').textContent = company.tagline;
    byId('c-description').textContent = company.description;
    byId('c-funds').textContent = company.use_of_funds;

    byId('c-goal-full').textContent = moneyFull(company.funding_goal);
    byId('c-closes').textContent = formatDate(company.closes_at);
    byId('c-valuation').textContent = moneyFull(company.valuation);
    byId('c-equity').textContent = percent(equityOffered(company));
    byId('c-min').textContent = moneyFull(company.min_investment);
    byId('c-stage').textContent = t(`stage.${company.stage}`);
    byId('c-founded').textContent = company.founded_year || '—';
    byId('c-round').textContent = t('company.roundNumber').replace('{n}', company.round_number);
    byId('c-employees').textContent = company.employees || '—';

    byId('c-status').replaceChildren(createStatus(company.status));
    byId('c-days').replaceChildren(company.status === 'raising' ? createDeadline(company) : '');
    byId('c-raised').textContent = moneyFull(company.raised);
    byId('c-goal').textContent = t('company.goal').replace('{goal}', moneyFull(company.funding_goal));
    byId('c-bar').replaceChildren(createShareBar(company));
    byId('c-progress').textContent = t('company.progress')
      .replace('{pct}', progressOf(company))
      .replace('{n}', company.investor_count);

    const investBtn = byId('invest-btn');
    // Businesses cannot invest or save companies
    byId('watch-btn').classList.toggle('hidden', getRole() === 'business');
    if (company.status === 'raising' && daysLeft(company) >= 0 && getRole() !== 'business') {
      investBtn.href = `invest.html?id=${company.id}`;
      investBtn.classList.remove('hidden');
    } else {
      investBtn.classList.add('hidden');
    }
    refreshWatchButton();
    renderRounds();
  }

  // Funding history: every public round of this company
  function renderRounds() {
    const head = document.createElement('tr');
    for (const [key, cls] of [['company.round', ''], ['company.stage', ''], ['company.goalLabel', 'num'], ['dash.raised', 'num'], ['market.status', ''], ['company.closes', '']]) {
      const th = el('th', cls, t(key));
      th.scope = 'col';
      head.append(th);
    }
    const body = document.createElement('tbody');
    for (const r of rounds) {
      const row = document.createElement('tr');
      const status = document.createElement('td');
      status.append(createStatus(r.status));
      row.append(
        el('td', '', t('company.roundNumber').replace('{n}', r.round_number)),
        el('td', '', t(`stage.${r.stage}`)),
        el('td', 'num', moneyShort(r.funding_goal)),
        el('td', 'num', `${moneyShort(r.raised)} · ${Math.round(r.progress_pct)}%`),
        status,
        el('td', '', formatDate(r.closes_at)),
      );
      body.append(row);
    }
    const thead = document.createElement('thead');
    thead.append(head);
    const table = document.createElement('table');
    table.append(thead, body);
    byId('c-rounds').replaceChildren(table);
  }

  async function load() {
    const id = getParam('id');
    company = id ? await loadCompany(id) : null;
    byId('loading').classList.add('hidden');

    if (!company) {
      showNotice(byId('page-notice'), t('company.notFound'), 'error');
      return;
    }

    fillPage();
    byId('company').classList.remove('hidden');

    byId('watch-btn').addEventListener('click', async () => {
      if (!canWatch()) return;   // guests are sent to log in
      await toggleWatch(company.id);
      refreshWatchButton();
    });
    document.addEventListener('watchlistchange', refreshWatchButton);
    showSimilar();

    const amountInput = byId('calc-amount');
    amountInput.value = company.min_investment;
    amountInput.min = company.min_investment;
    setupCalculator({
      input: amountInput,
      share: byId('calc-share'),
      text: byId('calc-text'),
      error: byId('calc-error'),
    }, company);
  }

  // Three other raising companies in the same industry, closest to their goal first
  async function showSimilar() {
    const { companies } = await loadCompanies({ industry: company.industry, status: 'raising', sort: 'progress_desc', limit: 4 });
    const others = companies.filter((c) => c.id !== company.id).slice(0, 3);
    byId('similar').replaceChildren(...others.map((c) => renderCompanyCard(c)));
  }

  document.addEventListener('languagechange', () => {
    if (company) {
      fillPage();
      showSimilar();
    }
  });

  load();
}

document.addEventListener('DOMContentLoaded', initCompanyPage);
