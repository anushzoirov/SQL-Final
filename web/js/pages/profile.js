// =====================================================================
// pages/profile.js — edit personal details, password and (business) listing text
// =====================================================================

// =====================================================================
// 9. Profile page — opened by clicking your name in the header.
// Everyone edits their personal information and password; a business
// also edits the description of its listing.
// =====================================================================

function initProfilePage() {
  const user = requireUser();
  if (!user) return;
  const byId = (id) => document.getElementById(id);
  const meForm = byId('me-form');
  const companyForm = byId('company-form');
  const passwordForm = byId('password-form');

  // Sends a form to the server and shows field errors or a success message
  async function save(form, noticeBox, path, body, onDone) {
    clearFieldErrors(form);
    showNotice(noticeBox, '');
    try {
      const data = await api(path, { method: 'PUT', body });
      showNotice(noticeBox, t('profile.saved'), 'success');
      if (onDone) onDone(data);
    } catch (err) {
      showNotice(noticeBox, err.message, 'error');
      showServerFieldErrors(form, err.fields);
      focusFirstError(form);
    }
  }

  let myCompany = null;   // kept so fields not on this form (industry, founded) are sent back unchanged

  function fillMe(me) {
    byId('first-name').value = me.first_name;
    byId('last-name').value = me.last_name;
    byId('middle-name').value = me.middle_name || '';
    byId('city-id').value = me.city_id || '';
    byId('email').value = me.email;
    byId('phone').value = me.phone;
    byId('birth-date').value = me.birth_date ? me.birth_date.slice(0, 10) : '';
    byId('profile-role').textContent = t({ business: 'profile.roleBusiness', admin: 'profile.roleAdmin' }[me.role] || 'profile.roleInvestor');
  }

  function fillCompany(company) {
    myCompany = company;
    for (const key of ['name', 'employees', 'tagline', 'description']) {
      byId(key).value = company[key] || '';
    }
    byId('company-city').value = company.city_id;
  }

  meForm.addEventListener('submit', (event) => {
    event.preventDefault();
    clearFieldErrors(meForm);
    // The same checks as registration, before asking the server
    let ok = true;
    if (byId('first-name').value.trim().length < 2) { setFieldError(byId('first-name'), t('form.errorNameShort')); ok = false; }
    if (byId('last-name').value.trim().length < 2) { setFieldError(byId('last-name'), t('form.errorNameShort')); ok = false; }
    if (!PHONE_PATTERN.test(cleanPhone(byId('phone').value))) { setFieldError(byId('phone'), t('form.errorPhone')); ok = false; }
    if (byId('birth-date').value === '' || ageFrom(byId('birth-date').value) < 18) { setFieldError(byId('birth-date'), t('form.errorAge')); ok = false; }
    if (!ok) return focusFirstError(meForm);

    save(meForm, byId('me-notice'), '/api/auth/me', {
      first_name: byId('first-name').value.trim(),
      last_name: byId('last-name').value.trim(),
      middle_name: byId('middle-name').value.trim(),
      phone: cleanPhone(byId('phone').value),
      birth_date: byId('birth-date').value,
      city_id: byId('city-id').value || null,
    }, (data) => {
      saveSession(getToken(), data.user);   // the new name appears in the header
      renderAccount();
    });
  });

  companyForm.addEventListener('submit', (event) => {
    event.preventDefault();
    save(companyForm, byId('company-notice'), '/api/companies/mine', {
      name: byId('name').value.trim(),
      industry: myCompany.industry,
      founded_year: myCompany.founded_year,
      city_id: byId('company-city').value,
      employees: byId('employees').value || null,
      tagline: byId('tagline').value.trim(),
      description: byId('description').value.trim(),
    });
  });

  passwordForm.addEventListener('submit', (event) => {
    event.preventDefault();
    clearFieldErrors(passwordForm);
    if (byId('new-password').value.length < 8) {
      setFieldError(byId('new-password'), t('form.errorPassword'));
      return;
    }
    save(passwordForm, byId('password-notice'), '/api/auth/password', {
      current_password: byId('current-password').value,
      new_password: byId('new-password').value,
    }, () => passwordForm.reset());
  });

  // On phones the header has no room for "Log out", so it is here too
  byId('logout-btn').addEventListener('click', () => {
    clearSession();
    location.href = 'index.html';
  });

  async function load() {
    try {
      await Promise.all([fillCitySelect(byId('city-id'), 'form.cityNone'), fillCitySelect(byId('company-city'))]);
      fillMe((await api('/api/auth/me')).user);
      if (user.role === 'business') {
        const { company } = await api('/api/dashboard');
        if (company) {
          fillCompany(company);
          companyForm.classList.remove('hidden');
        }
      }
      byId('profile').classList.remove('hidden');
    } catch (err) {
      showNotice(byId('profile-notice'), err.message, 'error');
    }
  }

  load();
}

document.addEventListener('DOMContentLoaded', initProfilePage);
