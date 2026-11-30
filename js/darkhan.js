// =====================================================================
// darkhan.js — owner: Darkhan
//
// Graded features:
//   R4         · Form validation on register.html: the page does not
//                reload, each wrong field gets its own message, a success
//                message appears and the form is cleared. Topic check:
//                the person must be 18 or older.
//   Calculator · Live equity share while an amount is typed ("input"
//                event) on company.html and invest.html
//
// Also:
//   1. Form helpers (shared by every form)
//   2. Login page
//   3. Registration: step 1 (choose a role) and step 2 (R4)
//   4. New listing page (business creates its listing)
//   5. Business dashboard
//   6. Invest page
//   7. Payment page (demo bank)
//   8. Equity calculator
//   9. Profile page
//  10. Start
// =====================================================================


// =====================================================================
// 1. Form helpers
// Each field in the HTML looks like:
//   <div class="field"> <label/> <input id="email"/> <p class="field-error" id="email-error"></p> </div>
// =====================================================================

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_PATTERN = /^\+7\d{10}$/;   // +7 and 10 digits, spaces removed

// Shows (or clears, if message is "") the error under one field
function setFieldError(input, message) {
  const field = input.closest('.field');
  const errorBox = document.getElementById(`${input.id}-error`);
  errorBox.textContent = message;
  field.classList.toggle('is-invalid', message !== '');
  input.setAttribute('aria-invalid', String(message !== ''));
}

function clearFieldErrors(form) {
  form.querySelectorAll('.field-error').forEach((box) => { box.textContent = ''; });
  form.querySelectorAll('.field').forEach((field) => field.classList.remove('is-invalid'));
}

// Shows the per-field messages the server sent back (keys are field names).
// The server uses snake_case names, our inputs use kebab-case ids.
function showServerFieldErrors(form, fields) {
  for (const [name, message] of Object.entries(fields)) {
    const input = form.querySelector(`#${name.replaceAll('_', '-')}`);
    if (input) setFieldError(input, message);
  }
}

// Puts the cursor in the first field that has an error
function focusFirstError(form) {
  const first = form.querySelector('.field.is-invalid input, .field.is-invalid select, .field.is-invalid textarea');
  if (first) first.focus();
}

// Whole years between a birth date and today
function ageFrom(dateString) {
  const birth = new Date(dateString);
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const birthdayNotYet = today.getMonth() < birth.getMonth() ||
    (today.getMonth() === birth.getMonth() && today.getDate() < birth.getDate());
  if (birthdayNotYet) age -= 1;
  return age;
}

// Where to go after logging in: the page the visitor came from, if it is one of ours
function nextPage(fallback) {
  const next = getParam('next');
  return next && /^[a-z-]+\.html(\?[\w=&%-]*)?$/.test(next) ? next : fallback;
}

// Remove spaces, brackets and dashes: "+7 (701) 234-56-78" → "+77012345678"
function cleanPhone(value) {
  return value.replace(/[\s()-]/g, '');
}


// =====================================================================
// 2. Login page
// =====================================================================

function initLoginPage() {
  const form = document.getElementById('login-form');
  const emailInput = document.getElementById('email');
  const passwordInput = document.getElementById('password');
  const notice = document.getElementById('login-notice');

  // Keep the "come back to" page when switching to registration
  document.getElementById('register-link').href = `register.html${location.search}`;

  function validateLoginForm() {
    clearFieldErrors(form);
    let ok = true;
    if (emailInput.value.trim() === '') {
      setFieldError(emailInput, t('form.errorEmailEmpty'));
      ok = false;
    } else if (!EMAIL_PATTERN.test(emailInput.value.trim())) {
      setFieldError(emailInput, t('form.errorEmail'));
      ok = false;
    }
    if (passwordInput.value === '') {
      setFieldError(passwordInput, t('form.errorPasswordEmpty'));
      ok = false;
    }
    return ok;
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    showNotice(notice, '');
    if (!validateLoginForm()) {
      focusFirstError(form);
      return;
    }

    const button = document.getElementById('login-btn');
    button.disabled = true;
    try {
      const data = await api('/api/auth/login', {
        method: 'POST',
        body: { email: emailInput.value.trim(), password: passwordInput.value },
      });
      saveSession(data.token, data.user);
      const home = data.user.role === 'business' ? 'dashboard.html' : 'marketplace.html';
      location.href = nextPage(home);
    } catch (err) {
      showNotice(notice, err.message, 'error');
      button.disabled = false;
    }
  });
}


// =====================================================================
// 3. Registration page — R4
// =====================================================================

function initRegisterPage() {
  const form = document.getElementById('register-form');
  const notice = document.getElementById('register-notice');
  const inputs = {
    fullName: document.getElementById('full-name'),
    email: document.getElementById('email'),
    phone: document.getElementById('phone'),
    birthDate: document.getElementById('birth-date'),
    password: document.getElementById('password'),
    passwordRepeat: document.getElementById('password-repeat'),
    terms: document.getElementById('terms'),
  };

  const stepRole = document.getElementById('step-role');
  const stepDetails = document.getElementById('step-details');
  document.getElementById('login-link').href = `login.html${location.search}`;

  // Step 1 → step 2. The role must be chosen before the details form appears.
  function showStep(step) {
    stepRole.classList.toggle('hidden', step !== 1);
    stepDetails.classList.toggle('hidden', step !== 2);
  }

  function selectedRole() {
    const checked = form.querySelector('input[name="role"]:checked');
    return checked ? checked.value : '';
  }

  document.getElementById('role-next').addEventListener('click', () => {
    if (selectedRole() === '') {
      document.getElementById('role-error').textContent = t('register.errorRole');
      return;
    }
    document.getElementById('role-error').textContent = '';
    showStep(2);
    inputs.fullName.focus();
  });
  document.getElementById('role-back').addEventListener('click', () => showStep(1));

  // Coming from "Start investing" (register.html?role=investor): skip step 1
  const roleFromLink = getParam('role');
  if (roleFromLink === 'investor' || roleFromLink === 'business') {
    form.querySelector(`input[name="role"][value="${roleFromLink}"]`).checked = true;
    showStep(2);
  }

  // Returns true when every field is correct
  function validateRegisterForm() {
    clearFieldErrors(form);
    let ok = true;
    const fail = (input, key) => { setFieldError(input, t(key)); ok = false; };

    // Required fields: spaces only count as empty, so trim() first
    if (inputs.fullName.value.trim() === '') fail(inputs.fullName, 'form.errorNameEmpty');
    else if (inputs.fullName.value.trim().length < 2) fail(inputs.fullName, 'form.errorNameShort');

    if (inputs.email.value.trim() === '') fail(inputs.email, 'form.errorEmailEmpty');
    else if (!EMAIL_PATTERN.test(inputs.email.value.trim())) fail(inputs.email, 'form.errorEmail');

    if (inputs.phone.value.trim() === '') fail(inputs.phone, 'form.errorPhoneEmpty');
    else if (!PHONE_PATTERN.test(cleanPhone(inputs.phone.value))) fail(inputs.phone, 'form.errorPhone');

    // Topic check: 18+
    if (inputs.birthDate.value === '') fail(inputs.birthDate, 'form.errorBirthEmpty');
    else if (new Date(inputs.birthDate.value) > new Date()) fail(inputs.birthDate, 'form.errorBirthFuture');
    else if (ageFrom(inputs.birthDate.value) < 18) fail(inputs.birthDate, 'form.errorAge');

    if (inputs.password.value.length < 8) fail(inputs.password, 'form.errorPassword');
    if (inputs.passwordRepeat.value !== inputs.password.value || inputs.passwordRepeat.value === '') {
      fail(inputs.passwordRepeat, 'form.errorPasswordMatch');
    }

    if (!inputs.terms.checked) fail(inputs.terms, 'form.errorTerms');
    return ok;
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();   // stop the browser from reloading the page
    showNotice(notice, '');

    if (!validateRegisterForm()) {
      focusFirstError(form);
      return;
    }

    const role = selectedRole();
    const button = document.getElementById('register-btn');
    button.disabled = true;
    try {
      const data = await api('/api/auth/register', {
        method: 'POST',
        body: {
          role,
          full_name: inputs.fullName.value.trim(),
          email: inputs.email.value.trim(),
          phone: cleanPhone(inputs.phone.value),
          birth_date: inputs.birthDate.value,
          password: inputs.password.value,
        },
      });
      saveSession(data.token, data.user);
      form.reset();
      showNotice(notice, t('register.success'), 'success');
      // Give the visitor a moment to read the message, then continue
      const home = role === 'business' ? 'listing-new.html' : 'marketplace.html';
      setTimeout(() => { location.href = nextPage(home); }, 1500);
    } catch (err) {
      showNotice(notice, err.message, 'error');
      showServerFieldErrors(form, err.fields);
      button.disabled = false;
    }
  });
}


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


// =====================================================================
// 5. Dashboard — the business sees its listing, progress and investors
// =====================================================================

function initDashboardPage() {
  let dashboard = null;
  let refreshTimer = null;
  const box = document.getElementById('dashboard');
  const notice = document.getElementById('dash-notice');

  function renderNoListing() {
    document.getElementById('dash-status').textContent = '';
    const empty = el('div', 'empty');
    empty.append(el('p', '', t('dash.noListing')));
    const link = el('a', 'btn btn-primary', t('entry.raiseCta'));
    link.href = 'listing-new.html';
    empty.append(link);
    box.replaceChildren(empty);
  }

  function investorsTable(investments) {
    if (investments.length === 0) return el('p', 'muted', t('dash.noInvestors'));

    const headRow = document.createElement('tr');
    const columns = [['dash.colInvestor', ''], ['dash.colContact', ''], ['portfolio.colAmount', 'num'], ['portfolio.colShare', 'num'], ['portfolio.colDate', '']];
    for (const [key, cls] of columns) {
      const th = el('th', cls, t(key));
      th.scope = 'col';
      headRow.append(th);
    }
    const head = document.createElement('thead');
    head.append(headRow);

    const body = document.createElement('tbody');
    for (const inv of investments) {
      const row = document.createElement('tr');
      row.append(
        el('td', '', inv.full_name),   // the investor's name, typed by them: textContent
        el('td', '', `${inv.phone} · ${inv.email}`),
        el('td', 'num', moneyFull(inv.amount)),
        el('td', 'num', percent(inv.equity_pct, 4)),
        el('td', '', formatDate(inv.paid_at)),
      );
      body.append(row);
    }
    const table = document.createElement('table');
    table.append(head, body);
    const wrap = el('div', 'table-wrap');
    wrap.append(table);
    return wrap;
  }

  function renderDashboard() {
    const { company, investments } = dashboard;
    if (!company) return renderNoListing();

    document.getElementById('dash-title').textContent = company.name;
    document.getElementById('dash-status').replaceChildren(createStatus(company.status));

    const parts = [];
    if (company.status === 'under_review') parts.push(el('div', 'notice', t('dash.underReview')));

    const summary = el('div', 'summary-row');
    summary.append(
      summaryCard(moneyFull(company.raised), t('dash.raised')),
      summaryCard(moneyFull(company.funding_goal), t('dash.goal')),
      summaryCard(String(company.investors), t('dash.investors')),
      summaryCard(percent((company.raised / company.valuation) * 100, 2), t('dash.equitySold')),
    );
    parts.push(summary, createShareBar(company));

    const viewLink = el('p', 'dash-link');
    if (company.status !== 'under_review') {
      const link = el('a', '', t('dash.viewListing'));
      link.href = `company.html?id=${company.id}`;
      viewLink.append(link);
    }
    parts.push(viewLink);

    const investorsSection = el('section');
    investorsSection.append(el('h2', '', t('dash.recentInvestors')), investorsTable(investments));

    // Chart: the biggest investors (one bar per person)
    if (investments.length > 0) {
      const byInvestor = {};
      investments.forEach((inv) => { byInvestor[inv.full_name] = (byInvestor[inv.full_name] || 0) + inv.amount; });
      const chartPanel = el('section', 'panel chart-panel');
      const chart = el('div', 'bar-chart');
      chartPanel.append(el('h2', '', t('dash.chartTitle')), chart);
      renderBarChart(chart, Object.entries(byInvestor)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6)
        .map(([name, amount]) => ({ label: name, value: amount, text: moneyShort(amount) })));
      parts.push(chartPanel);
    }
    parts.push(investorsSection);

    box.replaceChildren(...parts);
  }

  async function loadDashboard() {
    try {
      dashboard = await api('/api/dashboard');
      renderDashboard();
      // While the listing is being reviewed, check again every 20 seconds
      clearTimeout(refreshTimer);
      if (dashboard.company && dashboard.company.status === 'under_review') {
        refreshTimer = setTimeout(loadDashboard, 20000);
      }
    } catch (err) {
      box.replaceChildren();
      showNotice(notice, err.message, 'error');
    }
  }

  document.addEventListener('languagechange', () => {
    if (dashboard) renderDashboard();
  });

  if (requireUser('business')) loadDashboard();
}


// =====================================================================
// 6. Invest page — choose an amount, then go to the payment page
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
        body: { company_id: company.id, amount: Number(amountInput.value) },
      });
      location.href = `payment.html?ref=${encodeURIComponent(data.investment.payment_ref)}`;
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


// =====================================================================
// 7a. Certificate download (payment page and portfolio)
// =====================================================================

// Download a file (the PDF certificate) that needs the login token.
async function downloadFile(path, fileName) {
  const response = await fetch(API_BASE + path, {
    headers: { Authorization: `Bearer ${getToken()}` },
  });
  if (!response.ok) throw new ApiError(t('error.generic'), response.status);

  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}


// =====================================================================
// 7. Payment page — the demo bank. "Pay" confirms the payment on the
//     server, which marks the investment as paid and issues a certificate.
// =====================================================================

function initPaymentPage() {
  let investment = null;
  const ref = getParam('ref');
  const notice = document.getElementById('pay-notice');
  const payBtn = document.getElementById('pay-btn');
  const cancelBtn = document.getElementById('cancel-btn');

  function fillPayment() {
    document.getElementById('pay-company').textContent = investment.company_name;
    document.getElementById('pay-share').textContent = percent(investment.equity_pct, 4);
    document.getElementById('pay-ref').textContent = investment.payment_ref;
    document.getElementById('pay-amount').textContent = moneyFull(investment.amount);
    payBtn.textContent = t('pay.pay').replace('{amount}', moneyFull(investment.amount));
  }

  function showDone(success, certificateNo, investmentId) {
    document.getElementById('pay-card').classList.add('hidden');
    document.getElementById('pay-done').classList.remove('hidden');
    document.getElementById('done-title').textContent = t(success ? 'pay.successTitle' : 'pay.failTitle');
    document.getElementById('done-text').textContent = success
      ? t('pay.successText').replace('{company}', investment.company_name).replace('{cert}', certificateNo)
      : t('pay.failText');

    const actions = document.getElementById('done-actions');
    actions.replaceChildren();
    if (success) {
      const download = el('button', 'btn btn-primary', t('portfolio.download'));
      download.type = 'button';
      download.addEventListener('click', () => {
        downloadFile(`/api/investments/${investmentId}/certificate`, `ORTAQ-certificate-${certificateNo}.pdf`)
          .catch((err) => showNotice(notice, err.message, 'error'));
      });
      const portfolio = el('a', 'btn btn-outline', t('pay.toPortfolio'));
      portfolio.href = 'portfolio.html';
      actions.append(download, portfolio);
    } else {
      const back = el('a', 'btn btn-outline', t('pay.backToCompany'));
      back.href = `company.html?id=${investment.company_id}`;
      actions.append(back);
    }
  }

  async function confirmPayment(success) {
    payBtn.disabled = true;
    cancelBtn.disabled = true;
    try {
      const result = await api('/api/payments/confirm', { method: 'POST', body: { ref, success } });
      showDone(result.status === 'paid', result.certificate_no, result.investment_id);
    } catch (err) {
      showNotice(notice, err.message, 'error');
      payBtn.disabled = false;
      cancelBtn.disabled = false;
    }
  }

  async function load() {
    if (!requireUser('investor')) return;
    try {
      investment = (await api(`/api/investments/ref/${encodeURIComponent(ref)}`)).investment;
    } catch (err) {
      showNotice(notice, err.message, 'error');
      return;
    }
    if (investment.status !== 'pending') {
      showNotice(notice, t('pay.alreadyDone'), '');
      return;
    }
    fillPayment();
    document.getElementById('pay-card').classList.remove('hidden');
    payBtn.addEventListener('click', () => confirmPayment(true));
    cancelBtn.addEventListener('click', () => confirmPayment(false));
  }

  document.addEventListener('languagechange', () => {
    if (investment) fillPayment();
  });

  load();
}


// =====================================================================
// 8. E3 · Equity calculator
// While an amount is typed, shows live (with the "input" event) what
// share of the company that money buys. Used on company.html and invest.html.
//
// Share of the company in percent = amount ÷ valuation × 100
// Example: ₸1,000,000 into a company valued at ₸500,000,000 → 0.2%
// =====================================================================
function equityShare(amount, valuation) {
  return (amount / valuation) * 100;
}

// Checks the amount against the company's rules. Returns an error message or "".
function checkAmount(amount, company) {
  const left = company.funding_goal - company.raised;
  if (!amount) return '';
  if (amount < company.min_investment) return t('calc.tooLow').replace('{min}', moneyFull(company.min_investment));
  if (amount > left) return t('calc.tooHigh').replace('{left}', moneyFull(left));
  return '';
}

// Connects an <input> to the result elements and updates them on every keystroke.
// elements = { input, share, text, error }
function setupCalculator(elements, company) {
  function update() {
    const amount = Number(elements.input.value);
    const share = amount > 0 ? equityShare(amount, company.valuation) : 0;

    elements.share.textContent = percent(share, 4);
    elements.text.textContent = amount > 0
      ? t('calc.result').replace('{amount}', moneyFull(amount)).replace('{company}', company.name)
      : t('calc.prompt');

    const error = checkAmount(amount, company);
    elements.error.textContent = error;
    elements.input.closest('.field').classList.toggle('is-invalid', error !== '');
  }

  elements.input.addEventListener('input', update);   // "input" fires on every change
  document.addEventListener('languagechange', update);
  update();
}


// =====================================================================
// 9. Profile page — opened by clicking your name in the header.
// Everyone edits their personal information and password; a business
// also edits the description of its listing.
// =====================================================================

function initProfilePage() {
  const user = requireUser();
  if (!user) return;
  const byId = (id) => document.getElementById(id);
  const meForm = byId('me-form');
  const companyForm = byId('company-form');
  const passwordForm = byId('password-form');

  // Sends a form to the server and shows field errors or a success message
  async function save(form, noticeBox, path, body, onDone) {
    clearFieldErrors(form);
    showNotice(noticeBox, '');
    try {
      const data = await api(path, { method: 'PUT', body });
      showNotice(noticeBox, t('profile.saved'), 'success');
      if (onDone) onDone(data);
    } catch (err) {
      showNotice(noticeBox, err.message, 'error');
      showServerFieldErrors(form, err.fields);
      focusFirstError(form);
    }
  }

  function fillMe(me) {
    byId('full-name').value = me.full_name;
    byId('email').value = me.email;
    byId('phone').value = me.phone;
    byId('birth-date').value = me.birth_date ? me.birth_date.slice(0, 10) : '';
    byId('profile-role').textContent = t(me.role === 'business' ? 'profile.roleBusiness' : 'profile.roleInvestor');
  }

  function fillCompany(company) {
    for (const key of ['name', 'city', 'employees', 'tagline', 'description']) {
      byId(key).value = company[key] || '';
    }
    byId('use-of-funds').value = company.use_of_funds;
  }

  meForm.addEventListener('submit', (event) => {
    event.preventDefault();
    clearFieldErrors(meForm);
    // The same checks as registration, before asking the server
    let ok = true;
    if (byId('full-name').value.trim().length < 2) { setFieldError(byId('full-name'), t('form.errorNameShort')); ok = false; }
    if (!PHONE_PATTERN.test(cleanPhone(byId('phone').value))) { setFieldError(byId('phone'), t('form.errorPhone')); ok = false; }
    if (byId('birth-date').value === '' || ageFrom(byId('birth-date').value) < 18) { setFieldError(byId('birth-date'), t('form.errorAge')); ok = false; }
    if (!ok) return focusFirstError(meForm);

    save(meForm, byId('me-notice'), '/api/auth/me', {
      full_name: byId('full-name').value.trim(),
      phone: cleanPhone(byId('phone').value),
      birth_date: byId('birth-date').value,
    }, (data) => {
      saveSession(getToken(), data.user);   // the new name appears in the header
      renderAccount();
    });
  });

  companyForm.addEventListener('submit', (event) => {
    event.preventDefault();
    save(companyForm, byId('company-notice'), '/api/companies/mine', {
      name: byId('name').value.trim(),
      city: byId('city').value.trim(),
      employees: byId('employees').value || null,
      tagline: byId('tagline').value.trim(),
      description: byId('description').value.trim(),
      use_of_funds: byId('use-of-funds').value.trim(),
    });
  });

  passwordForm.addEventListener('submit', (event) => {
    event.preventDefault();
    clearFieldErrors(passwordForm);
    if (byId('new-password').value.length < 8) {
      setFieldError(byId('new-password'), t('form.errorPassword'));
      return;
    }
    save(passwordForm, byId('password-notice'), '/api/auth/password', {
      current_password: byId('current-password').value,
      new_password: byId('new-password').value,
    }, () => passwordForm.reset());
  });

  // On phones the header has no room for "Log out", so it is here too
  byId('logout-btn').addEventListener('click', () => {
    clearSession();
    location.href = 'index.html';
  });

  async function load() {
    try {
      fillMe((await api('/api/auth/me')).user);
      if (user.role === 'business') {
        const { company } = await api('/api/dashboard');
        if (company) {
          fillCompany(company);
          companyForm.classList.remove('hidden');
        }
      }
      byId('profile').classList.remove('hidden');
    } catch (err) {
      showNotice(byId('profile-notice'), err.message, 'error');
    }
  }

  load();
}


// =====================================================================
// 10. Start
// =====================================================================

document.addEventListener('DOMContentLoaded', () => {
  const page = currentPage();
  if (page === 'login.html') initLoginPage();
  if (page === 'register.html') initRegisterPage();
  if (page === 'listing-new.html') initListingPage();
  if (page === 'dashboard.html') initDashboardPage();
  if (page === 'invest.html') initInvestPage();
  if (page === 'payment.html') initPaymentPage();
  if (page === 'profile.html') initProfilePage();
});
