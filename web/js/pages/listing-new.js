// =====================================================================
// pages/listing-new.js — a business creates its listing
// =====================================================================

// =====================================================================
// 4. New listing page — a business creates its listing.
// Checks every field, and shows the equity offered live while the goal
// and valuation are typed (goal ÷ valuation × 100).
// Topic check: equity offered must be between 1% and 49%.
// =====================================================================

function initListingPage() {
  const form = document.getElementById('listing-form');
  const field = (id) => document.getElementById(id);
  const goalInput = field('funding-goal');
  const valuationInput = field('valuation');
  const taglineInput = field('tagline');
  const notice = field('listing-notice');

  function fillIndustryOptions() {
    const select = field('industry');
    const current = select.value;
    const placeholder = el('option', '', t('listing.choose'));
    placeholder.value = '';
    select.replaceChildren(placeholder);
    for (const industry of INDUSTRIES) {
      const option = el('option', '', t(`industry.${industry}`));
      option.value = industry;
      select.append(option);
    }
    select.value = current;
  }

  // Live preview of the share the business gives away
  function updateEquityPreview() {
    const goal = Number(goalInput.value);
    const valuation = Number(valuationInput.value);
    const preview = field('equity-preview');
    if (goal > 0 && valuation > 0) {
      const equity = (goal / valuation) * 100;
      preview.textContent = t('listing.equityPreview')
        .replace('{equity}', percent(equity, 2))
        .replace('{goal}', moneyFull(goal));
    } else {
      preview.textContent = t('listing.equityEmpty');
    }
  }

  function updateTaglineCount() {
    field('tagline-count').textContent = `${taglineInput.value.length} / 80`;
  }

  function validateListingForm() {
    clearFieldErrors(form);
    let ok = true;
    const fail = (input, message) => { setFieldError(input, message); ok = false; };
    const text = (id) => field(id).value.trim();

    if (text('name') === '') fail(field('name'), t('listing.errorName'));
    if (field('industry').value === '') fail(field('industry'), t('listing.errorIndustry'));
    if (text('city') === '') fail(field('city'), t('listing.errorCity'));
    if (field('stage').value === '') fail(field('stage'), t('listing.errorStage'));

    const founded = Number(field('founded').value);
    if (field('founded').value !== '' && (founded < 1990 || founded > new Date().getFullYear())) {
      fail(field('founded'), t('listing.errorFounded').replace('{year}', new Date().getFullYear()));
    }
    const employees = Number(field('employees').value);
    if (field('employees').value !== '' && !(Number.isInteger(employees) && employees >= 1 && employees <= 100000)) {
      fail(field('employees'), t('listing.errorEmployees'));
    }
    if (text('tagline').length < 10) fail(taglineInput, t('listing.errorTagline'));
    if (text('description').length < 50) fail(field('description'), t('listing.errorDescription'));
    if (text('use-of-funds').length < 20) fail(field('use-of-funds'), t('listing.errorFunds'));

    const goal = Number(goalInput.value);
    const valuation = Number(valuationInput.value);
    const minimum = Number(field('min-investment').value);
    if (!(goal >= 1000000)) fail(goalInput, t('listing.errorGoal'));
    if (!(valuation > goal)) fail(valuationInput, t('listing.errorValuation'));
    else {
      const equity = (goal / valuation) * 100;
      if (equity < 1 || equity > 49) fail(valuationInput, t('listing.errorEquity'));
    }
    if (!(minimum >= 1000) || minimum > goal) fail(field('min-investment'), t('listing.errorMin'));
    return ok;
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    showNotice(notice, '');
    if (!validateListingForm()) {
      focusFirstError(form);
      return;
    }

    const button = field('listing-btn');
    button.disabled = true;
    try {
      await api('/api/companies', {
        method: 'POST',
        body: {
          name: field('name').value.trim(),
          industry: field('industry').value,
          city: field('city').value.trim(),
          stage: field('stage').value,
          founded: field('founded').value || null,
          employees: field('employees').value || null,
          tagline: taglineInput.value.trim(),
          description: field('description').value.trim(),
          use_of_funds: field('use-of-funds').value.trim(),
          funding_goal: Number(goalInput.value),
          valuation: Number(valuationInput.value),
          min_investment: Number(field('min-investment').value),
        },
      });
      form.reset();
      showNotice(notice, t('listing.success'), 'success');
      setTimeout(() => { location.href = 'dashboard.html'; }, 1500);
    } catch (err) {
      showNotice(notice, err.message, 'error');
      showServerFieldErrors(form, err.fields);
      button.disabled = false;
    }
  });

  async function load() {
    if (!requireUser('business')) return;

    // One listing per account: if there is one already, go to the dashboard instead
    try {
      const data = await api('/api/dashboard');
      if (data.company) {
        showNotice(notice, t('listing.exists'), '');
        const link = el('a', 'btn btn-primary', t('nav.dashboard'));
        link.href = 'dashboard.html';
        const edit = el('a', 'btn btn-outline', t('profile.business'));
        edit.href = 'profile.html';
        const buttons = el('div', 'actions');
        buttons.append(link, edit);
        notice.append(buttons);
        return;
      }
    } catch (err) {
      showNotice(notice, err.message, 'error');
      return;
    }

    fillIndustryOptions();
    updateEquityPreview();
    updateTaglineCount();
    form.classList.remove('hidden');
  }

  goalInput.addEventListener('input', updateEquityPreview);
  valuationInput.addEventListener('input', updateEquityPreview);
  taglineInput.addEventListener('input', updateTaglineCount);
  document.addEventListener('languagechange', () => {
    fillIndustryOptions();
    updateEquityPreview();
  });

  load();
}

document.addEventListener('DOMContentLoaded', initListingPage);
