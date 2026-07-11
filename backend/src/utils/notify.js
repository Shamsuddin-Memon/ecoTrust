const Notification = require('../models/Notification');
const User = require('../models/User');

// create an in-app notification (Sprint 9)
async function notify(userId, title, message, type = 'info') {
  try {
    return await Notification.create({ user: userId, title, message, type });
  } catch (err) {
    console.error('notify failed:', err.message);
    return null;
  }
}

// alert every administrator (fraud/anomaly channel)
async function notifyAdmins(title, message, type = 'warning') {
  const admins = await User.find({ role: 'admin' }).select('_id');
  await Promise.all(admins.map((a) => notify(a._id, title, message, type)));
}

module.exports = { notify, notifyAdmins };
