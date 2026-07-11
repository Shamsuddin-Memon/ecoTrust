/**
 * Email delivery via nodemailer.
 *
 * Transport selection (first that works):
 *   1. Real SMTP  - when SMTP_HOST / SMTP_USER / SMTP_PASS are set
 *                   (e.g. Brevo, Gmail app-password, Mailtrap, SendGrid).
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

const FROM = process.env.MAIL_FROM || 'EcoTrust <no-reply@ecotrust.pk>';
let transporterPromise = null;
let mode = 'console';

async function buildTransporter() {
  if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
    mode = 'smtp';
    const port = Number(process.env.SMTP_PORT || 587);
    return nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465, // 465 = implicit TLS, otherwise STARTTLS
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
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

function htmlWrap(subject, body) {
  const safe = body.replace(/(https?:\/\/[^\s]+)/g, '<a href="$1">$1</a>').replace(/\n/g, '<br>');
  return `<div style="font-family:Segoe UI,Arial,sans-serif;max-width:520px;margin:auto">
    <div style="background:linear-gradient(135deg,#14532d,#22c55e);color:#fff;padding:20px 24px;border-radius:12px 12px 0 0">
      <h2 style="margin:0">🌳 EcoTrust</h2></div>
    <div style="border:1px solid #e5e7eb;border-top:none;padding:24px;border-radius:0 0 12px 12px">
      <h3 style="margin-top:0">${subject}</h3><p style="color:#374151;line-height:1.6">${safe}</p>
    </div></div>`;
}

async function sendMail(to, subject, body) {
  const transporter = await getTransporter();
  if (!transporter) {
    console.log('--- EMAIL (console fallback) ------------------------------');
    console.log(`To: ${to}\nSubject: ${subject}\n${body}`);
    console.log('----------------------------------------------------------');
    return { messageId: null, previewUrl: null };
  }
  try {
    const info = await transporter.sendMail({ from: FROM, to, subject, text: body, html: htmlWrap(subject, body) });
    const previewUrl = nodemailer.getTestMessageUrl(info) || null;
    console.log(`[mailer:${mode}] sent "${subject}" to ${to}`
      + (previewUrl ? ` | preview: ${previewUrl}` : ''));
    return { messageId: info.messageId, previewUrl };
  } catch (err) {
    console.error('[mailer] send failed:', err.message);
    return { messageId: null, previewUrl: null };
  }
}

module.exports = { sendMail };
