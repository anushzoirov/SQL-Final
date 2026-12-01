// =====================================================================
// pages/marketplace.js — all companies with search, industry filter,
// status filter and sorting.
//
// The database does the work: every change sends the filters to
// GET /api/companies, which runs one query with WHERE, ORDER BY and
// LIMIT/OFFSET on the company_cards view. "Show more" asks for the next
// page (OFFSET grows by PAGE_SIZE).
// =====================================================================

const PAGE_SIZE = 24;

function initMarketplace() {
  let activeIndustry = 'all';     // the industry chip that is pressed
  let shown = [];                 // companies currently on the page
  let total = 0;                  // how many match the filters in the database
  let requestNo = 0;              // ignore answers to older requests
  let searchTimer = null;

  const cardsBox = document.getElementById('cards');
  const searchInput = document.getElementById('search');
  const statusSelect = document.getElementById('status-filter');
  const sortSelect = document.getElementById('sort');
  const countText = document.getElementById('result-count');
  const noticeBox = document.getElementById('market-notice');
  const chipsBox = document.getElementById('industry-chips');
  const moreButton = document.getElementById('load-more');

  // Industry filter buttons
  function renderChips() {
    chipsBox.replaceChildren();
    for (const industry of ['all', ...INDUSTRIES]) {
      const chip = el('button', 'chip', t(industry === 'all' ? 'market.allIndustries' : `industry.${industry}`));
      chip.type = 'button';
      chip.dataset.industry = industry;
      chip.setAttribute('aria-pressed', String(industry === activeIndustry));
      chipsBox.append(chip);
    }
  }

  // The filters as query parameters for the server
  function filters(offset) {
    return {
      q: searchInput.value.trim(),
      industry: activeIndustry === 'all' ? '' : activeIndustry,
      status: statusSelect.value === 'all' ? '' : statusSelect.value,
      sort: sortSelect.value,
      limit: PAGE_SIZE,
      offset,
    };
  }

  function renderCards() {
    cardsBox.replaceChildren();
    countText.textContent = t('market.count').replace('{n}', total.toLocaleString(locale()));

    if (shown.length === 0) {
      const empty = el('div', 'empty');
      empty.append(el('p', '', t('market.empty')));
      const reset = el('button', 'btn btn-outline', t('market.reset'));
      reset.type = 'button';
      reset.addEventListener('click', resetFilters);
      empty.append(reset);
      cardsBox.append(empty);
    } else {
      cardsBox.append(...shown.map((company) => renderCompanyCard(company)));
    }
    moreButton.classList.toggle('hidden', shown.length >= total);
  }

  // First page (after any filter change) or the next page ("Show more")
  async function load(append = false) {
    const myRequest = ++requestNo;
    showNotice(noticeBox, '');
    moreButton.disabled = true;
    try {
      const data = await loadCompanies(filters(append ? shown.length : 0));
      if (myRequest !== requestNo) return;   // a newer request already started
      shown = append ? [...shown, ...data.companies] : data.companies;
      total = data.total;
      renderCards();
    } catch (err) {
      cardsBox.replaceChildren();
      showNotice(noticeBox, err.message || t('market.loadError'), 'error');
    } finally {
      moreButton.disabled = false;
    }
  }

  function resetFilters() {
    searchInput.value = '';
    statusSelect.value = 'all';
    sortSelect.value = 'recommended';
    activeIndustry = 'all';
    renderChips();
    load();
  }

  chipsBox.addEventListener('click', (event) => {
    const chip = event.target.closest('.chip');
    if (!chip) return;
    activeIndustry = chip.dataset.industry;
    chipsBox.querySelectorAll('.chip').forEach((c) => c.setAttribute('aria-pressed', String(c === chip)));
    load();
  });
  // Wait until typing pauses, so we do not query the database on every key
  searchInput.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => load(), 300);
  });
  statusSelect.addEventListener('change', () => load());
  sortSelect.addEventListener('change', () => load());
  moreButton.addEventListener('click', () => load(true));
  document.addEventListener('languagechange', () => {
    renderChips();
    if (shown.length > 0) renderCards();
  });

  renderChips();
  load();
}

document.addEventListener('DOMContentLoaded', initMarketplace);
