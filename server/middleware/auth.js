// =====================================================================
// middleware/auth.js — login tokens (JWT) and route protection
// =====================================================================

const jwt = require('jsonwebtoken');

const SECRET = process.env.JWT_SECRET;
if (!SECRET) {
  console.error('JWT_SECRET is not set. Add it to server/.env');
  process.exit(1);
}

// A token that proves who the user is. Valid for 7 days.
function createToken(user) {
  return jwt.sign({ id: user.id, role: user.role }, SECRET, { expiresIn: '7d' });
}

// Lets the request through only if it carries a valid token.
// Optionally also checks the role ('investor', 'business' or 'admin').
function requireAuth(role) {
  return (req, res, next) => {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) return res.status(401).json({ error: 'Please log in first.' });

    try {
      req.user = jwt.verify(token, SECRET);
    } catch {
      return res.status(401).json({ error: 'Your session has expired. Please log in again.' });
    }

    if (role && req.user.role !== role) {
      return res.status(403).json({ error: `This action is only for ${role} accounts.` });
    }
    next();
  };
}

module.exports = {
  createToken,
  requireAuth,
  investorOnly: requireAuth('investor'),
  businessOnly: requireAuth('business'),
  adminOnly: requireAuth('admin'),
};
