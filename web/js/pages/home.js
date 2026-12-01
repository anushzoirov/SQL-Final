// =====================================================================
// pages/home.js — home page: platform numbers, featured companies, industry chart
// =====================================================================

// ---------------------------------------------------------------------
// Home page: platform numbers and three featured companies.
// Loaded from the server.
// ---------------------------------------------------------------------
function initHomePage() {
  let stats = null;
  let featured = [];
  const featuredBox = document.getElementById('featured');

  function showStats() {
    document.getElementById('stat-raising').textContent = stats.raising;
    document.getElementById('stat-investors').textContent = stats.investors.toLocaleString(locale());
    document.getElementById('stat-raised').textContent = moneyShort(stats.total_raised);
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
    const companies = await loadCompanies();
    featured = companies
      .filter((c) => c.status === 'raising')
      .sort((a, b) => progressOf(b) - progressOf(a))
      .slice(0, 3);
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

// ---------------------------------------------------------------------
// Home page chart: money raised in each industry, biggest first.
// renderBarChart (components.js) draws the bars.
// ---------------------------------------------------------------------
function initIndustryChart() {
  let companies = [];

  function drawChart() {
    const totals = {};
    companies.forEach((c) => { totals[c.industry] = (totals[c.industry] || 0) + c.raised; });
    const rows = Object.entries(totals)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([industry, raised]) => ({ label: t(`industry.${industry}`), value: raised, text: moneyShort(raised) }));
    renderBarChart(document.getElementById('industry-chart'), rows);
  }

  async function load() {
    companies = await loadCompanies();
    drawChart();
  }

  document.addEventListener('languagechange', () => {
    if (companies.length > 0) drawChart();
  });

  load();
}

document.addEventListener('DOMContentLoaded', () => {
  initHomePage();
  initIndustryChart();
});
