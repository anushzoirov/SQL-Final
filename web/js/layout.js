// =====================================================================
// layout.js — what every page shares
// Header (menu depends on the role), footer, account area, burger menu,
// dark/light theme, EN/RU switch, tabs, FAQ accordion, scroll animations.
//
// Script order on every page (all with defer):
//   i18n.js → api.js → helpers.js → components.js → layout.js → pages/<page>.js
// layout.js registers its DOMContentLoaded listener before the page script,
// so the header already exists when a page starts.
// =====================================================================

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
  admin: [
    { href: 'admin/index.html', key: 'nav.admin' },
    { href: 'marketplace.html', key: 'nav.explore' },
  ],
};

// "guest", "investor", "business" or "admin"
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
    const name = el('a', 'account-name', user.first_name);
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

// Icons for the burger button (the ICONS object is created in helpers.js)
ICONS.menu = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>';
ICONS.close = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';


// ---------------------------------------------------------------------
// Burger menu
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

const THEME_KEY = 'ortaq-theme';

// Icons for the theme button
ICONS.moon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z"/></svg>';
ICONS.sun = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';


// ---------------------------------------------------------------------
// Dark / light theme
// Toggles the class "dark" on <body> and saves the choice in
// localStorage, so every page and every reload uses it.
// The colours for both themes are in css/styles.css.
// ---------------------------------------------------------------------
function applyTheme(theme) {
  document.body.classList.toggle('dark', theme === 'dark');
  const button = document.getElementById('theme-toggle');
  button.innerHTML = theme === 'dark' ? ICONS.sun : ICONS.moon;   // our own icons
}

function setupTheme() {
  applyTheme(localStorage.getItem(THEME_KEY) || 'light');

  document.getElementById('theme-toggle').addEventListener('click', () => {
    const next = document.body.classList.contains('dark') ? 'light' : 'dark';
    localStorage.setItem(THEME_KEY, next);   // saved as the string "dark" or "light"
    applyTheme(next);
  });
}


// ---------------------------------------------------------------------
// Tabs · company page
// Each tab button has aria-controls="panel-…". Clicking a tab shows its
// panel and hides the others.
// ---------------------------------------------------------------------
function setupTabs() {
  const tabs = document.querySelectorAll('.tab');

  tabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      tabs.forEach((other) => {
        const selected = other === tab;
        other.setAttribute('aria-selected', String(selected));
        document.getElementById(other.getAttribute('aria-controls')).classList.toggle('hidden', !selected);
      });
    });
  });
}


// ---------------------------------------------------------------------
// Accordion · FAQ
// Clicking a question shows its answer and hides the others.
// ---------------------------------------------------------------------
function setupFaq() {
  const faqItems = document.querySelectorAll('.faq-item');

  function openFaqItem(itemToOpen) {
    faqItems.forEach((item) => {
      // Open the clicked one (or close it if it was already open); close all others
      const open = item === itemToOpen && !item.classList.contains('open');
      item.classList.toggle('open', open);
      item.querySelector('.faq-question').setAttribute('aria-expanded', String(open));
    });
  }

  faqItems.forEach((item) => {
    item.querySelector('.faq-question').addEventListener('click', () => openFaqItem(item));
  });
}


// ---------------------------------------------------------------------
// Scroll animations
// Every section of the page starts slightly lower and transparent
// (class "reveal"). IntersectionObserver tells us when a section comes
// into view; then the class "visible" lets CSS slide it into place.
// ---------------------------------------------------------------------
function setupReveal() {
  const sections = document.querySelectorAll('main .band, main .page-head, main .panel, .company-layout');

  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('visible');
        observer.unobserve(entry.target);   // animate only once
      }
    });
  }, { threshold: 0.12 });

  sections.forEach((section) => {
    section.classList.add('reveal');
    observer.observe(section);
  });
}


// ---------------------------------------------------------------------
// Language switch (EN / RU)
// Saves the language, translates the page (translations.js) and sends
// a "languagechange" event so pages built by JavaScript draw themselves
// again in the new language.
// ---------------------------------------------------------------------
function setupLanguage() {
  const button = document.getElementById('lang-toggle');
  button.addEventListener('click', () => {
    setLanguage(getLanguage() === 'en' ? 'ru' : 'en');
    button.textContent = t('header.langButton');
    document.dispatchEvent(new Event('languagechange'));
  });
}

// =====================================================================
// Start
// =====================================================================

document.addEventListener('DOMContentLoaded', () => {
  renderHeader();
  renderFooter();
  renderAccount();
  applyRoleVisibility();
  translatePage();
  setupBurger();
  setupTheme();
  setupLanguage();
  setupTabs();   // does nothing on pages without tabs
  setupFaq();    // does nothing on pages without FAQ items
  setupReveal();
  loadWatchlist();   // the investor's saved companies, from the database
});

// Menu and account buttons are drawn by JavaScript, so redraw them
// when the language changes
document.addEventListener('languagechange', () => {
  renderNav();
  renderAccount();
});
