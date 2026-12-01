// =====================================================================
// pages/home.js — home page: platform numbers, the three rounds closest
// to their goal, and money raised per industry. All from the database.
// =====================================================================

function initHomePage() {
  let stats = null;
  let featured = [];
  const featuredBox = document.getElementById('featured');

  function showStats() {
    document.getElementById('stat-raising').textContent = stats.raising.toLocaleString(locale());
    document.getElementById('stat-investors').textContent = stats.investments.toLocaleString(locale());
    document.getElementById('stat-raised').textContent = moneyShort(stats.total_raised);

    // Money raised in each industry, biggest first (the query groups by industry)
    renderBarChart(document.getElementById('industry-chart'), stats.industries.slice(0, 6).map((row) => ({
      label: t(`industry.${row.industry}`), value: row.raised, text: moneyShort(row.raised),
    })));
  }

  function showFeatured() {
    featuredBox.replaceChildren(...featured.map((company) => renderCompanyCard(company)));
  }

  async function loadStats() {
    stats = await api('/api/stats');
    showStats();
  }

  // The three open rounds that are closest to their goal
  async function loadFeatured() {
    featured = (await loadCompanies({ status: 'raising', sort: 'progress_desc', limit: 3 })).companies;
    showFeatured();
  }

  // Numbers are written differently in Russian, so redraw on language change
  document.addEventListener('languagechange', () => {
    if (stats) showStats();
    if (featured.length > 0) showFeatured();
  });

  loadStats();
  loadFeatured();
}

document.addEventListener('DOMContentLoaded', initHomePage);
