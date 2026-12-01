// =====================================================================
// lib/validate.js — checking incoming data.
//
// The browser checks forms too, but anyone can skip the browser, so the
// server checks again and returns a message per field. The database
// checks a third time (CHECK constraints, foreign keys, triggers), so
// nothing invalid can be saved even if both of these were skipped.
// =====================================================================

const EMAIL_RE = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/;
const PHONE_RE = /^\+77\d{9}$/;               // +7 7XX XXX XX XX without spaces
const STAGES = ['early', 'growth', 'expansion'];
const DURATIONS = [30, 45, 60, 90];

const text = (v) => (typeof v === 'string' ? v.trim() : '');
const optionalText = (v) => text(v) || null;
const whole = (v) => (v === '' || v === null || v === undefined ? null : Number(v));

function ageFrom(birthDate) {
  const b = new Date(birthDate);
  if (Number.isNaN(b.getTime())) return -1;
  const now = new Date();
  let age = now.getFullYear() - b.getFullYear();
  if (now.getMonth() < b.getMonth() || (now.getMonth() === b.getMonth() && now.getDate() < b.getDate())) age -= 1;
  return age;
}

// Personal details: registration and the profile page
function validatePerson(body) {
  const data = {
    first_name: text(body.first_name),
    last_name: text(body.last_name),
    middle_name: optionalText(body.middle_name),
    phone: text(body.phone).replace(/[\s()-]/g, ''),
    birth_date: text(body.birth_date),
    city_id: whole(body.city_id),
  };
  const errors = {};
  if (data.first_name.length < 2) errors.first_name = 'Please enter your first name.';
  if (data.last_name.length < 2) errors.last_name = 'Please enter your last name.';
  if (data.middle_name && data.middle_name.length < 2) errors.middle_name = 'Leave it empty or write at least 2 letters.';
  if (!PHONE_RE.test(data.phone)) errors.phone = 'Enter a Kazakhstan mobile number like +7 701 234 56 78.';
  const age = ageFrom(data.birth_date);
  if (age < 18 || age > 100) errors.birth_date = 'You must be at least 18 years old.';
  if (data.city_id !== null && !Number.isInteger(data.city_id)) errors.city_id = 'Choose a city from the list.';
  return { data, errors };
}

function validateRegistration(body) {
  const { data, errors } = validatePerson(body);
  data.role = body.role;
  data.email = text(body.email).toLowerCase();
  data.password = typeof body.password === 'string' ? body.password : '';
  if (!['investor', 'business'].includes(data.role)) errors.role = 'Choose investor or business.';
  if (!EMAIL_RE.test(data.email)) errors.email = 'Enter an email like name@mail.kz.';
  if (data.password.length < 8) errors.password = 'Use at least 8 characters.';
  return { data, errors };
}

// The company itself (name, industry, city, texts)
function validateCompany(body) {
  const data = {
    name: text(body.name),
    industry: text(body.industry),
    city_id: whole(body.city_id),
    tagline: text(body.tagline),
    description: text(body.description),
    founded_year: whole(body.founded_year),
    employees: whole(body.employees),
  };
  const errors = {};
  const year = new Date().getFullYear();
  if (data.name.length < 2) errors.name = 'Please enter the company name.';
  if (!data.industry) errors.industry = 'Choose an industry.';
  if (!Number.isInteger(data.city_id)) errors.city_id = 'Choose a city.';
  if (data.tagline.length < 10 || data.tagline.length > 80) errors.tagline = 'Write 10–80 characters.';
  if (data.description.length < 50) errors.description = 'Write at least 50 characters.';
  if (data.founded_year !== null && !(Number.isInteger(data.founded_year) && data.founded_year >= 1990 && data.founded_year <= year)) {
    errors.founded_year = `Enter a year between 1990 and ${year}.`;
  }
  if (data.employees !== null && !(Number.isInteger(data.employees) && data.employees >= 1 && data.employees <= 100000)) {
    errors.employees = 'Enter a whole number of people, at least 1.';
  }
  return { data, errors };
}

// The money terms of a funding round
function validateRound(body) {
  const data = {
    stage: text(body.stage),
    use_of_funds: text(body.use_of_funds),
    funding_goal: whole(body.funding_goal),
    valuation: whole(body.valuation),
    min_investment: whole(body.min_investment),
    duration_days: whole(body.duration_days) || 60,
  };
  const errors = {};
  if (!STAGES.includes(data.stage)) errors.stage = 'Choose a stage.';
  if (data.use_of_funds.length < 20) errors.use_of_funds = 'Write at least 20 characters.';
  if (!(Number.isInteger(data.funding_goal) && data.funding_goal >= 1000000)) errors.funding_goal = 'The goal must be at least ₸1,000,000.';
  if (!(Number.isInteger(data.valuation) && data.valuation > data.funding_goal)) errors.valuation = 'Valuation must be higher than the goal.';
  const equity = (data.funding_goal / data.valuation) * 100;
  if (!errors.valuation && (equity < 1 || equity > 49)) errors.valuation = 'Equity offered must be between 1% and 49%.';
  if (!(Number.isInteger(data.min_investment) && data.min_investment >= 1000) || data.min_investment > data.funding_goal) {
    errors.min_investment = 'Minimum investment must be between ₸1,000 and the goal.';
  }
  if (!DURATIONS.includes(data.duration_days)) errors.duration_days = 'Choose 30, 45, 60 or 90 days.';
  return { data, errors };
}

const hasErrors = (errors) => Object.keys(errors).length > 0;

module.exports = { validatePerson, validateRegistration, validateCompany, validateRound, hasErrors };
