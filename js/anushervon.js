// =====================================================================
// anushervon.js — owner: Anushervon
//
// Graded features:
//   R3   · Company cards built from data (fetch + async/await), search,
//          industry filter, "nothing found" message      → marketplace.html
//   Sort · Sort the cards by raised, valuation, name (both ways)
//   Bonus· Data loaded with fetch + "Loading…" + error message
//
// Also the core that every page needs:
//   1. Talking to the server (api) and remembering who is logged in
//   2. Small helpers (money format, el, showNotice, …)
//   3. Header (menu depends on the role), footer, account area
//   4. Company cards
//   5. Pages: marketplace, company, portfolio, raise
//   6. Start: runs when the page has loaded
//
// Script order on every page (all with defer):
//   translations.js → data/companies.js → anushervon.js → darkhan.js →
//   sabina.js → assem.js
// Each file only DEFINES functions at the top level and starts its
// pages inside "DOMContentLoaded", so every function from every file
// already exists when the pages start.
// =====================================================================


// =====================================================================
// 1. Server and login session
// =====================================================================

// Where the server lives:
// - opened from GitHub Pages                         → the Render server
// - opened from a file or VS Code Live Server (5500) → the local server
// - opened from the server itself (localhost:3000)   → same address, so ""
const RENDER_URL = 'https://ortaq-api-e7dy.onrender.com';
const IS_LIVE_SERVER = location.port === '5500' || location.port === '5501';
const API_BASE = location.hostname.endsWith('github.io')
  ? RENDER_URL
  : location.protocol === 'file:' || IS_LIVE_SERVER ? 'http://localhost:3000' : '';

const TOKEN_KEY = 'ortaq-token';
const USER_KEY = 'ortaq-user';

function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

function getUser() {
  const saved = localStorage.getItem(USER_KEY);
  return saved ? JSON.parse(saved) : null;
}

function saveSession(token, user) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

// An error from the server. `fields` holds per-field messages from form checks.
class ApiError extends Error {
  constructor(message, status, fields) {
    super(message);
    this.status = status;
    this.fields = fields || {};
  }
}

// Send a request to the server and return the JSON answer.
// Example: const data = await api('/api/companies');
async function api(path, options = {}) {
  const headers = { 'Content-Type': 'application/json' };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  let response;
  try {
    response = await fetch(API_BASE + path, {
      method: options.method || 'GET',
      headers,
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    // fetch only throws when the server cannot be reached at all
    throw new ApiError(t('error.network'), 0);
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    // Token expired or invalid: forget it so the header shows "Log in" again
    if (response.status === 401) clearSession();
    throw new ApiError(data.error || t('error.generic'), response.status, data.fields);
  }
  return data;
}

// =====================================================================
// 2. Helpers used by everyone's pages
// =====================================================================

// Icons used in the header and on cards. sabina.js adds menu/close,
// assem.js adds sun/moon.
const ICONS = {
  heart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"/></svg>',
};

function locale() {
  return getLanguage() === 'ru' ? 'ru-RU' : 'en-US';
}

// ₸1.5B / ₸1,5 млрд — short form for cards
function moneyShort(amount) {
  const number = new Intl.NumberFormat(locale(), { notation: 'compact', maximumFractionDigits: 1 }).format(amount);
  return `₸${number}`;
}

// ₸250,000 / ₸250 000 — full form for forms and receipts
function moneyFull(amount) {
  return `₸${new Intl.NumberFormat(locale(), { maximumFractionDigits: 0 }).format(amount)}`;
}

function percent(value, digits = 1) {
  return `${new Intl.NumberFormat(locale(), { maximumFractionDigits: digits }).format(value)}%`;
}

function formatDate(value) {
  const dateLocale = getLanguage() === 'ru' ? 'ru-RU' : 'en-GB';
  return new Date(value).toLocaleDateString(dateLocale, { day: 'numeric', month: 'short', year: 'numeric' });
}

// Read a parameter from the address, e.g. company.html?id=3 → getParam('id') = "3"
function getParam(name) {
  return new URLSearchParams(location.search).get(name);
}

// Create an element with a class and text in one line
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// The file name of the current page, e.g. "marketplace.html"
function currentPage() {
  return location.pathname.split('/').pop() || 'index.html';
}

// Show a message above a form or list. type: "error" | "success" | ""
function showNotice(container, message, type) {
  container.replaceChildren();
  if (!message) return;
  const notice = el('div', `notice${type ? ' notice-' + type : ''}`, message);
  notice.setAttribute('role', type === 'error' ? 'alert' : 'status');
  container.append(notice);
}

// A small box with a big number and a label (portfolio and dashboard)
function summaryCard(value, label) {
  const card = el('div', 'panel');
  card.append(el('strong', '', value), el('span', '', label));
  return card;
}

// For pages that need a logged-in user. Sends visitors to the login page,
// or shows a message if the account has the wrong role. Returns the user or null.
function requireUser(role) {
  const user = getUser();
  if (!user) {
    location.href = `login.html?next=${encodeURIComponent(currentPage() + location.search)}`;
    return null;
  }
  if (role && user.role !== role) {
    const main = document.querySelector('main');
    const box = el('div', 'container');
    box.append(el('div', 'notice', t(role === 'investor' ? 'auth.investorOnly' : 'auth.businessOnly')));
    main.replaceChildren(box);
    return null;
  }
  return user;
}


// =====================================================================
// 3. Header, footer, account
// There is one public site. The menu changes after login:
// guests see Invest / Raise, investors see their portfolio,
// businesses see their dashboard.
// =====================================================================

const NAV = {
  guest: [
    { href: 'marketplace.html', key: 'nav.invest' },
    { href: 'raise.html', key: 'nav.raise' },
    { href: 'index.html#how', key: 'nav.how' },
  ],
  investor: [
    { href: 'marketplace.html', key: 'nav.explore' },
    { href: 'watchlist.html', key: 'nav.watchlist' },
    { href: 'portfolio.html', key: 'nav.portfolio' },
  ],
  business: [
    { href: 'dashboard.html', key: 'nav.dashboard' },
    { href: 'listing-new.html', key: 'nav.myListing' },
    { href: 'raise.html', key: 'nav.raise' },
  ],
};

// "guest", "investor" or "business"
function getRole() {
  const user = getUser();
  return user ? user.role : 'guest';
}

// The header is the same on every page, so it is built here instead of
// being copied into 12 HTML files. The template holds only our own text.
function renderHeader() {
  const header = document.createElement('header');
  header.className = 'site-header';
  header.innerHTML = `
    <div class="container header-inner">
      <a class="brand" href="index.html" aria-label="ORTAQ — ${t('nav.home')}"><img src="images/favicon.svg" alt="" width="30" height="30">ORTAQ</a>
      <nav class="main-nav" id="main-nav" aria-label="${t('nav.mainLabel')}"><ul id="nav-links"></ul></nav>
      <div class="header-tools">
        <a class="icon-btn" href="watchlist.html" id="watch-link" aria-label="${t('nav.watchlist')}">
          ${ICONS.heart}<span class="watch-count hidden" id="watch-count">0</span>
        </a>
        <button class="icon-btn" type="button" id="lang-toggle" aria-label="${t('header.language')}">${t('header.langButton')}</button>
        <button class="icon-btn" type="button" id="theme-toggle" aria-label="${t('header.theme')}"></button>
        <div class="account" id="account"></div>
        <button class="icon-btn burger" type="button" id="burger" aria-controls="main-nav" aria-expanded="false" aria-label="${t('header.menu')}">${ICONS.menu}</button>
      </div>
    </div>`;
  document.body.prepend(header);
  renderNav();
}

// Menu links for the current role (drawn again when the language changes)
function renderNav() {
  const list = document.getElementById('nav-links');
  const page = currentPage();
  list.replaceChildren();
  for (const item of NAV[getRole()]) {
    const link = el('a', '', t(item.key));
    link.href = item.href;
    if (item.href === page) link.setAttribute('aria-current', 'page');
    const li = document.createElement('li');
    li.append(link);
    list.append(li);
  }
  // Only investors have a watchlist, so only they see the heart
  document.getElementById('watch-link').classList.toggle('hidden', getRole() !== 'investor');
}

// Elements marked data-for="guest business" are shown only to those roles,
// e.g. "Create a business account" is hidden from someone already logged in.
function applyRoleVisibility() {
  const role = getRole();
  document.querySelectorAll('[data-for]').forEach((element) => {
    element.classList.toggle('hidden', !element.dataset.for.split(' ').includes(role));
  });
}

function renderFooter() {
  const footer = document.createElement('footer');
  footer.className = 'site-footer';
  footer.innerHTML = `
    <div class="container">
      <div class="footer-inner">
        <div class="footer-about">
          <a class="brand" href="index.html"><img src="images/favicon.svg" alt="" width="30" height="30">ORTAQ</a>
          <p data-i18n="footer.about">${t('footer.about')}</p>
        </div>
        <div>
          <h3 data-i18n="nav.investors">${t('nav.investors')}</h3>
          <ul>
            <li><a href="marketplace.html" data-i18n="nav.explore">${t('nav.explore')}</a></li>
            <li><a href="watchlist.html" data-i18n="nav.watchlist">${t('nav.watchlist')}</a></li>
            <li><a href="portfolio.html" data-i18n="nav.portfolio">${t('nav.portfolio')}</a></li>
          </ul>
        </div>
        <div>
          <h3 data-i18n="nav.businesses">${t('nav.businesses')}</h3>
          <ul>
            <li><a href="raise.html" data-i18n="nav.raise">${t('nav.raise')}</a></li>
            <li><a href="listing-new.html" data-i18n="nav.myListing">${t('nav.myListing')}</a></li>
            <li><a href="index.html#how" data-i18n="nav.how">${t('nav.how')}</a></li>
          </ul>
        </div>
      </div>
      <p class="footer-note" data-i18n="footer.note">${t('footer.note')}</p>
    </div>`;
  document.body.append(footer);
}

// Account area: "Log in" + "Get started", or the user's name + "Log out"
function renderAccount() {
  const box = document.getElementById('account');
  box.replaceChildren();
  const user = getUser();

  if (user) {
    // The name opens the profile page. textContent, never innerHTML for user text.
    const name = el('a', 'account-name', user.full_name.split(' ')[0]);
    name.href = 'profile.html';
    name.title = t('profile.title');
    const logout = el('button', 'btn btn-outline', t('header.logout'));
    logout.type = 'button';
    logout.addEventListener('click', () => {
      clearSession();
      location.href = 'index.html';
    });
    box.append(name, logout);
  } else {
    const login = el('a', 'btn btn-outline', t('header.login'));
    login.href = `login.html?next=${encodeURIComponent(currentPage() + location.search)}`;
    const start = el('a', 'btn btn-primary', t('header.getStarted'));
    start.href = 'register.html';
    box.append(login, start);
  }
}


// =====================================================================
// 4. Company cards (used by the marketplace, watchlist and dashboard)
// =====================================================================

const INDUSTRIES = ['food', 'tech', 'health', 'education', 'energy', 'agriculture',
  'retail', 'tourism', 'logistics', 'construction'];

// Percentage of the funding goal that has been raised (0–100)
function progressOf(company) {
  return Math.min(100, Math.round((company.raised / company.funding_goal) * 100));
}

// Equity the company offers in this round, in percent
function equityOffered(company) {
  return (company.funding_goal / company.valuation) * 100;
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
  const mono = el('span', `monogram cover-${company.cover}`, company.name.charAt(0));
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

// One card. The heart button comes from sabina.js (createSaveButton).
function renderCompanyCard(company, onWatchChange) {
  const card = el('article', 'company-card');

  // Top: monogram, name with link, industry and city
  const top = el('div', 'card-top');
  const titleBox = document.createElement('div');
  const title = el('h2', 'card-title');
  const link = el('a', '', company.name);
  link.href = `company.html?id=${company.id}`;
  title.append(link);
  titleBox.append(title, el('p', 'card-meta', `${t(`industry.${company.industry}`)} · ${company.city}`));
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
  foot.append(createDeadline(company), el('span', '', t('card.investors').replace('{n}', company.investors)));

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

// Bonus · Loads every listed company from the server with fetch.
// If the server cannot be reached, uses the demo list from
// data/companies.js instead. Returns { companies, offline }.
async function loadCompanies() {
  try {
    const data = await api('/api/companies');
    return { companies: data.companies, offline: false };
  } catch {
    return { companies: SAMPLE_COMPANIES, offline: true };
  }
}


// =====================================================================
// 5a. Marketplace — R3 (cards, search, filter, empty message) + Sort
// =====================================================================

function initMarketplace() {
  let allCompanies = [];          // everything loaded from the server
  let activeIndustry = 'all';     // the industry chip that is pressed

  const cardsBox = document.getElementById('cards');
  const searchInput = document.getElementById('search');
  const statusSelect = document.getElementById('status-filter');
  const sortSelect = document.getElementById('sort');
  const countText = document.getElementById('result-count');
  const noticeBox = document.getElementById('market-notice');
  const chipsBox = document.getElementById('industry-chips');

  // Industry filter buttons
  function renderChips() {
    chipsBox.replaceChildren();
    for (const industry of ['all', ...INDUSTRIES]) {
      const chip = el('button', 'chip', t(industry === 'all' ? 'market.allIndustries' : `industry.${industry}`));
      chip.type = 'button';
      chip.dataset.industry = industry;
      chip.setAttribute('aria-pressed', String(industry === activeIndustry));
      chipsBox.append(chip);
    }
  }

  // R3: which companies match the search and filters
  function getVisibleCompanies() {
    const query = searchInput.value.trim().toLowerCase();

    const matching = allCompanies.filter((company) => {
      const text = `${company.name} ${company.tagline} ${company.city} ${t(`industry.${company.industry}`)}`.toLowerCase();
      const matchesSearch = query === '' || text.includes(query);
      const matchesIndustry = activeIndustry === 'all' || company.industry === activeIndustry;
      const matchesStatus = statusSelect.value === 'all' || company.status === statusSelect.value;
      return matchesSearch && matchesIndustry && matchesStatus;
    });

    return sortCompanies(matching, sortSelect.value);
  }

  // Sort: returns a sorted copy of the list
  function sortCompanies(list, sortBy) {
    const sorted = [...list];   // copy, so the original order is kept
    const byNumber = (getValue, direction) => (a, b) => (getValue(a) - getValue(b)) * direction;

    if (sortBy === 'raised_desc') sorted.sort(byNumber((c) => c.raised, -1));
    if (sortBy === 'raised_asc') sorted.sort(byNumber((c) => c.raised, 1));
    if (sortBy === 'valuation_asc') sorted.sort(byNumber((c) => c.valuation, 1));
    if (sortBy === 'valuation_desc') sorted.sort(byNumber((c) => c.valuation, -1));
    if (sortBy === 'progress_desc') sorted.sort(byNumber((c) => c.raised / c.funding_goal, -1));
    if (sortBy === 'name_asc') sorted.sort((a, b) => a.name.localeCompare(b.name));
    if (sortBy === 'name_desc') sorted.sort((a, b) => b.name.localeCompare(a.name));
    if (sortBy === 'recommended') sorted.sort((a, b) => Number(b.featured) - Number(a.featured));
    return sorted;
  }

  function renderCards() {
    const companies = getVisibleCompanies();
    cardsBox.replaceChildren();
    countText.textContent = t('market.count').replace('{n}', companies.length);

    if (companies.length === 0) {
      const empty = el('div', 'empty');
      empty.append(el('p', '', t('market.empty')));
      const reset = el('button', 'btn btn-outline', t('market.reset'));
      reset.type = 'button';
      reset.addEventListener('click', resetFilters);
      empty.append(reset);
      cardsBox.append(empty);
      return;
    }

    for (const company of companies) {
      cardsBox.append(renderCompanyCard(company));
    }
  }

  function resetFilters() {
    searchInput.value = '';
    statusSelect.value = 'all';
    sortSelect.value = 'recommended';
    activeIndustry = 'all';
    renderChips();
    renderCards();
  }

  async function load() {
    renderChips();
    try {
      const result = await loadCompanies();
      allCompanies = result.companies;
      if (result.offline) showNotice(noticeBox, t('market.offline'), '');
      renderCards();
    } catch {
      cardsBox.replaceChildren();
      showNotice(noticeBox, t('market.loadError'), 'error');
    }
  }

  chipsBox.addEventListener('click', (event) => {
    const chip = event.target.closest('.chip');
    if (!chip) return;
    activeIndustry = chip.dataset.industry;
    chipsBox.querySelectorAll('.chip').forEach((c) => {
      c.setAttribute('aria-pressed', String(c === chip));
    });
    renderCards();
  });
  searchInput.addEventListener('input', renderCards);
  statusSelect.addEventListener('change', renderCards);
  sortSelect.addEventListener('change', renderCards);
  document.addEventListener('languagechange', () => {
    renderChips();
    if (allCompanies.length > 0) renderCards();
  });

  load();
}


// =====================================================================
// 5b. Company page — details, funding, watchlist button, calculator
// =====================================================================

function initCompanyPage() {
  let company = null;
  const byId = (id) => document.getElementById(id);

  // From the server, or from the demo list if the server is off
  async function loadCompany(id) {
    try {
      return (await api(`/api/companies/${id}`)).company;
    } catch (err) {
      if (err.status === 404) return null;
      return SAMPLE_COMPANIES.find((c) => c.id === Number(id)) || null;
    }
  }

  function refreshWatchButton() {
    byId('watch-btn').textContent = t(isWatched(company.id) ? 'company.unsave' : 'company.save');
  }

  function fillPage() {
    document.title = `${company.name} — ORTAQ`;

    const mono = byId('c-monogram');
    mono.className = `monogram cover-${company.cover}`;
    mono.textContent = company.name.charAt(0);

    byId('c-name').textContent = company.name;
    byId('c-meta').textContent = `${t(`industry.${company.industry}`)} · ${company.city}`;
    byId('c-tagline').textContent = company.tagline;
    byId('c-description').textContent = company.description;
    byId('c-funds').textContent = company.use_of_funds;

    byId('c-goal-full').textContent = moneyFull(company.funding_goal);
    byId('c-closes').textContent = formatDate(company.closes_at);
    byId('c-valuation').textContent = moneyFull(company.valuation);
    byId('c-equity').textContent = percent(equityOffered(company));
    byId('c-min').textContent = moneyFull(company.min_investment);
    byId('c-stage').textContent = t(`stage.${company.stage}`);
    byId('c-founded').textContent = company.founded || '—';
    byId('c-employees').textContent = company.employees || '—';

    byId('c-status').replaceChildren(createStatus(company.status));
    byId('c-days').replaceChildren(company.status === 'raising' ? createDeadline(company) : '');
    byId('c-raised').textContent = moneyFull(company.raised);
    byId('c-goal').textContent = t('company.goal').replace('{goal}', moneyFull(company.funding_goal));
    byId('c-bar').replaceChildren(createShareBar(company));
    byId('c-progress').textContent = t('company.progress')
      .replace('{pct}', progressOf(company))
      .replace('{n}', company.investors);

    const investBtn = byId('invest-btn');
    // Businesses cannot invest or save companies
    byId('watch-btn').classList.toggle('hidden', getRole() === 'business');
    if (company.status === 'raising' && daysLeft(company) >= 0 && getRole() !== 'business') {
      investBtn.href = `invest.html?id=${company.id}`;
      investBtn.classList.remove('hidden');
    } else {
      investBtn.classList.add('hidden');
    }
    refreshWatchButton();
  }

  async function load() {
    const id = getParam('id');
    company = id ? await loadCompany(id) : null;
    byId('loading').classList.add('hidden');

    if (!company) {
      showNotice(byId('page-notice'), t('company.notFound'), 'error');
      return;
    }

    fillPage();
    byId('company').classList.remove('hidden');

    byId('watch-btn').addEventListener('click', () => {
      if (!canWatch()) return;   // guests are sent to log in (sabina.js)
      toggleWatch(company.id);
      refreshWatchButton();
    });
    showSimilar();

    const amountInput = byId('calc-amount');
    amountInput.value = company.min_investment;
    amountInput.min = company.min_investment;
    setupCalculator({
      input: amountInput,
      share: byId('calc-share'),
      text: byId('calc-text'),
      error: byId('calc-error'),
    }, company);
  }

  // Three other companies: same industry first, then the closest to their goal
  async function showSimilar() {
    const { companies } = await loadCompanies();
    const others = companies
      .filter((c) => c.id !== company.id && c.status === 'raising')
      .sort((a, b) => Number(b.industry === company.industry) - Number(a.industry === company.industry) ||
        progressOf(b) - progressOf(a))
      .slice(0, 3);
    byId('similar').replaceChildren(...others.map((c) => renderCompanyCard(c)));
  }

  document.addEventListener('languagechange', () => {
    if (company) {
      fillPage();
      showSimilar();
    }
  });

  load();
}


// =====================================================================
// 5c. Portfolio page — the investor's investments and certificates
// =====================================================================

function initPortfolioPage() {
  let investments = null;
  const box = document.getElementById('portfolio');
  const notice = document.getElementById('portfolio-notice');

  // One row of the table
  function investmentRow(inv) {
    const row = document.createElement('tr');

    const companyCell = document.createElement('td');
    const link = el('a', '', inv.company_name);
    link.href = `company.html?id=${inv.company_id}`;
    companyCell.append(link);

    const statusCell = document.createElement('td');
    statusCell.append(el('span', `status status-${inv.status === 'paid' ? 'raising' : 'under_review'}`, t(`investment.${inv.status}`)));

    const actionCell = document.createElement('td');
    if (inv.status === 'paid') {
      const download = el('button', 'link-btn', t('portfolio.download'));
      download.type = 'button';
      download.addEventListener('click', () => {
        downloadFile(`/api/investments/${inv.id}/certificate`, `ORTAQ-certificate-${inv.certificate_no}.pdf`)
          .catch((err) => showNotice(notice, err.message, 'error'));
      });
      actionCell.append(download);
    } else {
      const pay = el('a', '', t('portfolio.completePayment'));
      pay.href = `payment.html?ref=${encodeURIComponent(inv.payment_ref)}`;
      actionCell.append(pay);
    }

    // How to reach the company (its owner's phone and email)
    const contactCell = document.createElement('td');
    contactCell.append(el('div', '', inv.company_phone || '—'), el('div', 'muted small', inv.company_email || ''));

    row.append(
      companyCell,
      contactCell,
      el('td', 'num', moneyFull(inv.amount)),
      el('td', 'num', percent(inv.equity_pct, 4)),
      statusCell,
      el('td', '', formatDate(inv.paid_at || inv.created_at)),
      actionCell,
    );
    return row;
  }

  function renderPortfolio() {
    box.replaceChildren();

    if (investments.length === 0) {
      const empty = el('div', 'empty');
      empty.append(el('p', '', t('portfolio.empty')));
      const link = el('a', 'btn btn-primary', t('entry.investCta'));
      link.href = 'marketplace.html';
      empty.append(link);
      box.append(empty);
      return;
    }

    const paid = investments.filter((inv) => inv.status === 'paid');
    const total = paid.reduce((sum, inv) => sum + inv.amount, 0);
    const companies = new Set(paid.map((inv) => inv.company_id)).size;

    const summary = el('div', 'summary-row');
    summary.append(
      summaryCard(moneyFull(total), t('portfolio.total')),
      summaryCard(String(companies), t('portfolio.companies')),
      summaryCard(String(paid.length), t('portfolio.certificates')),
    );

    const headRow = document.createElement('tr');
    const columns = [
      ['portfolio.colCompany', ''], ['portfolio.colContact', ''], ['portfolio.colAmount', 'num'], ['portfolio.colShare', 'num'],
      ['portfolio.colStatus', ''], ['portfolio.colDate', ''], ['portfolio.colCertificate', ''],
    ];
    for (const [key, cls] of columns) {
      const th = el('th', cls, t(key));
      th.scope = 'col';
      headRow.append(th);
    }
    const head = document.createElement('thead');
    head.append(headRow);

    const body = document.createElement('tbody');
    investments.forEach((inv) => body.append(investmentRow(inv)));
    const table = document.createElement('table');
    table.append(head, body);

    const wrap = el('div', 'table-wrap');
    wrap.append(table);

    // Chart: how the money is spread across industries
    const totals = {};
    paid.forEach((inv) => { totals[inv.industry] = (totals[inv.industry] || 0) + inv.amount; });
    const chartPanel = el('section', 'panel chart-panel');
    const chart = el('div', 'bar-chart');
    chartPanel.append(el('h2', '', t('portfolio.chartTitle')), chart);
    renderBarChart(chart, Object.entries(totals)
      .sort((a, b) => b[1] - a[1])
      .map(([industry, amount]) => ({ label: t(`industry.${industry}`), value: amount, text: moneyShort(amount) })));

    box.append(summary, chartPanel, wrap);
  }

  async function load() {
    if (!requireUser('investor')) return;
    try {
      investments = (await api('/api/investments')).investments;
      renderPortfolio();
    } catch (err) {
      box.replaceChildren();
      showNotice(notice, err.message, 'error');
    }
  }

  document.addEventListener('languagechange', () => {
    if (investments) renderPortfolio();
  });

  load();
}


// =====================================================================
// 5d. Raise page — "Plan your round" calculator and funded companies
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
    const { companies } = await loadCompanies();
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


// =====================================================================
// 6. Start — runs once the HTML and all scripts are loaded.
// This listener is added first, so the header exists before the other
// files' listeners (theme, burger, watchlist counter) run.
// =====================================================================

document.addEventListener('DOMContentLoaded', () => {
  renderHeader();
  renderFooter();
  renderAccount();
  applyRoleVisibility();
  translatePage();

  const page = currentPage();
  if (page === 'marketplace.html') initMarketplace();
  if (page === 'company.html') initCompanyPage();
  if (page === 'portfolio.html') initPortfolioPage();
  if (page === 'raise.html') initRaisePage();
});

// Menu and account buttons are drawn by JavaScript, so redraw them
// when the language changes (the switch itself is in assem.js)
document.addEventListener('languagechange', () => {
  renderNav();
  renderAccount();
});
