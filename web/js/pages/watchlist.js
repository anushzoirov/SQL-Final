// =====================================================================
// pages/watchlist.js — the investor's saved companies
// =====================================================================

// The saved companies come from GET /api/watchlist (the watchlist table
// joined to the company_cards view).
function initWatchlistPage() {
  let allCompanies = [];
  const cardsBox = document.getElementById('cards');

  function renderWatchlist() {
    const companies = allCompanies.filter((company) => isWatched(company.id));
    cardsBox.replaceChildren();

    if (companies.length === 0) {
      const empty = el('div', 'empty');
      empty.append(el('p', '', t('watch.empty')));
      const link = el('a', 'btn btn-primary', t('home.ctaInvest'));
      link.href = 'marketplace.html';
      empty.append(link);
      cardsBox.append(empty);
      return;
    }

    // When a heart is clicked here, the list is drawn again without that card
    companies.forEach((company) => cardsBox.append(renderCompanyCard(company, renderWatchlist)));
  }

  async function load() {
    if (!requireUser('investor')) return;   // the watchlist needs an investor account
    allCompanies = (await api('/api/watchlist')).companies;
    renderWatchlist();
  }

  document.addEventListener('languagechange', () => {
    if (allCompanies.length > 0) renderWatchlist();
  });

  load();
}

document.addEventListener('DOMContentLoaded', initWatchlistPage);
