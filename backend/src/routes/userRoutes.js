const express = require('express');
const User = require('../models/User');
const { protect, authorize } = require('../middleware/auth');
const { logAction } = require('../middleware/audit');
const { notify } = require('../utils/notify');
const escapeRegex = require('../utils/escapeRegex');

const router = express.Router();

/* ---------- saved searches (use-case diagram: "User saves searches") ---------- */
router.get('/me/saved-searches', protect, async (req, res) => {
  res.json({ savedSearches: req.user.savedSearches || [] });
});

router.post('/me/saved-searches', protect, async (req, res, next) => {
  try {
    const search = (req.body.search || '').trim();
    const category = (req.body.category || '').trim();
    if (!search && !category) return res.status(400).json({ message: 'Enter a search term or pick a category first' });
    const label = (req.body.label || '').trim() || [search, category].filter(Boolean).join(' · ');
    const list = req.user.savedSearches || [];
    if (list.some((s) => s.search === search && s.category === category)) {
      return res.status(409).json({ message: 'This search is already saved' });
    }
    if (list.length >= 12) return res.status(400).json({ message: 'You can save up to 12 searches' });
    list.push({ label, search, category });
    req.user.savedSearches = list;
    await req.user.save();
    await logAction(req, 'SEARCH_SAVE', label);
    res.status(201).json({ savedSearches: req.user.savedSearches, message: 'Search saved' });
  } catch (err) { next(err); }
});

router.delete('/me/saved-searches/:sid', protect, async (req, res, next) => {
  try {
    req.user.savedSearches = (req.user.savedSearches || []).filter((s) => String(s._id) !== req.params.sid);
    await req.user.save();
    res.json({ savedSearches: req.user.savedSearches, message: 'Saved search removed' });
  } catch (err) { next(err); }
});

/* ---------- UC05: Manage user accounts (admin) ---------- */
router.get('/', protect, authorize('admin'), async (req, res, next) => {
  try {
    const { search, role, status } = req.query;
    const filter = {};
    if (search) {
      const safe = escapeRegex(search);
      filter.$or = [
        { name: { $regex: safe, $options: 'i' } },
        { email: { $regex: safe, $options: 'i' } },
      ];
    }
    if (role) filter.role = role;
    if (status === 'active') filter.isActive = true;
    if (status === 'blocked') filter.isActive = false;
    const users = await User.find(filter).select('-password -resetToken -verifyToken').sort('-createdAt');
    res.json({ users });
  } catch (err) { next(err); }
});

// change role / block / unblock
router.put('/:id', protect, authorize('admin'), async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: 'User not found' });
    const { role, isActive } = req.body;
    const changes = [];
    if (role && ['donor', 'ngo', 'admin'].includes(role) && role !== user.role) {
      changes.push(`role ${user.role} -> ${role}`);
      user.role = role;
    }
    if (typeof isActive === 'boolean' && isActive !== user.isActive) {
      if (!isActive && String(user._id) === String(req.user._id)) {
        return res.status(400).json({ message: 'You cannot block your own admin account' });
      }
      changes.push(isActive ? 'unblocked' : 'blocked');
      user.isActive = isActive;
    }
    await user.save();
    await logAction(req, 'USER_UPDATE', `${user.email}: ${changes.join(', ') || 'no changes'}`);
    if (changes.length) {
      await notify(user._id, 'Account updated',
        `An administrator updated your account (${changes.join(', ')}).`, 'info');
    }
    const safe = user.toObject();
    delete safe.password; delete safe.resetToken; delete safe.verifyToken;
    res.json({ message: 'User updated', user: safe });
  } catch (err) { next(err); }
});

// delete account (Fig 5.6)
router.delete('/:id', protect, authorize('admin'), async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: 'User not found' });
    if (String(user._id) === String(req.user._id)) {
      return res.status(400).json({ message: 'You cannot delete your own admin account' });
    }
    await User.deleteOne({ _id: user._id });
    await logAction(req, 'USER_DELETE', `Deleted account ${user.email}`);
    res.json({ message: `Account ${user.email} deleted` });
  } catch (err) { next(err); }
});

module.exports = router;
