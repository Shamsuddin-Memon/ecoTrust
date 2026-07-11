const express = require('express');
const User = require('../models/User');
const Ngo = require('../models/Ngo');
const { protect, authorize } = require('../middleware/auth');
const { logAction } = require('../middleware/audit');
const { notify } = require('../utils/notify');
const escapeRegex = require('../utils/escapeRegex');

const router = express.Router();

// UC05: Manage user accounts (admin) - list with search/filter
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
