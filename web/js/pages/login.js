// =====================================================================
// pages/login.js — log in
// =====================================================================

function initLoginPage() {
  const form = document.getElementById('login-form');
  const emailInput = document.getElementById('email');
  const passwordInput = document.getElementById('password');
  const notice = document.getElementById('login-notice');

  // Keep the "come back to" page when switching to registration
  document.getElementById('register-link').href = `register.html${location.search}`;

  function validateLoginForm() {
    clearFieldErrors(form);
    let ok = true;
    if (emailInput.value.trim() === '') {
      setFieldError(emailInput, t('form.errorEmailEmpty'));
      ok = false;
    } else if (!EMAIL_PATTERN.test(emailInput.value.trim())) {
      setFieldError(emailInput, t('form.errorEmail'));
      ok = false;
    }
    if (passwordInput.value === '') {
      setFieldError(passwordInput, t('form.errorPasswordEmpty'));
      ok = false;
    }
    return ok;
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    showNotice(notice, '');
    if (!validateLoginForm()) {
      focusFirstError(form);
      return;
    }

    const button = document.getElementById('login-btn');
    button.disabled = true;
    try {
      const data = await api('/api/auth/login', {
        method: 'POST',
        body: { email: emailInput.value.trim(), password: passwordInput.value },
      });
      saveSession(data.token, data.user);
      const home = { business: 'dashboard.html', admin: 'admin/index.html' }[data.user.role] || 'marketplace.html';
      location.href = nextPage(home);
    } catch (err) {
      showNotice(notice, err.message, 'error');
      button.disabled = false;
    }
  });
}

document.addEventListener('DOMContentLoaded', initLoginPage);
