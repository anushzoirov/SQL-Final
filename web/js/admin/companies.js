// =====================================================================
// admin/companies.js — every company with rounds, investors and fees
// Queries: companies_list, companies_count
// =====================================================================

const COMPANIES_PAGE = 25;

function initCompanies() {
  let offset = 0;
  let searchTimer = null;
  const search = document.getElementById('search');
  const industry = document.getElementById('industry');

  async function fillIndustries() {
    const { industries } = await api('/api/admin/lookups');
    for (const i of industries) {
      const option = el('option', '', i.name_en);
      option.value = i.code;
      industry.append(option);
    }
  }

  async function load() {
    const params = new URLSearchParams({ industry: industry.value, q: search.value.trim(), limit: COMPANIES_PAGE, offset });
    const { companies, total } = await api(`/api/admin/companies?${params}`);
    document.getElementById('companies-table').replaceChildren(buildTable([
      { label: 'Company', value: (c) => {
        // Link to the public page (it exists once the company has a public round)
        const box = document.createElement('div');
        const link = el('a', '', c.name);
        link.href = `../company.html?id=${c.id}`;
        box.append(link, el('span', 'sub', c.industry));
        return box;
      } },
      { label: 'City', value: (c) => twoLines(c.city, c.region) },
      { label: 'Owner', value: (c) => c.owner },
      { label: 'Rounds', cls: 'num', value: (c) => count(c.rounds) },
      { label: 'Latest round', value: (c) => pill(c.latest_status) },
      { label: 'Investors', cls: 'num', value: (c) => count(c.investors) },
      { label: 'Raised (all rounds)', cls: 'num', value: (c) => tenge(c.total_raised) },
      { label: 'ORTAQ fees', cls: 'num', value: (c) => tenge(c.fees) },
    ], companies, null, 'No companies match.'));
    renderPager(document.getElementById('companies-pager'), { total, offset, limit: COMPANIES_PAGE, onChange: (o) => { offset = o; load(); } });
  }

  search.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => { offset = 0; load(); }, 300);
  });
  industry.addEventListener('change', () => { offset = 0; load(); });
  fillIndustries();
  load();
}

if (IS_ADMIN) document.addEventListener('DOMContentLoaded', initCompanies);
