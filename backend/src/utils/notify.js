const Notification = require('../models/Notification');
const User = require('../models/User');
const Donation = require('../models/Donation');
const { sendMail } = require('./mailer');

const CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:5173';

// notification type -> preference category
const CATEGORY = {
  info: 'updates',
  success: 'approvals',
  approval: 'approvals',
  warning: 'alerts',
  fraud: 'alerts',
  milestone: 'milestones',
};

// Send the email copy when the recipient's preferences allow it (multi-channel delivery).
async function deliverEmail(notification) {
  try {
    const user = await User.findById(notification.user).select('email name notificationPrefs');
    if (!user || !user.email) return false;
    const prefs = user.notificationPrefs || {};
    if (prefs.email === false) return false;
    const category = CATEGORY[notification.type] || 'updates';
    if (prefs[category] === false) return false;
    const result = await sendMail(
      user.email,
      `EcoTrust: ${notification.title}`,
      `Hi ${user.name},\n\n${notification.message}\n\nOpen EcoTrust: ${CLIENT_URL}${notification.link || ''}`,
    );
    if (result.messageId) {
      await Notification.updateOne({ _id: notification._id }, { emailed: true });
      return true;
    }
  } catch (err) {
    console.error('notification email failed:', err.message);
  }
  return false;
}

// create an in-app notification (+ email copy per preferences). Never throws.
async function notify(userId, title, message, type = 'info', link = '') {
  try {
    const n = await Notification.create({ user: userId, title, message, type, link });
    // fire-and-forget so API responses are not delayed by SMTP round-trips
    deliverEmail(n).catch(() => {});
    return n;
  } catch (err) {
    console.error('notify failed:', err.message);
    return null;
  }
}

// alert every administrator (fraud/anomaly channel)
async function notifyAdmins(title, message, type = 'warning', link = '/admin') {
  const admins = await User.find({ role: 'admin', isActive: true }).select('_id');
  await Promise.all(admins.map((a) => notify(a._id, title, message, type, link)));
}

// alert every donor who funded a project (scope: "fraud detection linked to
// donor activity", "automated thank-you/update notifications")
async function notifyProjectDonors(projectId, title, message, type = 'info') {
  const donorIds = await Donation.distinct('donorId', { projectId });
  await Promise.all(donorIds.map((id) => notify(id, title, message, type, `/projects/${projectId}`)));
  return donorIds.length;
}

module.exports = { notify, notifyAdmins, notifyProjectDonors, deliverEmail };
