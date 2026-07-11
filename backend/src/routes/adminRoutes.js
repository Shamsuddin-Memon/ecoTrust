const express = require('express');
const AuditLog = require('../models/AuditLog');
const Setting = require('../models/Setting');
const { protect, authorize } = require('../middleware/auth');
const { logAction } = require('../middleware/audit');
const escapeRegex = require('../utils/escapeRegex');

const router = express.Router();
router.use(protect, authorize('admin'));

// Sprint 10/12: searchable audit log
router.get('/audit-logs', async (req, res, next) => {
  try {
    const { search, action, role } = req.query;
    const filter = {};
    if (search) {
      const safe = escapeRegex(search);
      filter.$or = [
        { userEmail: { $regex: safe, $options: 'i' } },
        { details: { $regex: safe, $options: 'i' } },
        { action: { $regex: safe, $options: 'i' } },
      ];
    }
    if (action) filter.action = action;
    if (role) filter.role = role;
    const logs = await AuditLog.find(filter).sort('-createdAt').limit(300);
    const actions = await AuditLog.distinct('action');
    res.json({ logs, actions });
  } catch (err) { next(err); }
});

// UC13: verification / automation rules
router.get('/settings', async (req, res, next) => {
  try {
    res.json({ settings: await Setting.get() });
  } catch (err) { next(err); }
});

router.put('/settings', async (req, res, next) => {
  try {
    const settings = await Setting.get();
    const editable = ['tolerancePercent', 'autoApprove', 'autoApproveMinConfidence',
      'lowSurvivalThreshold', 'co2PerTreePerYearKg'];
    const changes = [];
    for (const key of editable) {
      if (req.body[key] !== undefined && req.body[key] !== settings[key]) {
        changes.push(`${key}: ${settings[key]} -> ${req.body[key]}`);
        settings[key] = req.body[key];
      }
    }
    await settings.save();
    await logAction(req, 'SETTINGS_UPDATE', changes.join(', ') || 'no changes');
    res.json({ settings, message: 'Verification rules updated' });
  } catch (err) { next(err); }
});

module.exports = router;
