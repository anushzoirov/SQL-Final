// =====================================================================
// pages/payment.js — the demo bank: confirm or cancel a payment
// =====================================================================

// =====================================================================
// 7. Payment page — the demo bank. "Pay" confirms the payment on the
//     server, which marks the investment as paid and issues a certificate.
// =====================================================================

function initPaymentPage() {
  let investment = null;   // the payment with its investment and company
  const ref = getParam('ref');
  const notice = document.getElementById('pay-notice');
  const payBtn = document.getElementById('pay-btn');
  const cancelBtn = document.getElementById('cancel-btn');

  function fillPayment() {
    document.getElementById('pay-company').textContent = investment.company_name;
    document.getElementById('pay-share').textContent = percent(investment.equity_pct, 4);
    document.getElementById('pay-ref').textContent = investment.reference;
    document.getElementById('pay-amount').textContent = moneyFull(investment.amount);
    payBtn.textContent = t('pay.pay').replace('{amount}', moneyFull(investment.amount));
  }

  function showDone(success, certificateNo, investmentId) {
    document.getElementById('pay-card').classList.add('hidden');
    document.getElementById('pay-done').classList.remove('hidden');
    document.getElementById('done-title').textContent = t(success ? 'pay.successTitle' : 'pay.failTitle');
    document.getElementById('done-text').textContent = success
      ? t('pay.successText').replace('{company}', investment.company_name).replace('{cert}', certificateNo)
      : t('pay.failText');

    const actions = document.getElementById('done-actions');
    actions.replaceChildren();
    if (success) {
      const download = el('button', 'btn btn-primary', t('portfolio.download'));
      download.type = 'button';
      download.addEventListener('click', () => {
        downloadFile(`/api/investments/${investmentId}/certificate`, `ORTAQ-certificate-${certificateNo}.pdf`)
          .catch((err) => showNotice(notice, err.message, 'error'));
      });
      const portfolio = el('a', 'btn btn-outline', t('pay.toPortfolio'));
      portfolio.href = 'portfolio.html';
      actions.append(download, portfolio);
    } else {
      const back = el('a', 'btn btn-outline', t('pay.backToCompany'));
      back.href = `company.html?id=${investment.company_id}`;
      actions.append(back);
    }
  }

  async function confirmPayment(success) {
    payBtn.disabled = true;
    cancelBtn.disabled = true;
    try {
      const result = await api(`/api/payments/${encodeURIComponent(ref)}/confirm`, { method: 'POST', body: { success } });
      showDone(result.status === 'paid', result.certificate_no, result.investment_id);
    } catch (err) {
      showNotice(notice, err.message, 'error');
      payBtn.disabled = false;
      cancelBtn.disabled = false;
    }
  }

  async function load() {
    if (!requireUser('investor')) return;
    try {
      investment = (await api(`/api/payments/${encodeURIComponent(ref)}`)).payment;
    } catch (err) {
      showNotice(notice, err.message, 'error');
      return;
    }
    if (investment.status !== 'pending') {
      showNotice(notice, t('pay.alreadyDone'), '');
      return;
    }
    fillPayment();
    document.getElementById('pay-card').classList.remove('hidden');
    payBtn.addEventListener('click', () => confirmPayment(true));
    cancelBtn.addEventListener('click', () => confirmPayment(false));
  }

  document.addEventListener('languagechange', () => {
    if (investment) fillPayment();
  });

  load();
}

document.addEventListener('DOMContentLoaded', initPaymentPage);
