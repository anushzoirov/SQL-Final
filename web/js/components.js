// =====================================================================
// components.js — pieces used on several pages
// Company cards, funding bar, bar chart, the watchlist (♡) button and
// the live equity calculator.
// =====================================================================

// =====================================================================
// Company cards (marketplace, watchlist, home page, company page)
// A "company" here is a row of the company_cards view: the company plus
// its latest public round (goal, raised, investor_count, progress_pct, …).
// =====================================================================

const INDUSTRIES = ['food', 'tech', 'health', 'education', 'energy', 'agriculture',
  'retail', 'tourism', 'logistics', 'construction'];

// Each industry has its own monogram colour (classes in styles.css)
const INDUSTRY_COVERS = {
  food: 'wheat', agriculture: 'moss', tech: 'slate', energy: 'sage', health: 'plum',
  education: 'slate', retail: 'clay', tourism: 'sage', logistics: 'clay', construction: 'wheat',
};

// Percentage of the funding goal that has been raised (0–100), calculated by the database
function progressOf(company) {
  return Math.min(100, Math.round(company.progress_pct));
}

// Equity the company offers in this round, in percent
function equityOffered(company) {
  return (company.funding_goal / company.valuation) * 100;
}

// The city name in the chosen language
function cityName(company) {
  return getLanguage() === 'ru' && company.city_ru ? company.city_ru : company.city;
}

// Whole days until the round closes (0 on the last day, negative after it)
function daysLeft(company) {
  const msPerDay = 24 * 60 * 60 * 1000;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((new Date(`${company.closes_at}T00:00:00`) - today) / msPerDay);
}

// "18 days left" for open rounds, otherwise the status ("Funded")
function createDeadline(company) {
  if (!company.closes_at) return createStatus(company.status);
  const days = daysLeft(company);
  if (company.status !== 'raising' || days < 0) return createStatus(company.status === 'raising' ? 'closed' : company.status);
  const text = days === 0 ? t('card.lastDay') : t('card.daysLeft').replace('{n}', days);
  return el('span', 'days', text);
}

// The green funding bar: its width (--pct) is the % raised, set in CSS
function createShareBar(company) {
  const bar = el('div', 'share-bar');
  bar.style.setProperty('--pct', `${progressOf(company)}%`);
  if (company.status === 'funded') bar.classList.add('is-funded');
  bar.setAttribute('role', 'img');
  bar.setAttribute('aria-label', `${progressOf(company)}% ${t('card.funded')}`);
  return bar;
}

function createStatus(status) {
  return el('span', `status status-${status}`, t(`status.${status}`));
}

function createMonogram(company) {
  const mono = el('span', `monogram cover-${INDUSTRY_COVERS[company.industry] || 'wheat'}`, company.name.charAt(0));
  mono.setAttribute('aria-hidden', 'true');
  return mono;
}

// One fact in the small table at the bottom of the card
function createFact(label, value) {
  const wrap = document.createElement('div');
  wrap.append(el('dt', '', label), el('dd', '', value));
  return wrap;
}

// A horizontal bar chart made of HTML rows.
// rows = [{ label, value, text }]; the longest bar fills the track.
function renderBarChart(box, rows) {
  const max = Math.max(...rows.map((row) => row.value), 1);
  box.replaceChildren(...rows.map((row) => {
    const line = el('div', 'bar-row');
    const track = el('span', 'bar-track');
    const fill = el('span', 'bar-fill');
    track.append(fill);
    line.append(el('span', '', row.label), track, el('strong', '', row.text));
    // set the width a moment later so the bar grows (CSS transition)
    requestAnimationFrame(() => { fill.style.width = `${(row.value / max) * 100}%`; });
    return line;
  }));
}

// One card, with the ♡ button (createSaveButton, below).
function renderCompanyCard(company, onWatchChange) {
  const card = el('article', 'company-card');

  // Top: monogram, name with link, industry and city
  const top = el('div', 'card-top');
  const titleBox = document.createElement('div');
  const title = el('h2', 'card-title');
  const link = el('a', '', company.name);
  link.href = `company.html?id=${company.id}`;
  title.append(link);
  titleBox.append(title, el('p', 'card-meta', `${t(`industry.${company.industry}`)} · ${cityName(company)}`));
  top.append(createMonogram(company), titleBox);

  // Money raised and progress
  const money = el('div', 'card-money');
  const raised = el('span');
  raised.append(el('strong', '', moneyShort(company.raised)), ` ${t('card.of')} ${moneyShort(company.funding_goal)}`);
  money.append(raised, el('span', '', `${progressOf(company)}%`));

  const facts = el('dl', 'card-facts');
  facts.append(
    createFact(t('card.valuation'), moneyShort(company.valuation)),
    createFact(t('card.equity'), percent(equityOffered(company))),
    createFact(t('card.min'), moneyShort(company.min_investment)),
  );

  // Bottom line: days left (or status) and number of investors
  const foot = el('div', 'card-foot');
  foot.append(createDeadline(company), el('span', '', t('card.investors').replace('{n}', company.investor_count)));

  card.append(
    top,
    createSaveButton(company, onWatchChange),
    el('p', 'card-tagline', company.tagline),
    createShareBar(company),
    money,
    facts,
    foot,
  );
  return card;
}

// Loads companies from the server. The database does the filtering,
// sorting and paging; params e.g. { status: 'raising', sort: 'progress_desc', limit: 3 }.
// Returns { companies, total }.
async function loadCompanies(params = {}) {
  const query = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== '' && v !== undefined && v !== null));
  return api(`/api/companies?${query}`);
}

// Lookup lists (industries, cities, …) from the database, loaded once per page
let lookupsPromise = null;
function loadLookups() {
  if (!lookupsPromise) lookupsPromise = api('/api/lookups');
  return lookupsPromise;
}

// Fills a <select> with the cities (keeps the current choice)
async function fillCitySelect(select, placeholderKey = 'listing.choose') {
  const { cities } = await loadLookups();
  const current = select.value;
  const placeholder = el('option', '', t(placeholderKey));
  placeholder.value = '';
  select.replaceChildren(placeholder, ...cities.map((city) => {
    const option = el('option', '', getLanguage() === 'ru' ? city.name_ru : city.name_en);
    option.value = city.id;
    return option;
  }));
  select.value = current;
}

// ---------------------------------------------------------------------
// Watchlist · who may save
// Only investors have a watchlist. A guest who clicks ♡ goes to the
// login page and comes back here afterwards. Returns true if allowed.
// ---------------------------------------------------------------------
function canWatch() {
  const role = getRole();
  if (role === 'guest') {
    location.href = `login.html?next=${encodeURIComponent(currentPage() + location.search)}`;
  }
  return role === 'investor';
}

// ---------------------------------------------------------------------
// Watchlist · storage
// Saved companies live in the database (watchlist table). The ids are
// loaded once when the page opens and kept in a Set for quick checks.
// ---------------------------------------------------------------------
let watchedIds = new Set();

async function loadWatchlist() {
  if (getRole() !== 'investor') return;
  try {
    watchedIds = new Set((await api('/api/watchlist')).ids);
  } catch {
    watchedIds = new Set();
  }
  updateWatchCount();
  document.dispatchEvent(new Event('watchlistchange'));
}

function isWatched(id) {
  return watchedIds.has(id);
}

// Adds the company if it is not saved yet, removes it if it is. Returns the new state.
async function toggleWatch(id) {
  const watched = isWatched(id);
  await api(`/api/watchlist/${id}`, { method: watched ? 'DELETE' : 'PUT' });
  if (watched) watchedIds.delete(id); else watchedIds.add(id);
  updateWatchCount();
  return !watched;
}

// The small number on the ♡ icon in the header
function updateWatchCount() {
  const badge = document.getElementById('watch-count');
  badge.textContent = watchedIds.size;
  badge.classList.toggle('hidden', watchedIds.size === 0);
}


// ---------------------------------------------------------------------
// Watchlist · the ♡ button on every company card
// onChange is called after a click (the watchlist page uses it to
// remove the card from the list).
// ---------------------------------------------------------------------
function createSaveButton(company, onChange) {
  const button = el('button', 'save-btn');
  button.type = 'button';
  if (getRole() === 'business') button.classList.add('hidden');   // businesses do not save companies
  button.innerHTML = ICONS.heart;   // our own icon, not user text

  function refresh() {
    const saved = isWatched(company.id);
    button.setAttribute('aria-pressed', String(saved));
    button.setAttribute('aria-label', `${t(saved ? 'card.unsave' : 'card.save')}: ${company.name}`);
  }

  button.addEventListener('click', async () => {
    if (!canWatch()) return;
    button.disabled = true;
    try {
      await toggleWatch(company.id);
    } finally {
      button.disabled = false;
    }
    refresh();
    if (onChange) onChange();
  });
  document.addEventListener('watchlistchange', refresh);
  refresh();
  return button;
}

// =====================================================================
// Equity calculator
// While an amount is typed, shows live (with the "input" event) what
// share of the company that money buys. Used on company.html and invest.html.
//
// Share of the company in percent = amount ÷ valuation × 100
// Example: ₸1,000,000 into a company valued at ₸500,000,000 → 0.2%
// =====================================================================
function equityShare(amount, valuation) {
  return (amount / valuation) * 100;
}

// Checks the amount against the round's rules (the database checks them
// again in trigger T1). The last investor may take exactly what is left,
// even if it is below the minimum. Returns an error message or "".
function checkAmount(amount, company) {
  const left = company.funding_goal - company.raised;
  if (!amount) return '';
  if (amount < company.min_investment && amount !== left) return t('calc.tooLow').replace('{min}', moneyFull(company.min_investment));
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
