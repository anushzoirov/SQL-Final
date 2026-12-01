// =====================================================================
// pages/listing-new.js — a business applies for a funding round.
//
// Two cases:
//   * no company yet   → company details + round 1   (POST /api/companies)
//   * company exists,   → only the next round's terms (POST /api/companies/mine/rounds)
//     last round ended
// If a round is still open or under review, the business is sent to the
// dashboard instead (the database allows one open round per company).
//
// The equity offered is shown live while the goal and valuation are typed
// (goal ÷ valuation × 100). It must be between 1% and 49%.
// =====================================================================

function initListingPage() {
  const form = document.getElementById('listing-form');
  const field = (id) => document.getElementById(id);
  const goalInput = field('funding-goal');
  const valuationInput = field('valuation');
  const taglineInput = field('tagline');
  const notice = field('listing-notice');
  let hasCompany = false;

  function fillIndustryOptions() {
    const select = field('industry');
    const current = select.value;
    const placeholder = el('option', '', t('listing.choose'));
    placeholder.value = '';
    select.replaceChildren(placeholder, ...INDUSTRIES.map((industry) => {
      const option = el('option', '', t(`industry.${industry}`));
      option.value = industry;
      return option;
    }));
    select.value = current;
  }

  // Live preview of the share the business gives away
  function updateEquityPreview() {
    const goal = Number(goalInput.value);
    const valuation = Number(valuationInput.value);
    field('equity-preview').textContent = goal > 0 && valuation > 0
      ? t('listing.equityPreview').replace('{equity}', percent((goal / valuation) * 100, 2)).replace('{goal}', moneyFull(goal))
      : t('listing.equityEmpty');
  }

  function updateTaglineCount() {
    field('tagline-count').textContent = `${taglineInput.value.length} / 80`;
  }

  function validateListingForm() {
    clearFieldErrors(form);
    let ok = true;
    const fail = (input, message) => { setFieldError(input, message); ok = false; };
    const text = (id) => field(id).value.trim();

    if (!hasCompany) {
      if (text('name') === '') fail(field('name'), t('listing.errorName'));
      if (field('industry').value === '') fail(field('industry'), t('listing.errorIndustry'));
      if (field('city-id').value === '') fail(field('city-id'), t('listing.errorCity'));
      const founded = Number(field('founded-year').value);
      if (field('founded-year').value !== '' && (founded < 1990 || founded > new Date().getFullYear())) {
        fail(field('founded-year'), t('listing.errorFounded').replace('{year}', new Date().getFullYear()));
      }
      const employees = Number(field('employees').value);
      if (field('employees').value !== '' && !(Number.isInteger(employees) && employees >= 1 && employees <= 100000)) {
        fail(field('employees'), t('listing.errorEmployees'));
      }
      if (text('tagline').length < 10) fail(taglineInput, t('listing.errorTagline'));
      if (text('description').length < 50) fail(field('description'), t('listing.errorDescription'));
    }

    if (field('stage').value === '') fail(field('stage'), t('listing.errorStage'));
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

  function roundTerms() {
    return {
      stage: field('stage').value,
      use_of_funds: field('use-of-funds').value.trim(),
      funding_goal: Number(goalInput.value),
      valuation: Number(valuationInput.value),
      min_investment: Number(field('min-investment').value),
      duration_days: Number(field('duration-days').value),
    };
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
      if (hasCompany) {
        await api('/api/companies/mine/rounds', { method: 'POST', body: roundTerms() });
      } else {
        await api('/api/companies', {
          method: 'POST',
          body: {
            name: field('name').value.trim(),
            industry: field('industry').value,
            city_id: Number(field('city-id').value),
            founded_year: field('founded-year').value || null,
            employees: field('employees').value || null,
            tagline: taglineInput.value.trim(),
            description: field('description').value.trim(),
            ...roundTerms(),
          },
        });
      }
      form.reset();
      showNotice(notice, t('listing.success'), 'success');
      setTimeout(() => { location.href = 'dashboard.html'; }, 1500);
    } catch (err) {
      showNotice(notice, err.message, 'error');
      showServerFieldErrors(form, err.fields);
      button.disabled = false;
    }
  });

  function showGoToDashboard(messageKey) {
    showNotice(notice, t(messageKey), '');
    const link = el('a', 'btn btn-primary', t('nav.dashboard'));
    link.href = 'dashboard.html';
    const buttons = el('div', 'actions');
    buttons.append(link);
    notice.append(buttons);
  }

  async function load() {
    if (!requireUser('business')) return;
    try {
      const data = await api('/api/dashboard');
      if (data.company) {
        const latest = data.rounds[0];
        if (latest && ['under_review', 'raising'].includes(latest.status)) {
          showGoToDashboard('listing.roundOpen');
          return;
        }
        // The company exists and its last round has ended: only the round terms are needed
        hasCompany = true;
        field('company-section').classList.add('hidden');
        document.querySelector('[data-i18n="listing.title"]').textContent = t('listing.nextRoundTitle').replace('{company}', data.company.name);
      }
    } catch (err) {
      showNotice(notice, err.message, 'error');
      return;
    }

    fillIndustryOptions();
    await fillCitySelect(field('city-id'));
    updateEquityPreview();
    updateTaglineCount();
    form.classList.remove('hidden');
  }

  goalInput.addEventListener('input', updateEquityPreview);
  valuationInput.addEventListener('input', updateEquityPreview);
  taglineInput.addEventListener('input', updateTaglineCount);
  document.addEventListener('languagechange', () => {
    fillIndustryOptions();
    fillCitySelect(field('city-id'));
    updateEquityPreview();
  });

  load();
}

document.addEventListener('DOMContentLoaded', initListingPage);
