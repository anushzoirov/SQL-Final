# ORTAQ — Product Specification

> **ORTAQ** (Kazakh *ортақ*: "shared, common") is a two-sided marketplace where
> Kazakhstan's small and medium businesses raise capital by selling equity, and ordinary people
> invest in them.

Status: **v2: built** · Last updated: 2026-11-27 · Owner: Anushervon Zoirov

---

## 1. Decisions so far

| Topic | Decision |
|---|---|
| Name | **ORTAQ** |
| Structure | One public site; the role (investor or business) is chosen at sign-up and changes the menu after login. |
| Accounts | Login required for actions. **One role per account** (investor *or* business), chosen at registration. |
| Browsing | Anyone can browse the marketplace and company pages **without logging in**. |
| Listing approval | New listing shows **"Under review"**, then is approved automatically after ~1 minute (simulated review). |
| Investing | Investor picks an amount → redirected to a **payment page** → after successful payment, receives a **PDF ownership certificate**. |
| Data | Fictional Kazakh companies only (no real company names). |
| Languages | English + Russian. |
| Frontend | Plain HTML, CSS and vanilla JavaScript (no React, jQuery or front-end libraries — course rule). |
| Backend | Node.js + Express + PostgreSQL. |
| Hosting | Frontend on **GitHub Pages**; API + database on **Render** (free tier). Local PostgreSQL for development. |

## 2. Brand

### Name and palette — "ORTAQ green"

The name **ORTAQ** (Kazakh *ортақ*: "shared, common") and the green logo come from Dimeisi; the
layout was chosen after looking at iKapitalist, Netcapital, SeedBlink and Companisto. The logo mark is
`images/favicon.svg` (also the browser tab icon).

| Role | Light | Dark | Used for |
|---|---|---|---|
| Background | `#FFFFFF` | `#0A1411` | Page |
| Soft band | `#F2F7F5` | `#0C1815` | Alternate sections, table heads, footer |
| Text | `#14231E` | `#E4EEEA` | Headings and body |
| Secondary text | `#5B6B65` | `#93A89F` | Labels, hints |
| Brand | `#0F7B5A` | `#2FBF86` | Buttons, links, active tab, focus |
| Progress | `#22A06B` | `#2FBF86` | Funding bars |

Status colours: raising green, under review amber, funded grey, errors red.
Both themes are defined in `css/styles.css`; R2 switches by adding the class `dark` to `<body>`.

### Typography

**Inter** for everything (supports Cyrillic). Numbers use tabular figures so columns line up.

## 3. One public site, two roles

Like iKapitalist and Netcapital, there is no investor/business switch. Everyone sees the same public
pages (Invest, Raise capital, How it works). The role is chosen once, in step 1 of sign-up, and after
login the menu changes:

| Visitor | Menu |
|---|---|
| Guest | Invest · Raise capital · How it works (home page section) · Log in · Get started |
| Investor | Explore · Watchlist · Portfolio · name → profile |
| Business | Dashboard · My listing · Raise capital · name → profile |

## 4. Pages

### Public
| Page | File | Content |
|---|---|---|
| Home | `index.html` | Hero, platform numbers, 3 companies closest to their goal, industry chart, why ORTAQ, how it works (`#how`) with a share example, "Choose your path" (guests), risks, FAQ. |
| Explore | `marketplace.html` | Cards from data; search; industry and status filters; sort; days left; save to watchlist. |
| Company | `company.html?id=…` | Funding panel with days left, tabs Overview / Terms / Risks, equity calculator, Invest button (investors only), similar businesses. |
| Raise capital | `raise.html` | Round planner (share, fee, money received), bank loan vs ORTAQ table, 4 steps, funded companies, who can apply, fees, FAQ. |
| Profile | `profile.html` | Opened by clicking your name: personal info, password; businesses also edit their listing description. |
| Log in | `login.html` | Email + password; goes to Explore or Dashboard by role. |
| Get started | `register.html` | Step 1: "I want to invest" / "I want to raise money". Step 2: details with full validation (18+). |

### Investor (after login)
| Page | File | Content |
|---|---|---|
| Watchlist | `watchlist.html` | Saved companies (localStorage, one list per investor), counter in the header. Guests are sent to log in. |
| Invest | `invest.html?id=…` | Amount with live share, risk checkbox → payment. |
| Payment (demo) | `payment.html` | Simulated bank page (see §6). |
| Portfolio | `portfolio.html` | Investments, totals, certificate download (PDF). |

### Business (after login)
| Page | File | Content |
|---|---|---|
| My listing | `listing-new.html` | The listing form; equity offered calculated live from goal ÷ valuation (1–49%). |
| Dashboard | `dashboard.html` | Status, progress, largest-investors chart, investors table with phone and email. |

## 5. Key user flows

**Investor**
1. Home → "Explore businesses" → Explore.
2. Filters/searches → opens a company page → uses the calculator.
3. Clicks **Invest** → asked to log in or register if needed.
4. Enters amount → **Proceed to payment** → payment page → **Pay**.
5. Payment succeeds → investment marked *paid* → redirected to Portfolio with a success message →
   **Download certificate (PDF)**.

**Business**
1. Home → "Raise capital" → Raise page → Get started (business).
2. Fills **Create listing** → submits → status *Under review*.
3. After ~1 minute it becomes *Raising* and appears in the Marketplace.
4. Dashboard shows investors and progress. When the goal is reached, status becomes *Funded*.

## 6. Payment and ownership certificate

### What we build for the project (demo)

```
Invest page ──► POST /api/investments          (status: pending)
            ──► payment.html?ref=UL-000123      simulated bank page
                 · shows amount, recipient "ORTAQ Escrow (demo)", reference
                 · "Pay" (success) / "Cancel" (failed)
            ──► POST /api/payments/confirm      (status: paid, certificate number issued)
            ──► portfolio.html                  "Download certificate" → GET /api/investments/:id/certificate (PDF)
```

- The payment page is a **fictional bank** ("ORTAQ Pay — demo"). It must **not** copy Kaspi, Halyk or
  any real bank's name or look.
- Recipient details use a **placeholder** number (e.g. `+7 700 000 00 00`), never a real personal number:
  the site is public on GitHub Pages and anyone could see or send money to it.
- The PDF certificate is generated on the server and contains: certificate number, investor name,
  company, amount (₸), equity %, valuation, date, QR/verification code — and a clear watermark
  **"DEMO — not a legal document"**, because a realistic ownership certificate could mislead.

### How it would work for real (after the course)

The planned model — investors pay into an ORTAQ company account, ORTAQ forwards funds to businesses — is
how equity crowdfunding platforms work, but in Kazakhstan it is a **regulated activity** (holding client
money and issuing ownership in companies). A real launch would need:

1. A registered legal entity and a licence/registration as a crowdfunding platform (e.g. under the
   AIFC/AFSA regime) — legal advice required.
2. A merchant agreement with a bank or payment provider (Kaspi Pay, Halyk ePay, Freedom Pay…) — they
   only sign with registered companies.
3. A nominal/escrow account so investor money is kept separate from ORTAQ's own money.
4. Legally valid share transfer: registering new shareholders (for a TOO/LLP, changes to the charter
   and registration with the state register), not just a PDF.

The code is designed so the demo payment page can later be swapped for a real provider's redirect
without changing the rest of the site.

## 7. Data model (PostgreSQL)

```
users
  id              serial PK
  role            text  'investor' | 'business'
  full_name       text
  email           text UNIQUE
  phone           text
  birth_date      date            -- must be 18+
  password_hash   text            -- never store plain passwords
  created_at      timestamptz

companies                         -- one listing per business account (MVP)
  id              serial PK
  owner_id        FK → users.id
  name, industry, city, stage     text
  description     text
  use_of_funds    text
  funding_goal    bigint          -- ₸
  valuation       bigint          -- ₸ (post-money)
  min_investment  bigint          -- ₸
  raised          bigint          -- sum of paid investments
  status          text  'under_review' | 'raising' | 'funded' | 'closed'
  cover_color     text
  created_at, approved_at  timestamptz

investments
  id              serial PK
  investor_id     FK → users.id
  company_id      FK → companies.id
  amount          bigint          -- ₸
  equity_pct      numeric(7,4)    -- amount ÷ valuation × 100, fixed at time of investing
  status          text  'pending' | 'paid' | 'failed'
  payment_ref     text UNIQUE     -- e.g. UL-000123
  certificate_no  text UNIQUE     -- issued when paid
  created_at, paid_at  timestamptz

```

The watchlist is not in the database: the grading rules require it to be saved in `localStorage`,
which also lets visitors save companies without an account.

**Equity maths.** A business sets *funding goal* and *valuation*; equity offered = goal ÷ valuation × 100.
An investor's share = amount ÷ valuation × 100. Example: valuation ₸500M, investment ₸1M → **0.2%**.

## 8. API (Express)

| Method | Path | Who | Purpose |
|---|---|---|---|
| POST | `/api/auth/register` | anyone | Create account |
| POST | `/api/auth/login` | anyone | Returns a token |
| GET | `/api/me` | logged in | Current user |
| GET | `/api/companies` | anyone | List (filters: industry, city, status, q, sort) |
| GET | `/api/companies/:id` | anyone | One company |
| POST | `/api/companies` | business | Create listing (starts *under_review*) |
| GET | `/api/dashboard` | business | My listing + its investors |
| PUT | `/api/companies/mine` | business | Edit the listing description (money terms stay fixed) |
| GET / PUT | `/api/auth/me` | logged in | Read / edit my name, phone, date of birth |
| PUT | `/api/auth/password` | logged in | Change password (needs the current one) |
| GET | `/api/stats` | anyone | Numbers for the home page |
| GET | `/api/investments/ref/:ref` | investor | Details for the payment page |
| POST | `/api/investments` | investor | Create *pending* investment |
| POST | `/api/payments/confirm` | investor | Demo payment result → *paid* / *failed* |
| GET | `/api/investments` | investor | My portfolio |
| GET | `/api/investments/:id/certificate` | owner investor | PDF certificate |

Login uses a signed token (JWT) stored in `localStorage` and sent in the `Authorization` header —
this works even though the frontend (github.io) and API (onrender.com) are on different domains.
Passwords are hashed with bcrypt.

## 9. Graded JavaScript features (Midterm 2)

Four members × 2 features = 8. Each member's code is in one file named after them.

| # | Feature | Where | File | Owner |
|---|---|---|---|---|
| R1 | Burger menu | every page | `js/sabina.js` | Sabina |
| R2 | Dark/light theme saved in `localStorage` | every page | `js/assem.js` | Assem |
| R3 | Company cards from data + search + filter + "nothing found" | `marketplace.html` | `js/anushervon.js` | Anushervon |
| R4 | Form validation (no reload, message per field, success, clear) — topic check: age 18+ | `register.html` | `js/darkhan.js` | Darkhan |
| E1 | Sort cards (amount raised, valuation, name — both directions) | `marketplace.html` | `js/anushervon.js` | Anushervon |
| E2 | Watchlist with header counter, saved | cards, header, `watchlist.html` | `js/sabina.js` | Sabina |
| E3 | Equity calculator (live `input` event) | `company.html`, `invest.html` | `js/darkhan.js` | Darkhan |
| E4 | Tabs (company page) + accordion FAQ | `company.html`, `index.html`, `raise.html` | `js/assem.js` | Assem |
| Bonus | R3 data loaded with `fetch` + `async/await` with "Loading…" and error message | `marketplace.html` | `js/anushervon.js` | Anushervon |

Extras not counted for grading: EN/RU language switch, login, payment, PDF certificate.

Course code rules apply to all front-end code: `.js` files with `defer`, no `onclick=""` in HTML,
`const`/`let` (never `var`), `===`, `classList` for show/hide, `textContent` for user text, a comment
above each feature, no Console errors, works at 375px and 1280px.

## 10. Project structure

```
/                     front end (served by GitHub Pages)
├── index.html  marketplace.html  company.html  invest.html  payment.html
├── portfolio.html  watchlist.html  raise.html  listing-new.html  dashboard.html
├── login.html  register.html  profile.html
├── css/styles.css
├── js/               every page loads all five, in this order
│   ├── translations.js  EN/RU text (shared)
│   ├── anushervon.js    core (server calls, header, cards) + marketplace, company, portfolio
│   ├── darkhan.js       forms, login, register, new listing, dashboard, invest, payment, calculator
│   ├── sabina.js        burger menu, watchlist
│   └── assem.js         theme, tabs, FAQ, language switch, home page
├── data/companies.js    12 demo companies (browser fallback + database seed)
├── images/
├── server/           back end (deployed to Render)
│   ├── server.js     all API routes, login tokens, checks, PDF certificate
│   ├── db.js         PostgreSQL connection + `npm run db:setup`
│   ├── schema.sql    tables
│   └── fonts/  package.json
└── docs/SPEC.md
```

## 11. Out of scope (for now)

Admin panel, employee equity/stock options, cap table, document uploads, real payments, email
notifications, secondary market (reselling shares).

## 12. Open items

- [x] Team members: Anushervon, Darkhan, Sabina, Assem.
- [x] Professor confirmed server-side Node packages (express, pg, bcryptjs, jsonwebtoken, pdfkit) are fine.
- [ ] GitHub Pages enabled on the repository (admin: Dimeisi).
- [ ] Each member makes 3+ JavaScript commits from their own account.
