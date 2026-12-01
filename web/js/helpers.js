// =====================================================================
// helpers.js — small shared helpers: formatting, DOM, forms, access checks
// =====================================================================

// Icons used in the header and on cards. layout.js adds menu/close and sun/moon.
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
// Form helpers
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
