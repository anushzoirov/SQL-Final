// =====================================================================
// admin/investments.js — the newest investments, refreshed every 10 seconds
// Query: live_investments (latest payment attempt per investment)
// =====================================================================

function initLive() {
  const statusSelect = document.getElementById('status');
  const auto = document.getElementById('auto');
  let timer = null;

  async function load() {
    clearTimeout(timer);
    try {
      const { investments } = await api(`/api/admin/investments?limit=60&status=${statusSelect.value}`);
      document.getElementById('live-table').replaceChildren(latestTable(investments));
      document.getElementById('live-updated').textContent = `Updated ${new Date().toLocaleTimeString('en-GB')}. The newest investments and the result of their latest payment attempt.`;
    } catch (err) {
      showNotice(document.getElementById('live-table'), err.message, 'error');
    }
    if (auto.checked) timer = setTimeout(load, 10000);
  }

  statusSelect.addEventListener('change', load);
  auto.addEventListener('change', load);
  load();
}

if (IS_ADMIN) document.addEventListener('DOMContentLoaded', initLive);
