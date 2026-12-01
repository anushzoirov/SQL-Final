// =====================================================================
// lib/db-errors.js — turns database errors into messages for the user.
//
// When a constraint or trigger refuses a change, PostgreSQL returns an
// error with a code (SQLSTATE) and the constraint's name. This file maps
// the ones a user can cause to a clear message and HTTP status.
// =====================================================================

// Constraint name → [form field (or null), message]
const CONSTRAINTS = {
  users_email_unique: ['email', 'An account with this email already exists.'],
  users_phone_unique: ['phone', 'An account with this phone number already exists.'],
  users_phone_format: ['phone', 'Enter a Kazakhstan mobile number like +7 701 234 56 78.'],
  users_email_format: ['email', 'Enter an email like name@mail.kz.'],
  users_adult: ['birth_date', 'You must be at least 18 years old.'],
  companies_one_per_owner: [null, 'Your account already has a company.'],
  rounds_one_open_per_company: [null, 'You already have a round that is open or waiting for review.'],
  rounds_equity_1_to_49: ['valuation', 'Equity offered must be between 1% and 49%.'],
  rounds_valuation_above_goal: ['valuation', 'Valuation must be higher than the goal.'],
  rounds_min_within_goal: ['min_investment', 'Minimum investment must be between ₸1,000 and the goal.'],
  watchlist_pkey: [null, 'This company is already in your watchlist.'],
};

function friendlyDbError(err) {
  // P0001 = RAISE EXCEPTION in our triggers: the message is written for users
  if (err.code === 'P0001') return { status: 400, body: { error: err.message } };

  const known = CONSTRAINTS[err.constraint];
  if (known) {
    const [field, message] = known;
    return { status: 409, body: field ? { error: 'Check the form.', fields: { [field]: message } } : { error: message } };
  }
  if (err.code === '23503') return { status: 400, body: { error: 'One of the chosen values does not exist.' } };   // foreign key
  if (err.code === '23514') return { status: 400, body: { error: 'Some values are not allowed. Check the form.' } };  // CHECK
  if (err.code === '23505') return { status: 409, body: { error: 'This already exists.' } };                        // UNIQUE
  return null;
}

module.exports = { friendlyDbError };
