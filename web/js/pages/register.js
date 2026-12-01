// =====================================================================
// pages/register.js — sign up in two steps: choose a role, then fill in details
// =====================================================================

function initRegisterPage() {
  const form = document.getElementById('register-form');
  const notice = document.getElementById('register-notice');
  const inputs = {
    firstName: document.getElementById('first-name'),
    lastName: document.getElementById('last-name'),
    middleName: document.getElementById('middle-name'),
    city: document.getElementById('city-id'),
    email: document.getElementById('email'),
    phone: document.getElementById('phone'),
    birthDate: document.getElementById('birth-date'),
    password: document.getElementById('password'),
    passwordRepeat: document.getElementById('password-repeat'),
    terms: document.getElementById('terms'),
  };

  const stepRole = document.getElementById('step-role');
  const stepDetails = document.getElementById('step-details');
  document.getElementById('login-link').href = `login.html${location.search}`;

  // Step 1 → step 2. The role must be chosen before the details form appears.
  function showStep(step) {
    stepRole.classList.toggle('hidden', step !== 1);
    stepDetails.classList.toggle('hidden', step !== 2);
  }

  function selectedRole() {
    const checked = form.querySelector('input[name="role"]:checked');
    return checked ? checked.value : '';
  }

  document.getElementById('role-next').addEventListener('click', () => {
    if (selectedRole() === '') {
      document.getElementById('role-error').textContent = t('register.errorRole');
      return;
    }
    document.getElementById('role-error').textContent = '';
    showStep(2);
    inputs.firstName.focus();
  });
  document.getElementById('role-back').addEventListener('click', () => showStep(1));

  fillCitySelect(inputs.city, 'form.cityNone');
  document.addEventListener('languagechange', () => fillCitySelect(inputs.city, 'form.cityNone'));

  // Coming from "Start investing" (register.html?role=investor): skip step 1
  const roleFromLink = getParam('role');
  if (roleFromLink === 'investor' || roleFromLink === 'business') {
    form.querySelector(`input[name="role"][value="${roleFromLink}"]`).checked = true;
    showStep(2);
  }

  // Returns true when every field is correct
  function validateRegisterForm() {
    clearFieldErrors(form);
    let ok = true;
    const fail = (input, key) => { setFieldError(input, t(key)); ok = false; };

    // Required fields: spaces only count as empty, so trim() first
    for (const input of [inputs.firstName, inputs.lastName]) {
      if (input.value.trim() === '') fail(input, 'form.errorNameEmpty');
      else if (input.value.trim().length < 2) fail(input, 'form.errorNameShort');
    }
    if (inputs.middleName.value.trim().length === 1) fail(inputs.middleName, 'form.errorNameShort');

    if (inputs.email.value.trim() === '') fail(inputs.email, 'form.errorEmailEmpty');
    else if (!EMAIL_PATTERN.test(inputs.email.value.trim())) fail(inputs.email, 'form.errorEmail');

    if (inputs.phone.value.trim() === '') fail(inputs.phone, 'form.errorPhoneEmpty');
    else if (!PHONE_PATTERN.test(cleanPhone(inputs.phone.value))) fail(inputs.phone, 'form.errorPhone');

    // Topic check: 18+
    if (inputs.birthDate.value === '') fail(inputs.birthDate, 'form.errorBirthEmpty');
    else if (new Date(inputs.birthDate.value) > new Date()) fail(inputs.birthDate, 'form.errorBirthFuture');
    else if (ageFrom(inputs.birthDate.value) < 18) fail(inputs.birthDate, 'form.errorAge');

    if (inputs.password.value.length < 8) fail(inputs.password, 'form.errorPassword');
    if (inputs.passwordRepeat.value !== inputs.password.value || inputs.passwordRepeat.value === '') {
      fail(inputs.passwordRepeat, 'form.errorPasswordMatch');
    }

    if (!inputs.terms.checked) fail(inputs.terms, 'form.errorTerms');
    return ok;
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();   // stop the browser from reloading the page
    showNotice(notice, '');

    if (!validateRegisterForm()) {
      focusFirstError(form);
      return;
    }

    const role = selectedRole();
    const button = document.getElementById('register-btn');
    button.disabled = true;
    try {
      const data = await api('/api/auth/register', {
        method: 'POST',
        body: {
          role,
          first_name: inputs.firstName.value.trim(),
          last_name: inputs.lastName.value.trim(),
          middle_name: inputs.middleName.value.trim(),
          city_id: inputs.city.value || null,
          email: inputs.email.value.trim(),
          phone: cleanPhone(inputs.phone.value),
          birth_date: inputs.birthDate.value,
          password: inputs.password.value,
        },
      });
      saveSession(data.token, data.user);
      form.reset();
      showNotice(notice, t('register.success'), 'success');
      // Give the visitor a moment to read the message, then continue
      const home = role === 'business' ? 'listing-new.html' : 'marketplace.html';
      setTimeout(() => { location.href = nextPage(home); }, 1500);
    } catch (err) {
      showNotice(notice, err.message, 'error');
      showServerFieldErrors(form, err.fields);
      button.disabled = false;
    }
  });
}

document.addEventListener('DOMContentLoaded', initRegisterPage);
