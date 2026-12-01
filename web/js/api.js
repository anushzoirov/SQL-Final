// =====================================================================
// api.js — talking to the server and remembering who is logged in
// Every request to the backend goes through api(). The login token is
// kept in localStorage and sent in the Authorization header.
// =====================================================================

// Where the server lives:
// - opened from the server itself (localhost:3000)   → same address, so ""
// - opened from a file or VS Code Live Server (5500) → the local server
const IS_LIVE_SERVER = location.port === '5500' || location.port === '5501';
const API_BASE = location.protocol === 'file:' || IS_LIVE_SERVER ? 'http://localhost:3000' : '';

const TOKEN_KEY = 'ortaq-token';
const USER_KEY = 'ortaq-user';

function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

function getUser() {
  const saved = localStorage.getItem(USER_KEY);
  return saved ? JSON.parse(saved) : null;
}

function saveSession(token, user) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

// An error from the server. `fields` holds per-field messages from form checks.
class ApiError extends Error {
  constructor(message, status, fields) {
    super(message);
    this.status = status;
    this.fields = fields || {};
  }
}

// Send a request to the server and return the JSON answer.
// Example: const data = await api('/api/companies');
async function api(path, options = {}) {
  const headers = { 'Content-Type': 'application/json' };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  let response;
  try {
    response = await fetch(API_BASE + path, {
      method: options.method || 'GET',
      headers,
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    // fetch only throws when the server cannot be reached at all
    throw new ApiError(t('error.network'), 0);
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    // Token expired or invalid: forget it so the header shows "Log in" again
    if (response.status === 401) clearSession();
    throw new ApiError(data.error || t('error.generic'), response.status, data.fields);
  }
  return data;
}
// Download a file (the PDF certificate) that needs the login token.
async function downloadFile(path, fileName) {
  const response = await fetch(API_BASE + path, {
    headers: { Authorization: `Bearer ${getToken()}` },
  });
  if (!response.ok) throw new ApiError(t('error.generic'), response.status);

  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
