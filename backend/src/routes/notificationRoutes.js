const express = require('express');
const Notification = require('../models/Notification');
const { protect } = require('../middleware/auth');
const { logAction } = require('../middleware/audit');

const router = express.Router();

const PREF_KEYS = ['email', 'approvals', 'alerts', 'milestones', 'updates'];

// UC10: my notifications
router.get('/', protect, async (req, res, next) => {
  try {
    const { type, unreadOnly } = req.query;
    const filter = { user: req.user._id };
    if (type) filter.type = type;
    if (unreadOnly === 'true') filter.isRead = false;
    const notifications = await Notification.find(filter).sort('-createdAt').limit(100);
    const unread = await Notification.countDocuments({ user: req.user._id, isRead: false });
    res.json({ notifications, unread });
  } catch (err) { next(err); }
});

// notification preferences (scope: customizable preferences / multi-channel)
router.get('/preferences', protect, async (req, res) => {
  res.json({ preferences: req.user.notificationPrefs });
});

router.put('/preferences', protect, async (req, res, next) => {
  try {
    const prefs = req.user.notificationPrefs || {};
    for (const key of PREF_KEYS) {
      if (typeof req.body[key] === 'boolean') prefs[key] = req.body[key];
    }
    req.user.notificationPrefs = prefs;
    await req.user.save();
    await logAction(req, 'PREFS_UPDATE', PREF_KEYS.map((k) => `${k}=${prefs[k]}`).join(', '));
    res.json({ preferences: req.user.notificationPrefs, message: 'Notification preferences saved' });
  } catch (err) { next(err); }
});

router.put('/read-all', protect, async (req, res, next) => {
  try {
    await Notification.updateMany({ user: req.user._id, isRead: false }, { isRead: true });
    res.json({ message: 'All notifications marked as read' });
  } catch (err) { next(err); }
});

router.put('/:id/read', protect, async (req, res, next) => {
  try {
    const n = await Notification.findOneAndUpdate(
      { _id: req.params.id, user: req.user._id }, { isRead: true }, { new: true });
    if (!n) return res.status(404).json({ message: 'Notification not found' });
    res.json({ notification: n });
  } catch (err) { next(err); }
});

router.delete('/:id', protect, async (req, res, next) => {
  try {
    await Notification.deleteOne({ _id: req.params.id, user: req.user._id });
    res.json({ message: 'Notification removed' });
  } catch (err) { next(err); }
});

module.exports = router;
