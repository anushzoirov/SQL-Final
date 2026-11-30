// =====================================================================
// assem.js — owner: Assem
//
// Graded features:
//   R2   · Dark / light theme, remembered in localStorage
//   Tabs · Tabs on the company page (Overview / Terms / Risks) and the
//          FAQ accordion on the home and raise pages
//
// Also: sections that appear smoothly while scrolling, the EN / RU
// language switch and the home page (numbers and featured companies).
// =====================================================================

const THEME_KEY = 'ortaq-theme';

// Icons for the theme button (the ICONS object is created in anushervon.js)
ICONS.moon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z"/></svg>';
ICONS.sun = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';


// ---------------------------------------------------------------------
// R2 · Dark / light theme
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


// ---------------------------------------------------------------------
// Home page: platform numbers and three featured companies.
// Loaded from the server; if it is off, taken from the demo list.
// ---------------------------------------------------------------------
function initHomePage() {
  let stats = null;
  let featured = [];
  const featuredBox = document.getElementById('featured');

  function showStats() {
    document.getElementById('stat-raising').textContent = stats.raising;
    document.getElementById('stat-investors').textContent = stats.investors.toLocaleString(locale());
    document.getElementById('stat-raised').textContent = moneyShort(stats.total_raised);
  }

  function showFeatured() {
    featuredBox.replaceChildren(...featured.map((company) => renderCompanyCard(company)));
  }

  async function loadStats() {
    try {
      stats = await api('/api/stats');
    } catch {
      stats = {
        raising: SAMPLE_COMPANIES.filter((c) => c.status === 'raising').length,
        investors: SAMPLE_COMPANIES.reduce((sum, c) => sum + c.investors, 0),
        total_raised: SAMPLE_COMPANIES.reduce((sum, c) => sum + c.raised, 0),
      };
    }
    showStats();
  }

  // The three open rounds that are closest to their goal
  async function loadFeatured() {
    const { companies } = await loadCompanies();
    featured = companies
      .filter((c) => c.status === 'raising')
      .sort((a, b) => progressOf(b) - progressOf(a))
      .slice(0, 3);
    showFeatured();
  }

  // Numbers are written differently in Russian, so redraw on language change
  document.addEventListener('languagechange', () => {
    if (stats) showStats();
    if (featured.length > 0) showFeatured();
  });

  loadStats();
  loadFeatured();
}


// ---------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------
document.addEventListener('DOMContentLoaded', () => {
  setupTheme();
  setupLanguage();
  setupTabs();   // does nothing on pages without tabs
  setupFaq();    // does nothing on pages without FAQ items
  setupReveal();
  if (currentPage() === 'index.html') initHomePage();
});
