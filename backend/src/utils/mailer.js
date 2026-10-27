/**
 * Email delivery via nodemailer.
 *
 * Transport selection (first that works):
 *   1. Real SMTP  - when SMTP_HOST/SMTP_USER/SMTP_PASS (or the EMAIL_HOST/
 *                   EMAIL_USER/EMAIL_PASS aliases) are set, e.g. Gmail with an
 *                   App Password, Brevo, Mailtrap, SendGrid.
 *   2. Ethereal   - nodemailer's built-in test service. NO registration:
 *                   an account is provisioned automatically at runtime and
 *                   every sent email gets a preview URL you can open in a
 *                   browser. Ideal for the demo.
 *   3. Console    - if there is no network, the email is logged instead.
 *
 * sendMail() returns { messageId, previewUrl } so callers can surface the
 * Ethereal preview link during the demo.
 */
const nodemailer = require('nodemailer');

const SMTP_HOST = process.env.SMTP_HOST || process.env.EMAIL_HOST || '';
const SMTP_PORT = Number(process.env.SMTP_PORT || process.env.EMAIL_PORT || 587);
const SMTP_USER = process.env.SMTP_USER || process.env.EMAIL_USER || '';
// Gmail shows App Passwords as "xxxx xxxx xxxx xxxx" - the spaces are not part of the secret
const RAW_PASS = process.env.SMTP_PASS || process.env.EMAIL_PASS || '';
const SMTP_PASS = /gmail/i.test(SMTP_HOST) ? RAW_PASS.replace(/\s+/g, '') : RAW_PASS;
const FROM = process.env.MAIL_FROM || (SMTP_USER ? `EcoTrust <${SMTP_USER}>` : 'EcoTrust <no-reply@ecotrust.pk>');

let transporterPromise = null;
let mode = 'console';
const stats = { sent: 0, failed: 0, lastError: null, lastSentAt: null };

async function buildTransporter() {
  if (SMTP_HOST && SMTP_USER && SMTP_PASS) {
    mode = 'smtp';
    console.log(`[mailer] Using SMTP ${SMTP_HOST}:${SMTP_PORT} as ${SMTP_USER}`);
    return nodemailer.createTransport({
      host: SMTP_HOST,
      port: SMTP_PORT,
      secure: SMTP_PORT === 465, // 465 = implicit TLS, otherwise STARTTLS
      auth: { user: SMTP_USER, pass: SMTP_PASS },
      connectionTimeout: 15000,
      greetingTimeout: 15000,
      socketTimeout: 20000,
    });
  }
  try {
    const test = await nodemailer.createTestAccount(); // no registration required
    mode = 'ethereal';
    console.log('[mailer] Using Ethereal test SMTP (no registration).');
    console.log(`[mailer]   inbox login: ${test.user} / ${test.pass} at https://ethereal.email`);
    return nodemailer.createTransport({
      host: test.smtp.host, port: test.smtp.port, secure: test.smtp.secure,
      auth: { user: test.user, pass: test.pass },
    });
  } catch (err) {
    console.warn('[mailer] Could not reach Ethereal, falling back to console:', err.message);
    mode = 'console';
    return null;
  }
}

function getTransporter() {
  if (!transporterPromise) transporterPromise = buildTransporter();
  return transporterPromise;
}

function escapeHtml(s = '') {
  return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

function htmlWrap(subject, body) {
  const safe = escapeHtml(body)
    .replace(/(https?:\/\/[^\s]+)/g, '<a href="$1" style="color:#15803d">$1</a>')
    .replace(/\n/g, '<br>');
  return `<div style="font-family:Segoe UI,Arial,sans-serif;max-width:560px;margin:auto;background:#f8faf8;padding:24px">
    <div style="background:linear-gradient(135deg,#14532d,#22c55e);color:#fff;padding:22px 26px;border-radius:14px 14px 0 0">
      <h2 style="margin:0;font-size:20px">&#127795; EcoTrust</h2>
      <div style="opacity:.85;font-size:12px;margin-top:4px">Carbon Footprint Optimizer</div></div>
    <div style="background:#fff;border:1px solid #e5e7eb;border-top:none;padding:26px;border-radius:0 0 14px 14px">
      <h3 style="margin-top:0;color:#14532d">${escapeHtml(subject)}</h3>
      <p style="color:#374151;line-height:1.65;font-size:15px">${safe}</p>
      <p style="color:#9ca3af;font-size:12px;margin-top:28px">You receive this email because of your EcoTrust notification preferences. You can change them under My Account.</p>
    </div></div>`;
}

async function sendMail(to, subject, body) {
  const transporter = await getTransporter();
  if (!transporter) {
    console.log('--- EMAIL (console fallback) ------------------------------');
    console.log(`To: ${to}\nSubject: ${subject}\n${body}`);
    console.log('----------------------------------------------------------');
    return { messageId: null, previewUrl: null, mode };
  }
  try {
    const info = await transporter.sendMail({ from: FROM, to, subject, text: body, html: htmlWrap(subject, body) });
    const previewUrl = nodemailer.getTestMessageUrl(info) || null;
    stats.sent += 1; stats.lastSentAt = new Date();
    console.log(`[mailer:${mode}] sent "${subject}" to ${to}` + (previewUrl ? ` | preview: ${previewUrl}` : ''));
    return { messageId: info.messageId, previewUrl, mode };
  } catch (err) {
    stats.failed += 1; stats.lastError = err.message;
    console.error('[mailer] send failed:', err.message);
    return { messageId: null, previewUrl: null, mode, error: err.message };
  }
}

function mailerStatus() {
  return {
    mode: transporterPromise ? mode : (SMTP_HOST ? 'smtp' : 'ethereal'),
    host: SMTP_HOST || 'ethereal.email',
    from: FROM,
    ...stats,
  };
}

module.exports = { sendMail, mailerStatus };
