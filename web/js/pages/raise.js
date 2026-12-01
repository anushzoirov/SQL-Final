// =====================================================================
// pages/raise.js — "Plan your round" calculator and funded companies
// =====================================================================

function initRaisePage() {
  const goalInput = document.getElementById('plan-goal');
  const valuationInput = document.getElementById('plan-valuation');
  const FEE = 0.05;   // 5% of the money raised, only if the round succeeds

  function updatePlan() {
    const goal = Number(goalInput.value);
    const valuation = Number(valuationInput.value);
    const share = goal > 0 && valuation > 0 ? (goal / valuation) * 100 : 0;
    let error = '';
    if (goal < 1000000) error = t('listing.errorGoal');
    else if (share < 1 || share > 49) error = t('listing.errorEquity');

    document.getElementById('plan-share').textContent = percent(share, 2);
    document.getElementById('plan-keep').textContent = percent(100 - share, 2);
    document.getElementById('plan-fee').textContent = moneyFull(goal * FEE);
    document.getElementById('plan-receive').textContent = moneyFull(goal * (1 - FEE));
    document.getElementById('plan-bar').style.width = `${Math.min(share, 100)}%`;
    document.getElementById('plan-error').textContent = error;
  }

  async function showFunded() {
    const companies = await loadCompanies();
    const funded = companies.filter((c) => c.status === 'funded').slice(0, 3);
    document.getElementById('funded').replaceChildren(...funded.map((c) => renderCompanyCard(c)));
  }

  goalInput.addEventListener('input', updatePlan);
  valuationInput.addEventListener('input', updatePlan);
  document.addEventListener('languagechange', () => {
    updatePlan();
    showFunded();
  });
  updatePlan();
  showFunded();
}

document.addEventListener('DOMContentLoaded', initRaisePage);
