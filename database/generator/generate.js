// =====================================================================
// generate.js — writes database/data/02_sample_data.sql
//
//   node database/generator/generate.js      (or: npm run db:generate)
//
// What it creates (about two years of platform history, Jan 2025 – Dec 2026):
//   * 3 admin accounts (the team) and 2 demo accounts
//   * 1,500 investors and 1,100 business owners, generated separately
//   * 1,100 companies (12 hand-written + 1,088 generated), one per owner
//   * funding rounds for each company: some funded, some closed, some
//     raising now, some waiting for review or rejected; successful
//     companies often raise a second or third round
//   * investments and payment attempts (including failed and retried ones)
//   * watchlist entries and referrals
//
// The output is plain SQL. Rounds, investments and payments are written
// as events in time order, so EVERY row passes through the same triggers
// as the live app: the database itself checks the data, marks rounds
// funded, issues certificates and writes the status history.
//
// Reproducible: a fixed random seed always produces the same file.
// =====================================================================

const fs = require('fs');
const path = require('path');
const bcrypt = require(path.join(__dirname, '..', '..', 'server', 'node_modules', 'bcryptjs'));
const L = require('./lists');
const FEATURED = require('./featured-companies');

const OUTPUT = path.join(__dirname, '..', 'data', '02_sample_data.sql');
const SEED = 20261201;
const COUNTS = { investors: 1500, companies: 1100, recentPending: 20 };

const DAY = 86400e3, HOUR = 3600e3, MIN = 60e3, TZ = 5 * HOUR;   // Kazakhstan is UTC+5
const kz = (y, m, d, h = 0, min = 0) => Date.UTC(y, m - 1, d, h, min) - TZ;
const LAUNCH = kz(2025, 1, 10, 10);       // the platform opens
const TODAY = kz(2026, 12, 1, 12);        // the data ends here
const PROMO_END = kz(2025, 4, 1);         // launch promotion: 3% fee until April 2025
const DEMO_PASSWORD = 'demo12345';


// ---------------------------------------------------------------------
// Random numbers (seeded, so the output never changes between runs)
// ---------------------------------------------------------------------
let state = SEED;
function rand() {                         // mulberry32
  state = (state + 0x6D2B79F5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const between = (a, b) => a + rand() * (b - a);
const int = (a, b) => Math.floor(between(a, b + 1));
const chance = (p) => rand() < p;
const pick = (list) => list[Math.floor(rand() * list.length)];
function weighted(pairs) {
  const total = pairs.reduce((s, [, w]) => s + w, 0);
  let r = rand() * total;
  for (const [value, w] of pairs) { if ((r -= w) < 0) return value; }
  return pairs[pairs.length - 1][0];
}
function lognormal(median, sigma) {
  const u = 1 - rand(), v = rand();
  return median * Math.exp(sigma * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v));
}
const roundTo = (x, step) => Math.round(x / step) * step;


// ---------------------------------------------------------------------
// Dates (all in Kazakhstan time)
// ---------------------------------------------------------------------
const pad = (n, w = 2) => String(n).padStart(w, '0');
function parts(ms) {
  const d = new Date(ms + TZ);
  return [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds()];
}
function ts(ms) {
  const [y, m, d, h, mi, s] = parts(ms);
  return `${y}-${pad(m)}-${pad(d)} ${pad(h)}:${pad(mi)}:${pad(s)}+05`;
}
function date(ms) {
  const [y, m, d] = parts(ms);
  return `${y}-${pad(m)}-${pad(d)}`;
}
const dayStart = (ms) => Math.floor((ms + TZ) / DAY) * DAY - TZ;
const dateMs = (str) => { const [y, m, d] = str.split('-').map(Number); return kz(y, m, d); };
// Moves a moment into working hours of the same day (9:00–22:00), keeping order within the day
const daytime = (ms) => dayStart(ms) + 9 * HOUR + ((ms - dayStart(ms)) / DAY) * 13 * HOUR;
const yearOf = (ms) => parts(ms)[0];


// ---------------------------------------------------------------------
// SQL output helpers
// ---------------------------------------------------------------------
const out = [];
const q = (v) => (v === null || v === undefined ? 'NULL'
  : typeof v === 'number' ? String(v)
  : typeof v === 'boolean' ? String(v)
  : `'${String(v).replace(/'/g, "''")}'`);
const row = (values) => `(${values.map(q).join(', ')})`;
function bulkInsert(table, columns, rows, size = 400) {
  for (let i = 0; i < rows.length; i += size) {
    out.push(`INSERT INTO ${table} (${columns.join(', ')}) VALUES\n  ${rows.slice(i, i + size).map(row).join(',\n  ')};`);
  }
}
const capitalize = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const fill = (template, values) => template.replace(/\{(\w+)\}/g, (_, k) => values[k]);


// =====================================================================
// 1. People
// =====================================================================

const usedEmails = new Set();
const usedPhones = new Set();

function makePerson() {
  const female = chance(0.48);
  const first = pick(female ? L.FEMALE_FIRST : L.MALE_FIRST);
  // Russian first names go with Russian surnames, Kazakh with mostly Kazakh ones
  const russian = L.RUSSIAN_FIRST.has(first);
  let surname = pick(L.SURNAMES);
  while (L.RUSSIAN_SURNAMES.has(surname) !== russian && !chance(0.05)) surname = pick(L.SURNAMES);
  const last = female ? `${surname}a` : surname;
  let middle = null;
  if (chance(0.72)) {
    const father = russian ? pick(L.RUSSIAN_FATHER_NAMES) : pick(L.FATHER_NAMES);
    const stem = father.endsWith('y') ? father.slice(0, -1) + 'ev' : `${father}ov`;   // Nikolay → Nikolaev
    middle = female ? `${stem}na` : `${stem}ich`;
  }
  return { first, last, middle };
}

function makeEmail(first, last, birthYear) {
  const f = first.toLowerCase(), l = last.toLowerCase();
  const domain = weighted(L.EMAIL_DOMAINS);
  const options = [`${f}.${l}`, `${f}_${l}`, `${f[0]}${l}`, `${f}${l}`, `${f}.${l}${birthYear % 100}`, `${l}.${f}`, `${f}${birthYear}`];
  for (const base of options) {
    const email = `${base}@${domain}`;
    if (!usedEmails.has(email)) { usedEmails.add(email); return email; }
  }
  for (;;) {
    const email = `${f}.${l}${int(2, 999)}@${domain}`;
    if (!usedEmails.has(email)) { usedEmails.add(email); return email; }
  }
}

function makePhone() {
  for (;;) {
    const phone = `+7${pick(L.PHONE_CODES)}${pad(int(0, 9999999), 7)}`;
    if (!usedPhones.has(phone)) { usedPhones.add(phone); return phone; }
  }
}

// Age at sign-up: investors 20–66 (mostly 25–45), business owners 24–60
function birthDate(createdMs, role) {
  const age = role === 'investor' ? Math.min(66, Math.max(20, lognormal(33, 0.25))) : between(24, 60);
  return date(createdMs - age * 365.25 * DAY - int(0, 364) * DAY);
}

function makeUser(role, createdMs, cityId, fixed = {}) {
  const person = fixed.first ? fixed : makePerson();
  const birth = fixed.birth || birthDate(createdMs, role);
  return {
    role, created: createdMs, city: cityId,
    first: person.first, last: person.last, middle: person.middle || null,
    birth,
    email: fixed.email || makeEmail(person.first, person.last, Number(birth.slice(0, 4))),
    phone: fixed.phone || makePhone(),
    active: fixed.active ?? !chance(0.015),
    referredBy: null,
  };
}

const admins = [
  { first: 'Anushervon', last: 'Zoirov', middle: null, email: 'anushervon@ortaq.kz', phone: '+77010000101', birth: '2005-03-14' },
  { first: 'Alikhan', last: 'Serikkazin', middle: null, email: 'alikhan@ortaq.kz', phone: '+77010000102', birth: '2005-07-22' },
  { first: 'Alexey', last: 'Gurkin', middle: null, email: 'alexey@ortaq.kz', phone: '+77010000103', birth: '2005-11-02' },
].map((a) => {
  usedEmails.add(a.email); usedPhones.add(a.phone);
  return makeUser('admin', kz(2025, 1, 5, 10), 2, { ...a, active: true });
});

// Investors: the first ~80 join around the launch, then sign-ups grow over time
const investors = [];
for (let i = 0; i < COUNTS.investors - 1; i++) {
  const created = i < 80
    ? daytime(LAUNCH - 15 * DAY + rand() * 30 * DAY)
    : daytime(LAUNCH + (TODAY - 2 * DAY - LAUNCH) * Math.pow(rand(), 0.8));
  investors.push(makeUser('investor', created, weighted(L.CITY_WEIGHTS)));
}
const demoInvestor = makeUser('investor', kz(2025, 3, 15, 14), 1, {
  first: 'Aigerim', last: 'Sadykova', middle: 'Nurlanovna', email: 'investor@ortaq.demo', phone: '+77010000001', birth: '1998-04-12', active: true,
});
usedEmails.add(demoInvestor.email); usedPhones.add(demoInvestor.phone);
investors.push(demoInvestor);

// How often each investor invests: a few very active, most occasional
for (const inv of investors) inv.activity = inv === demoInvestor ? 1 : Math.min(6, lognormal(1, 0.75));


// =====================================================================
// 2. Companies (each with its business-owner account)
// =====================================================================

const usedCompanyNames = new Set(FEATURED.map((c) => c.name));
const CITY_ID = Object.fromEntries(Object.entries(L.CITY_NAMES).map(([id, name]) => [name, Number(id)]));

function companyName(industry, cityId) {
  const endings = L.INDUSTRIES[industry].endings;
  for (let attempt = 0; attempt < 50; attempt++) {
    let name = `${pick(L.NAME_PREFIXES)} ${pick(endings)}`;
    if (attempt > 20) name = `${pick(L.NAME_PREFIXES)} ${pick(L.NAME_PREFIXES)} ${pick(endings)}`;
    if (attempt > 40) name = `${name} ${L.CITY_NAMES[cityId]}`;
    if (!usedCompanyNames.has(name)) { usedCompanyNames.add(name); return name; }
  }
  throw new Error('Could not find a free company name');
}

function companyTexts(name, industry, cityId, stage) {
  const ind = L.INDUSTRIES[industry];
  const city = L.CITY_NAMES[cityId];
  const values = {
    Name: name, city, product: pick(ind.products), audience: pick(ind.audiences),
    n: stage === 'early' ? int(15, 120) : stage === 'growth' ? int(80, 600) : int(300, 2500),
    pct: int(18, 85), years: stage === 'early' ? int(1, 3) : int(3, 12),
  };
  values.Product = capitalize(values.product);
  let tagline = fill(pick(L.TAGLINE_TEMPLATES), values);
  if (tagline.length > 80) tagline = fill('{Product} for {audience}', values);
  if (tagline.length > 80) tagline = values.Product.slice(0, 80);
  const description = fill(pick(ind.descriptions), values);
  if (tagline.length < 10 || description.length < 50) throw new Error(`Bad text for ${name}`);
  return { tagline, description };
}

const companies = [];

// The 12 hand-written companies
for (const f of FEATURED) {
  const roundCreated = kz(...f.created_at.split('-').map(Number), 11);
  const created = daytime(roundCreated - int(3, 20) * DAY);
  const cityId = CITY_ID[f.city];
  const owner = f.name === 'Bilim Lab'
    ? makeUser('business', created - 2 * DAY, cityId, {
      first: 'Bolat', last: 'Nurlanov', middle: 'Serikovich', email: 'business@ortaq.demo', phone: '+77010000002', birth: '1988-01-01', active: true,
    })
    : makeUser('business', created - int(1, 10) * DAY, cityId);
  if (f.name === 'Bilim Lab') { usedEmails.add(owner.email); usedPhones.add(owner.phone); }
  companies.push({
    owner, name: f.name, industry: f.industry, city: cityId, tagline: f.tagline, description: f.description,
    founded: f.founded, employees: f.employees, featured: f.featured, created, firstStage: f.stage, featuredData: { ...f, roundCreated },
  });
}

// The generated companies. A few were created in the last days, so the
// admin panel has rounds waiting for review.
for (let i = 0; i < COUNTS.companies - FEATURED.length; i++) {
  const recent = i < COUNTS.recentPending;
  const created = recent
    ? daytime(TODAY - between(0.3, 6) * DAY)
    : daytime(LAUNCH + 3 * DAY + (TODAY - 8 * DAY - LAUNCH) * Math.sqrt(rand()));
  const industry = weighted(L.INDUSTRY_WEIGHTS);
  const cityId = weighted(L.CITY_WEIGHTS);
  const stage = weighted([['early', 55], ['growth', 33], ['expansion', 12]]);
  const name = companyName(industry, cityId);
  const createdYear = yearOf(created);
  const founded = stage === 'early' ? int(Math.max(2019, createdYear - 4), createdYear)
    : stage === 'growth' ? int(2012, createdYear - 2) : int(2005, createdYear - 5);
  const employees = stage === 'early' ? int(3, 25) : stage === 'growth' ? int(15, 120) : int(60, 600);
  companies.push({
    owner: makeUser('business', created - between(0.05, 12) * DAY, chance(0.85) ? cityId : weighted(L.CITY_WEIGHTS)),
    name, industry, city: cityId, ...companyTexts(name, industry, cityId, stage),
    founded, employees, featured: false, created, firstStage: stage, pendingOnly: recent,
  });
}


// =====================================================================
// 3. Ids, referrals, and the INSERTs for users and companies
// =====================================================================

const people = [...investors, ...companies.map((c) => c.owner)].sort((a, b) => a.created - b.created);
admins.forEach((u, i) => { u.id = i + 1; });
people.forEach((u, i) => { u.id = i + admins.length + 1; });

// About a quarter of the users were invited by an earlier investor
const earlierInvestors = [];
for (const u of people) {
  if (earlierInvestors.length > 50 && chance(u.role === 'investor' ? 0.25 : 0.1)) {
    u.referredBy = pick(earlierInvestors).id;
  }
  if (u.role === 'investor') earlierInvestors.push(u);
}

companies.sort((a, b) => a.created - b.created);
companies.forEach((c, i) => { c.id = i + 1; });

const passwordHash = bcrypt.hashSync(DEMO_PASSWORD, '$2a$10$ORTAQsampleDataSalt.ab');

out.push(`-- =====================================================================
-- 02_sample_data.sql — GENERATED by database/generator/generate.js
-- Do not edit by hand: change the generator and run it again.
--
-- ${admins.length} admins, ${investors.length} investors, ${companies.length} business owners,
-- ${companies.length} companies, then rounds, investments and payments as events in time order.
-- Every account's password is "${DEMO_PASSWORD}".
-- =====================================================================

SET TIME ZONE 'Asia/Almaty';
`);

const userColumns = ['id', 'role', 'first_name', 'last_name', 'middle_name', 'email', 'phone', 'birth_date', 'city_id', 'referred_by', 'password_hash', 'is_active', 'created_at'];
const userRow = (u) => [u.id, u.role, u.first, u.last, u.middle, u.email, u.phone, u.birth, u.city, u.referredBy, passwordHash, u.active, ts(u.created)];
out.push('-- Users: admins, investors and business owners');
bulkInsert('users', userColumns, [...admins, ...people].map(userRow));

out.push('\n-- Companies');
bulkInsert('companies',
  ['id', 'owner_id', 'name', 'industry', 'city_id', 'tagline', 'description', 'founded_year', 'employees', 'featured', 'created_at'],
  companies.map((c) => [c.id, c.owner.id, c.name, c.industry, c.city, c.tagline, c.description, c.founded, c.employees, c.featured, ts(c.created)]));


// =====================================================================
// 4. Rounds, investments and payments — the platform's history
// =====================================================================

// Investors sorted by sign-up time, with running activity totals, so we can
// quickly pick "an investor who already had an account at time t"
const invByTime = [...investors].sort((a, b) => a.created - b.created);
const cumulative = [];
invByTime.reduce((sum, inv, i) => (cumulative[i] = sum + inv.activity), 0);

function investorAt(time) {
  let lo = 0, hi = invByTime.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (invByTime[mid].created < time - HOUR) lo = mid + 1; else hi = mid; }
  const count = lo;
  if (count === 0) return null;
  const r = rand() * cumulative[count - 1];
  lo = 0; hi = count - 1;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (cumulative[mid] < r) lo = mid + 1; else hi = mid; }
  return invByTime[lo];
}

const stats = { rounds: 0, investments: 0, payments: 0, funded: 0, closed: 0, raising: 0, review: 0, rejected: 0 };
let roundId = 0, investmentId = 0;
const method = () => weighted([['kaspi', 60], ['card', 30], ['bank_transfer', 10]]);
const feeRate = (ms) => (ms < PROMO_END ? 0.03 : 0.05);
const reviewer = () => pick(admins).id;

function roundTerms(stage, previous) {
  let goal;
  if (previous) goal = roundTo(previous.goal * between(1.4, 2.6), 1e6);
  else if (stage === 'early') goal = roundTo(Math.min(60e6, Math.max(5e6, lognormal(18e6, 0.55))), 1e6);
  else if (stage === 'growth') goal = roundTo(Math.min(250e6, Math.max(30e6, lognormal(80e6, 0.5))), 1e6);
  else goal = roundTo(Math.min(600e6, Math.max(100e6, lognormal(220e6, 0.45))), 5e6);
  let valuation = roundTo(goal / between(0.08, 0.25), 5e6);
  if (goal / valuation > 0.4 || goal / valuation < 0.02) valuation = goal * 8;
  const min = goal < 20e6 ? pick([10000, 20000, 25000]) : goal < 100e6 ? pick([25000, 50000]) : pick([50000, 100000, 250000]);
  return { goal, valuation, min };
}

// Ticket sizes for one round. exact = the round reaches its goal, so the
// last ticket takes exactly what is left.
function planTickets(goal, min, target, exact, median) {
  const tickets = [];
  let sum = 0;
  const cap = Math.max(min, roundTo(goal * 0.2, 5000));
  for (;;) {
    let a = Math.min(cap, Math.max(min, roundTo(lognormal(median, 0.85), 5000)));
    if (exact) {
      if (sum + a >= goal) { tickets.push(goal - sum); break; }
    } else if (sum + a > target) break;
    tickets.push(a);
    sum += a;
  }
  return tickets;
}

// Spreads n moments between start and end, in time order, during working hours
function moments(n, start, end) {
  const list = [];
  for (let i = 0; i < n; i++) list.push(Math.max(start + MIN, daytime(start + rand() * (end - start))));
  return list.sort((a, b) => a - b);
}

function emitPayment(invId, created, outcome, open) {
  let at = created + int(10, 90) * 1000;
  let m = method();
  const insert = (status, paidAt) => {
    out.push(`INSERT INTO payments (investment_id, method, status, fee_rate, created_at, paid_at) VALUES ${row([invId, m, status, feeRate(at), ts(at), paidAt ? ts(paidAt) : null])};`);
    stats.payments++;
  };
  if (outcome === 'abandoned') { insert(open && at > TODAY - 3 * DAY && chance(0.5) ? 'pending' : 'failed'); return null; }
  if (chance(0.07)) {                       // first attempt declined, then paid
    insert('failed');
    at += int(2, 25) * MIN;
    if (chance(0.5)) m = method();
  }
  const paidAt = at + int(30, 360) * 1000;
  if (paidAt >= TODAY) { insert('pending'); return null; }
  insert('success', paidAt);
  return paidAt;
}

function emitInvestment(investor, round, amount, time) {
  investmentId++;
  out.push(`INSERT INTO investments (id, investor_id, round_id, amount, created_at) VALUES ${row([investmentId, investor.id, round.id, amount, ts(time)])};`);
  stats.investments++;
  return investmentId;
}

function simulateCompany(c) {
  out.push(`\n-- ${c.name}`);
  let t = c.featuredData ? c.featuredData.roundCreated : c.created + between(2 * HOUR, 3 * DAY);
  if (c.pendingOnly) t = Math.min(t, TODAY - HOUR);   // just applied, waiting for review
  let stage = c.firstStage;
  let previous = null;

  for (let number = 1; number <= 4 && t < TODAY; number++) {
    const f = number === 1 ? c.featuredData : null;
    const terms = f ? { goal: f.funding_goal, valuation: f.valuation, min: f.min_investment } : roundTerms(stage, previous);
    const duration = pick([30, 45, 60, 60, 90]);
    const round = { id: ++roundId, ...terms };
    stats.rounds++;
    const useOfFunds = f ? f.use_of_funds : pick(L.INDUSTRIES[c.industry].funds);
    const plannedOpen = date(t + DAY);
    out.push(`INSERT INTO funding_rounds (id, company_id, round_number, stage, use_of_funds, funding_goal, valuation, min_investment, opens_at, closes_at, created_at) VALUES ${row([
      round.id, c.id, number, stage, useOfFunds, round.goal, round.valuation, round.min, plannedOpen, date(dateMs(plannedOpen) + duration * DAY), ts(t)])};`);

    // Admin review, 18 hours to 4 days later
    const reviewedAt = Math.max(t + HOUR, dayStart(t + between(0.75, 4) * DAY) + between(10, 19) * HOUR);
    if (c.pendingOnly || reviewedAt >= TODAY) { stats.review++; return; }
    if (!f && chance(0.06)) {
      out.push(`UPDATE funding_rounds SET status = 'rejected', reviewed_by = ${reviewer()}, reviewed_at = ${q(ts(reviewedAt))} WHERE id = ${round.id};`);
      stats.rejected++;
      if (!chance(0.5)) return;
      t = reviewedAt + between(7, 30) * DAY;          // fixes the listing and applies again
      continue;
    }
    const opens = date(reviewedAt);
    const closes = f ? f.closes_at : date(dateMs(opens) + duration * DAY);
    out.push(`UPDATE funding_rounds SET status = 'raising', reviewed_by = ${reviewer()}, reviewed_at = ${q(ts(reviewedAt))}, opens_at = ${q(opens)}, closes_at = ${q(closes)} WHERE id = ${round.id};`);

    // How the round goes
    const lastDay = dateMs(closes) + 20 * HOUR;
    let success, target, median, end;
    if (f && f.status === 'raising') {
      // Lognormal tickets average about 1.4× their median, so divide to hit the investor count
      success = false; target = f.raised; median = f.raised / f.investors / 1.4; end = Math.min(lastDay, TODAY - HOUR);
    } else {
      success = f ? f.status === 'funded' : chance(0.58);
      target = success ? round.goal : round.goal * between(0.12, 0.88);
      median = f ? round.goal / f.investors / 1.4 : round.goal / int(20, 55);
      end = success ? reviewedAt + (lastDay - reviewedAt) * between(0.35, 1) : lastDay;
    }
    const willStayOpen = !(success && end < TODAY) && dateMs(closes) >= dayStart(TODAY);
    const tickets = planTickets(round.goal, round.min, target, success, median);
    const times = moments(tickets.length, reviewedAt + 30 * MIN, end);

    // The demo investor holds a share in two of the featured companies
    const demoTicket = f && f.name === 'Bilim Lab' ? 250000 : f && f.name === 'Esepshi' ? 500000 : 0;

    let paidSum = 0, lastPaid = null, allPaid = true;
    for (let i = 0; i < tickets.length; i++) {
      const time = times[i];
      if (time >= TODAY) { allPaid = false; break; }
      // Sometimes someone starts an investment and never pays for it
      const left = round.goal - paidSum;
      if (chance(0.05) && left - round.min >= round.min) {
        const who = investorAt(time - 20 * MIN);
        if (who) {
          const amount = Math.min(left - round.min, roundTo(round.min * between(1, 4), 5000));
          emitPayment(emitInvestment(who, round, amount, time - 20 * MIN), time - 20 * MIN, 'abandoned', willStayOpen);
        }
      }
      const investor = i === 1 && demoTicket ? demoInvestor : investorAt(time);
      if (!investor) continue;
      const amount = i === 1 && demoTicket && demoTicket <= left ? demoTicket : tickets[i];
      if (amount > left) break;
      const paidAt = emitPayment(emitInvestment(investor, round, amount, time), time, 'paid', willStayOpen);
      if (paidAt) { paidSum += amount; lastPaid = paidAt; } else allPaid = false;
    }

    // Final state of the round
    const funded = paidSum === round.goal;
    if (funded) {
      stats.funded++;
    } else if (dateMs(closes) < dayStart(TODAY)) {
      out.push(`UPDATE funding_rounds SET status = 'closed' WHERE id = ${round.id};`);
      stats.closed++;
    } else {
      stats.raising++;
      return;                                          // an open round: nothing after it yet
    }

    // Next round? Funded companies often raise again; some unfunded ones retry
    previous = round;
    if (funded && chance(0.4)) {
      t = lastPaid + between(45, 200) * DAY;
      if (chance(0.6)) stage = stage === 'early' ? 'growth' : 'expansion';
    } else if (!funded && chance(0.25)) {
      t = lastDay + between(30, 120) * DAY;
      previous = null;
    } else return;
    t = daytime(t);
    if (!allPaid && funded) return;
  }
}

out.push('\n-- Funding rounds, investments and payments, company by company, in time order');
out.push('ANALYZE;');
companies.forEach((c, i) => {
  simulateCompany(c);
  // Refresh table statistics now and then: the tables grow from empty while
  // loading, and without fresh statistics PostgreSQL keeps planning the
  // trigger queries as if the tables were tiny (full scans), which is slow.
  if (i % 40 === 39) out.push('ANALYZE investments, payments, funding_rounds, certificates;');
});


// =====================================================================
// 5. Watchlist
// =====================================================================

const watchRows = [];
const watchKeys = new Set();
const listed = companies.filter((c) => !c.pendingOnly);
function watch(inv, company, addedAt) {
  const key = `${inv.id}-${company.id}`;
  if (watchKeys.has(key)) return;
  watchKeys.add(key);
  watchRows.push([inv.id, company.id, ts(addedAt)]);
}
for (const inv of investors) {
  if (inv === demoInvestor || !chance(0.5)) continue;
  for (let k = int(1, 10); k > 0; k--) {
    const company = pick(listed);
    const from = Math.max(inv.created, company.created) + DAY;
    if (from < TODAY) watch(inv, company, daytime(from + rand() * (TODAY - from)));
  }
}
for (const name of ['Dastarkhan Kitchen', 'Kün Solar', 'Shipa Dental', 'Esepshi']) {
  const company = companies.find((c) => c.name === name);
  watch(demoInvestor, company, Math.max(company.created, demoInvestor.created) + 2 * DAY);
}
out.push('\n-- Watchlist');
bulkInsert('watchlist', ['user_id', 'company_id', 'added_at'], watchRows);


// =====================================================================
// 6. Move the SERIAL counters past the ids we chose ourselves
// =====================================================================

out.push(`
SELECT setval('users_id_seq',          (SELECT MAX(id) FROM users));
SELECT setval('companies_id_seq',      (SELECT MAX(id) FROM companies));
SELECT setval('funding_rounds_id_seq', (SELECT MAX(id) FROM funding_rounds));
SELECT setval('investments_id_seq',    (SELECT MAX(id) FROM investments));
`);

fs.writeFileSync(OUTPUT, `${out.join('\n')}\n`);
const size = (fs.statSync(OUTPUT).size / 1e6).toFixed(1);
console.log(`Wrote ${path.relative(process.cwd(), OUTPUT)} (${size} MB)`);
console.log(`  users: ${admins.length + people.length} (${investors.length} investors, ${companies.length} business owners, ${admins.length} admins)`);
console.log(`  companies: ${companies.length}, watchlist rows: ${watchRows.length}`);
console.log(`  rounds: ${stats.rounds} (funded ${stats.funded}, closed ${stats.closed}, raising ${stats.raising}, under review ${stats.review}, rejected ${stats.rejected})`);
console.log(`  investments: ${stats.investments}, payment attempts: ${stats.payments}`);
