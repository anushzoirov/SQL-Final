// =====================================================================
// sabina.js — owner: Sabina
//
// Graded features:
//   R1         · Burger menu: on phones the ☰ button opens and closes
//                the menu
//   Favourites · Watchlist for logged-in investors: the ♡ button on each
//                card saves the company in localStorage (one list per
//                account); the header shows how many are saved;
//                watchlist.html lists them. Guests are sent to log in.
//
// Also: the "Where the money goes" chart on the home page.
// The header itself (with the buttons) is built in anushervon.js.
// =====================================================================

const WATCH_KEY = 'ortaq-watchlist';   // + the user's id, e.g. "ortaq-watchlist-7"

// Icons for the burger button (the ICONS object is created in anushervon.js)
ICONS.menu = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>';
ICONS.close = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';


// ---------------------------------------------------------------------
// R1 · Burger menu
// Clicking the button toggles the class "open" on the menu.
// Clicking a link inside the open menu, or pressing Escape, closes it.
// ---------------------------------------------------------------------
function setupBurger() {
  const burger = document.getElementById('burger');
  const menu = document.getElementById('main-nav');

  function setMenu(open) {
    menu.classList.toggle('open', open);
    burger.setAttribute('aria-expanded', String(open));
    burger.innerHTML = open ? ICONS.close : ICONS.menu;   // our own icons, not user text
  }

  burger.addEventListener('click', () => {
    setMenu(!menu.classList.contains('open'));
  });

  menu.addEventListener('click', (event) => {
    if (event.target.closest('a')) setMenu(false);
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') setMenu(false);
  });
}


// ---------------------------------------------------------------------
// Favourites · who may save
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
// Favourites · storage
// Each investor has their own list: an array of company ids, saved as
// text in localStorage under "ortaq-watchlist-<user id>", e.g. "[3,8]".
// ---------------------------------------------------------------------
function watchKey() {
  const user = getUser();
  return user ? `${WATCH_KEY}-${user.id}` : null;
}

function getWatchlist() {
  const key = watchKey();
  const saved = key ? localStorage.getItem(key) : null;
  return saved ? JSON.parse(saved) : [];
}

function isWatched(id) {
  return getWatchlist().includes(id);
}

// Adds the company if it is not saved yet, removes it if it is. Returns the new state.
function toggleWatch(id) {
  let list = getWatchlist();
  const watched = list.includes(id);
  list = watched ? list.filter((savedId) => savedId !== id) : [...list, id];
  localStorage.setItem(watchKey(), JSON.stringify(list));
  updateWatchCount();
  return !watched;
}

// The small number on the ♡ icon in the header
function updateWatchCount() {
  const badge = document.getElementById('watch-count');
  const count = getWatchlist().length;
  badge.textContent = count;
  badge.classList.toggle('hidden', count === 0);
}


// ---------------------------------------------------------------------
// Favourites · the ♡ button on every company card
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

  button.addEventListener('click', () => {
    if (!canWatch()) return;
    toggleWatch(company.id);
    refresh();
    if (onChange) onChange();
  });
  refresh();
  return button;
}


// ---------------------------------------------------------------------
// Favourites · watchlist.html shows the saved companies
// ---------------------------------------------------------------------
function initWatchlistPage() {
  let allCompanies = [];
  const cardsBox = document.getElementById('cards');

  function renderWatchlist() {
    const saved = getWatchlist();
    const companies = allCompanies.filter((company) => saved.includes(company.id));
    cardsBox.replaceChildren();

    if (companies.length === 0) {
      const empty = el('div', 'empty');
      empty.append(el('p', '', t('watch.empty')));
      const link = el('a', 'btn btn-primary', t('home.ctaInvest'));
      link.href = 'marketplace.html';
      empty.append(link);
      cardsBox.append(empty);
      return;
    }

    // When a heart is clicked here, the list is drawn again without that card
    companies.forEach((company) => cardsBox.append(renderCompanyCard(company, renderWatchlist)));
  }

  async function load() {
    if (!requireUser('investor')) return;   // the watchlist needs an investor account
    allCompanies = (await loadCompanies()).companies;
    renderWatchlist();
  }

  document.addEventListener('languagechange', () => {
    if (allCompanies.length > 0) renderWatchlist();
  });

  load();
}


// ---------------------------------------------------------------------
// Home page chart: money raised in each industry, biggest first.
// renderBarChart (anushervon.js) draws the bars.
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
    companies = (await loadCompanies()).companies;
    drawChart();
  }

  document.addEventListener('languagechange', () => {
    if (companies.length > 0) drawChart();
  });

  load();
}


// ---------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------
document.addEventListener('DOMContentLoaded', () => {
  setupBurger();
  updateWatchCount();
  if (currentPage() === 'watchlist.html') initWatchlistPage();
  if (currentPage() === 'index.html') initIndustryChart();
});
