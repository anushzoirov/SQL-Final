# ORTAQ — database design

This document explains how the ORTAQ database is built and **why** each decision was
made. It is written so any member of the team can present and defend it.

- Schema: [`database/schema/`](../database/schema) — tables, indexes, views, triggers
- Data: [`database/data/`](../database/data) — lookup lists and generated sample data
- Queries: [`database/queries/admin_queries.sql`](../database/queries/admin_queries.sql) — every admin-panel query
- Diagram: [`er-diagram.svg`](er-diagram.svg)

![ER diagram](er-diagram.svg)

---

## 1. What the database stores

ORTAQ is a marketplace where small Kazakh businesses sell a share of their company
to investors. The story the data follows:

1. A **business owner** registers and creates a **company**.
2. The company applies for a **funding round** (goal, valuation, minimum ticket, dates).
3. An **admin** reviews the round and approves or rejects it.
4. **Investors** create **investments** in an open round.
5. Each investment is paid through one or more **payment attempts**. ORTAQ keeps a
   5% fee from every successful payment.
6. Every successful payment gets an ownership **certificate**.
7. When successful payments reach the goal, the round is **funded**; the company may
   later raise another round.

## 2. The 16 tables

| Group | Table | Rows (sample data) | What one row is |
|---|---|---:|---|
| Lookup | `roles` | 3 | investor, business, admin |
| Lookup | `regions` | 20 | a region of Kazakhstan (17 regions + 3 national cities) |
| Lookup | `cities` | 30 | a city, belonging to one region |
| Lookup | `industries` | 10 | food, tech, … (English + Russian name) |
| Lookup | `company_stages` | 3 | early, growth, expansion |
| Lookup | `round_statuses` | 5 | under_review, raising, funded, closed, rejected |
| Lookup | `payment_statuses` | 3 | pending, success, failed |
| Lookup | `payment_methods` | 3 | Kaspi.kz, bank card, bank transfer |
| People | `users` | 2,603 | one account (1,500 investors, 1,100 business owners, 3 admins) |
| Business | `companies` | 1,100 | one company, owned by one business account |
| Business | `funding_rounds` | 1,372 | one fundraising campaign of a company |
| Business | `round_status_history` | 3,823 | one status change of a round (audit trail) |
| Money | `investments` | 28,803 | an investor's decision to put an amount into a round |
| Money | `payments` | 30,738 | one payment attempt for an investment |
| Money | `certificates` | 27,377 | the certificate for one successful payment |
| Link | `watchlist` | 4,283 | an investor saved a company |

**Relationship types:**
- **One-to-many:** a company has many rounds, a round has many investments, an investment has many payment attempts.
- **One-to-one:** a successful payment has exactly one certificate.
- **Many-to-many:** investors ↔ companies through `watchlist`.
- **Self-reference:** `users.referred_by → users.id`, meaning who invited whom.

## 3. Normalization

**First normal form (1NF): one value per cell, no lists.**
- A person's name is split into `first_name`, `last_name` and `middle_name`
  (patronymic), so we can sort and search by last name.
- The old app stored the watchlist as a JSON list (`[3, 8]`) in the browser. Now
  it is a proper table: one row per saved company.

**Second normal form (2NF): no column depends on only part of a composite key.**
- `watchlist` has the composite key `(user_id, company_id)`. Its only other column,
  `added_at`, describes that exact pair.

**Third normal form (3NF): no column depends on another non-key column.**
- **City and region:** the region depends on the city, not on the user or company.
  So `users` and `companies` store only `city_id`, and the region lives in
  `cities → regions`.
- **Company and round:** the money terms (goal, valuation, minimum, dates, status)
  describe a *round*, not a company. Storing them on `companies` would allow only
  one round, and the terms would repeat for every round. They are in `funding_rounds`.
- **Stage:** it describes the company *at the moment it raises*. It can be "early"
  in 2025 and "growth" in 2026, so it belongs to the round.
- **Calculated values are not stored:** amount raised, investor count, equity %,
  fee in tenge and net amount can all be calculated from other columns. Storing them
  would mean the same fact twice, and the copies could disagree. Views calculate
  them (section 7).
- **Payments are the only source of truth for "paid".** There is no
  `investments.status`; an investment is paid when it has a payment with status
  `success`. If both tables stored "paid", they could contradict each other.

**Deliberate exceptions (and why they are correct):**
- **`payments.fee_rate`** is stored even though today it is always 5%. The fee is a
  historical fact, like the price on a receipt. The sample data shows why: payments
  before April 2025 used a 3% launch fee, and that revenue must stay 3% forever.
- **`owner_role`, `investor_role`, `reviewer_role`, `user_role`, `payment_status`**
  are columns that always hold one fixed value. They exist only to build composite
  foreign keys (section 5).

## 4. Keys

- **Entities use a surrogate key** (`id SERIAL PRIMARY KEY`). Names and emails can
  change; an id never does.
- **Lookup tables use the code itself as the key**: `roles.code = 'admin'`,
  `round_statuses.code = 'raising'`. This is a *natural key*. Data stays readable
  (`role = 'admin'` instead of `role_id = 3`), and CHECKs can be written in plain
  words. Regions and cities use ids because their names are long and come in two
  languages.
- **Composite primary key:** `watchlist (user_id, company_id)`, so the same company
  cannot be saved twice.
- **Composite UNIQUE keys**:
  - `funding_rounds (company_id, round_number)`: no two "round 2" for one company.
  - `users (id, role)` and `payments (id, status)`: targets for the composite
    foreign keys below.

## 5. Constraints, and the composite-foreign-key technique

**CHECK constraints (examples):**

| Table | Rule |
|---|---|
| `users` | email lower-case and well-formed; phone `+77XXXXXXXXX`; 18+ on the sign-up day; cannot refer themselves |
| `companies` | tagline 10–80 characters; description ≥ 50; founded ≥ 1990 and not in the future |
| `funding_rounds` | goal ≥ ₸1,000,000; valuation > goal; **goal ÷ valuation between 1% and 49%** (founders keep control); minimum ≤ goal; closes after it opens |
| `funding_rounds` | status is `under_review` **exactly when** nobody has reviewed it yet; reviewer and review time are filled together |
| `payments` | `paid_at` is filled **exactly when** status is `success`; reference looks like `PAY-12345678`; fee rate between 0 and 1 |
| `certificates` | number looks like `ORT-2026-000123` |

**Enforcing roles with foreign keys.** A plain foreign key `owner_id → users(id)`
only proves the user exists, not that it is a business account. We enforce the role
with ordinary DDL, no trigger needed:

```sql
-- users:      UNIQUE (id, role)
-- companies:
owner_id    INTEGER NOT NULL,
owner_role  TEXT    NOT NULL DEFAULT 'business' CHECK (owner_role = 'business'),
FOREIGN KEY (owner_id, owner_role) REFERENCES users (id, role)
```

The foreign key says "this (user, role) pair must exist in `users`". The CHECK says
"the role must be business". Together, an investor can never own a company. The same
technique is used four more times:

| Where | Guarantees |
|---|---|
| `investments (investor_id, investor_role)` | only investors invest |
| `watchlist (user_id, user_role)` | only investors keep a watchlist |
| `funding_rounds (reviewed_by, reviewer_role)` | only admins review rounds |
| `certificates (payment_id, payment_status)` → `payments (id, status)` | a certificate can only point to a **successful** payment |

**What happens on delete.** Rows with money attached are never deleted: the default
`NO ACTION` refuses to delete a user who has a company, investments or payments.
Users are deactivated with `is_active = false` instead (the admin panel has a button
for it). Only data that means nothing on its own is removed automatically:
`watchlist` rows (`ON DELETE CASCADE`), a round's history if the round is deleted,
and `referred_by` becomes `NULL` if the referrer is deleted.

## 6. Indexes

PostgreSQL indexes primary keys and UNIQUE constraints automatically, but **not
foreign keys**. File: `database/schema/02_indexes.sql`.

- **Foreign keys used in joins:** `investments(investor_id)`, `investments(round_id)`,
  `payments(investment_id)`, `companies(city_id)`, `companies(industry)`, and the other
  foreign keys.
- **Filters:** `funding_rounds(status)`, `users(role)`, `users(last_name, first_name)`.
- **Partial index:** `payments(paid_at) WHERE status = 'success'`. Revenue reports only
  read successful payments, so the index holds only those rows.
- **Partial UNIQUE indexes, i.e. business rules a normal constraint can't express:**
  - `rounds_one_open_per_company`: one round per company `WHERE status IN ('under_review', 'raising')`.
    Finished rounds don't count, so a company can have many rounds but only one open at a time.
  - `payments_one_success_per_investment`: one payment per investment `WHERE status = 'success'`.
    Any number of failed attempts are allowed, but an investment is paid only once.

**Measured effect** (sample data, `EXPLAIN ANALYZE`):

```sql
EXPLAIN ANALYZE SELECT * FROM investments WHERE investor_id = 500;
--  with investments_investor:  Bitmap Index Scan …  Execution Time: 0.06 ms
--  without it:                 Seq Scan on investments … Execution Time: 1.17 ms  (~19× slower)
```

## 7. Views

File: `database/schema/03_views.sql`. Every calculated number is defined once, here.

| View | One row per | Calculates |
|---|---|---|
| `paid_investments` | investment with a successful payment | fee in tenge, net amount for the business, equity %, certificate number |
| `round_progress` | funding round | raised, remaining, investor count, % funded, equity offered, and `display_status` (a raising round past its deadline shows as closed) |
| `company_cards` | company with a public round | the company with its **latest** public round (correlated subquery), city and region names |
| `platform_revenue` | month | payments, money invested, ORTAQ's fee revenue |

## 8. Triggers

**Rule of the project:** constraints first. Triggers only for rules that compare rows
in **different tables**, which a CHECK cannot do. Because the rules live in the
database, they hold even when someone bypasses the app and writes SQL directly.
File: `database/schema/04_triggers.sql`.

| # | Trigger | When | What it does |
|---|---|---|---|
| T1 | `trg_investments_validate` | BEFORE INSERT on `investments` | Refuses the investment unless the round is `raising`, the date is inside the round, and the amount is ≥ minimum (or exactly the last remaining amount) and ≤ what is left |
| T2 | `trg_payments_check_capacity` | BEFORE a payment becomes `success` | Locks the round row (`SELECT … FOR UPDATE`), so two simultaneous payments are checked one after the other; refuses a payment that would raise more than the goal |
| T3 | `trg_payments_mark_round_funded` | AFTER a payment becomes `success` | Sets the round to `funded` when successful payments reach the goal |
| T4 | `trg_payments_issue_certificate` | AFTER a payment becomes `success` | Inserts the certificate (`ORT-<year>-<payment id>`) |
| T5 | `trg_rounds_log_status` | AFTER INSERT or status change on `funding_rounds` | Writes old → new status into `round_status_history`, with the time of the event that caused it |

T4 combined with the composite foreign key on `certificates` gives a two-way
guarantee: **no certificate without a successful payment, and no successful payment
without a certificate.**

**What triggers cannot do:** they fire when data changes, not when time passes. A
raising round whose deadline passed does not close by itself. Queries treat it as
closed (`display_status` in `round_progress`), and the admin panel has a "Close
expired rounds" button that runs one `UPDATE`.

## 9. Sample data

File: `database/data/02_sample_data.sql` (~11 MB), written by
`database/generator/generate.js` (`npm run db:generate`).

- **Two years of platform history** (January 2025 – December 2026): 1,500 investors and
  1,100 business owners generated separately, 1,100 companies (12 hand-written + 1,088
  generated), about 1,400 rounds, 28,800 investments and 30,700 payment attempts.
- **Realistic Kazakh data:**
  - Kazakh and Russian names with patronymics, real cities and regions (bigger cities have more users).
  - `+7 7XX` phone numbers from real operators, plus common email domains (gmail.com, mail.ru, mail.kz).
  - Kaspi as the most used payment method; failed and retried payments; referrals.
  - Some rounds rejected, some waiting for review, successful companies raising a second or third round.
  - Sign-ups growing over time.
- **Every row passes through the triggers.** Rounds, investments and payments are
  written as events in time order (create round → approve → investments and payments →
  close). So the database itself validated every investment, marked rounds funded,
  issued all 27,377 certificates and wrote the status history.
- **Reproducible:** the generator uses a fixed random seed, so it always produces the
  same file.
- **Performance lesson:** the first version took **9.5 minutes** to load. The tables
  start empty, so PostgreSQL planned the trigger queries as if the tables were tiny
  and kept scanning them in full. Adding `ANALYZE` (refresh table statistics) every 40
  companies brought the load down to **about 15 seconds**.
- **Demo accounts:** every password is `demo12345`.

| Account | Email |
|---|---|
| Admins (the team) | `anushervon@ortaq.kz`, `alikhan@ortaq.kz`, `alexey@ortaq.kz` |
| Investor | `investor@ortaq.demo` |
| Business (owns Bilim Lab) | `business@ortaq.demo` |

## 10. Queries by course topic

All admin-panel queries are in `database/queries/admin_queries.sql`. The server reads
that file and runs exactly that text (`server/lib/queries.js`). The **SQL insights**
page in the admin panel shows each query next to its live result.

| Topic | Where to find it |
|---|---|
| DDL: CREATE / ALTER / DROP | `01_tables.sql`, `02_indexes.sql`, `03_views.sql` |
| PRIMARY KEY, FOREIGN KEY, CONSTRAINTS | `01_tables.sql`: composite keys, composite FKs, CHECKs |
| INSERT / UPDATE / DELETE | sample data; `approve_round`, `reject_round`, `close_expired_rounds`, `set_user_active`; watchlist add/remove in the app |
| SELECT with conditions | `rounds_list`, `users_list` (optional filters: `$1 IS NULL OR …`, `ILIKE`) |
| Aggregate functions | `kpis` (COUNT, SUM, AVG, COUNT DISTINCT), `platform_revenue` |
| DISTINCT, ORDER BY, LIMIT/OFFSET | `top_investors`; paging in `rounds_list`, `users_list`, `companies_list`; the marketplace |
| GROUP BY, HAVING | `revenue_by_industry`, `top_investors` (`HAVING COUNT(DISTINCT …) >= 5`) |
| INNER JOIN | `revenue_by_industry`, `live_investments` (5 tables) |
| OUTER JOIN | `invested_by_region`, `regions_coverage`, `rounds_by_status` (rows with 0 still appear) |
| SELF JOIN | `user_detail` and `referral_leaders` (users ↔ users); `round_growth` (round 1 ↔ round 2) |
| UNION / INTERSECT / EXCEPT (MINUS) | `recent_activity`, `food_and_tech_investors`, `watched_never_invested` |
| Subqueries | `companies_above_average` (in HAVING and FROM), `live_investments` (correlated), `company_cards` view (correlated), `sleeping_investors` (NOT EXISTS) |

## 11. How to check it yourself (psql)

```sql
-- 1. An investor cannot own a company (composite foreign key)
INSERT INTO companies (owner_id, name, industry, city_id, tagline, description)
SELECT id, 'Test', 'food', 1, 'A tagline long enough', repeat('x', 60)
FROM users WHERE email = 'investor@ortaq.demo';
--  ERROR: violates foreign key constraint "companies_owner_is_business"

-- 2. Below the minimum investment (trigger T1)
INSERT INTO investments (investor_id, round_id, amount)
SELECT u.id, cc.round_id, 100
FROM users u, company_cards cc
WHERE u.email = 'investor@ortaq.demo' AND cc.name = 'Bilim Lab';
--  ERROR: The minimum investment in this round is 25,000 tenge.

-- 3. The history of a round, written by trigger T5
SELECT h.old_status, h.new_status, h.changed_at
FROM round_status_history h
JOIN company_cards cc ON cc.round_id = h.round_id
WHERE cc.name = 'Arna Logistics'
ORDER BY h.changed_at;

-- 4. ORTAQ's revenue per month (view)
SELECT * FROM platform_revenue ORDER BY month;
```

## 12. Known limits

- Payments are simulated: the payment page plays the role of the bank.
- Certificates are demo PDFs, not legal documents.
- Times are Kazakhstan time (`Asia/Almaty`, UTC+5). The server sets this for every
  connection.
