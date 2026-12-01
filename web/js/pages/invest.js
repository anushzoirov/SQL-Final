// =====================================================================
// pages/invest.js — choose an amount, then go to the payment page
// =====================================================================

function initInvestPage() {
  let company = null;
  const form = document.getElementById('invest-form');
  const amountInput = document.getElementById('amount');
  const riskBox = document.getElementById('risk');
  const notice = document.getElementById('form-notice');

  function fillText() {
    const left = company.funding_goal - company.raised;
    document.getElementById('invest-title').textContent = t('invest.titleCompany').replace('{company}', company.name);
    document.getElementById('invest-lead').textContent = t('invest.lead')
      .replace('{valuation}', moneyFull(company.valuation));
    document.getElementById('amount-hint').textContent = t('invest.hint')
      .replace('{min}', moneyFull(company.min_investment))
      .replace('{left}', moneyFull(left));
  }

  // Shows a message next to each wrong field. Returns true if all is fine.
  function validateInvestForm() {
    const amount = Number(amountInput.value);
    let amountError = '';
    if (amountInput.value.trim() === '') amountError = t('invest.errorEmpty');
    else if (!Number.isInteger(amount)) amountError = t('invest.errorWhole');
    else amountError = checkAmount(amount, company);

    document.getElementById('amount-error').textContent = amountError;
    amountInput.closest('.field').classList.toggle('is-invalid', amountError !== '');

    const riskError = riskBox.checked ? '' : t('invest.errorRisk');
    document.getElementById('risk-error').textContent = riskError;

    return amountError === '' && riskError === '';
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!validateInvestForm()) return;

    const button = document.getElementById('submit-btn');
    button.disabled = true;
    try {
      const data = await api('/api/investments', {
        method: 'POST',
        body: {
          round_id: company.round_id,
          amount: Number(amountInput.value),
          method: form.querySelector('input[name="method"]:checked').value,
        },
      });
      location.href = `payment.html?ref=${encodeURIComponent(data.reference)}`;
    } catch (err) {
      showNotice(notice, err.message, 'error');
      button.disabled = false;
    }
  });

  async function load() {
    if (!requireUser('investor')) return;

    const id = Number(getParam('id'));
    try {
      company = (await api(`/api/companies/${id}`)).company;
    } catch (err) {
      showNotice(notice, err.status === 404 ? t('company.notFound') : err.message, 'error');
      return;
    }
    if (company.status !== 'raising') {
      showNotice(notice, t('invest.closed'), 'error');
      return;
    }

    document.getElementById('back-link').href = `company.html?id=${company.id}`;
    fillText();
    amountInput.value = company.min_investment;
    setupCalculator({
      input: amountInput,
      share: document.getElementById('share'),
      text: document.getElementById('share-text'),
      error: document.getElementById('amount-error'),
    }, company);
    form.classList.remove('hidden');
  }

  document.addEventListener('languagechange', () => {
    if (company) fillText();
  });

  load();
}

document.addEventListener('DOMContentLoaded', initInvestPage);
