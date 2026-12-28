const express = require('express');
const os = require('os');
const mongoose = require('mongoose');
const AuditLog = require('../models/AuditLog');
const Setting = require('../models/Setting');
const User = require('../models/User');
const Ngo = require('../models/Ngo');
const Project = require('../models/Project');
const Plantation = require('../models/Plantation');
const Notification = require('../models/Notification');
const { protect, authorize } = require('../middleware/auth');
const { logAction } = require('../middleware/audit');
const escapeRegex = require('../utils/escapeRegex');
const { aiHealth } = require('../utils/aiClient');
const { mailerStatus } = require('../utils/mailer');

const router = express.Router();
router.use(protect, authorize('admin'));

function buildAuditFilter({ search, action, role, from, to }) {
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
  if (from || to) {
    filter.createdAt = {};
    if (from) filter.createdAt.$gte = new Date(from);
    if (to) filter.createdAt.$lte = new Date(to);
  }
  return filter;
}

// Sprint 10/12: searchable audit log
router.get('/audit-logs', async (req, res, next) => {
  try {
    const filter = buildAuditFilter(req.query);
    const [logs, total, actions] = await Promise.all([
      AuditLog.find(filter).sort('-createdAt').limit(300),
      AuditLog.countDocuments(filter),
      AuditLog.distinct('action'),
    ]);
    res.json({ logs, total, actions });
  } catch (err) { next(err); }
});

// Export for external audit systems (scope: "integration with external audit systems")
router.get('/audit-logs/export', async (req, res, next) => {
  try {
    const filter = buildAuditFilter(req.query);
    const logs = await AuditLog.find(filter).sort('-createdAt').limit(5000).lean();
    await logAction(req, 'AUDIT_EXPORT', `${logs.length} entries as ${req.query.format || 'csv'}`);
    const stamp = new Date().toISOString().slice(0, 10);
    if ((req.query.format || 'csv') === 'json') {
      res.setHeader('Content-Disposition', `attachment; filename=ecotrust-audit-${stamp}.json`);
      return res.json({ exportedAt: new Date(), count: logs.length, logs });
    }
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const header = ['timestamp', 'userEmail', 'role', 'action', 'method', 'path', 'ip', 'details'];
    const rows = logs.map((l) => [
      l.createdAt.toISOString(), l.userEmail, l.role, l.action, l.method, l.path, l.ip, l.details,
    ].map(esc).join(','));
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename=ecotrust-audit-${stamp}.csv`);
    res.send([header.join(','), ...rows].join('\r\n'));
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
    if (settings.tolerancePercent < 1 || settings.tolerancePercent > 100) {
      return res.status(400).json({ message: 'Tolerance must be between 1 and 100 percent' });
    }
    await settings.save();
    await logAction(req, 'SETTINGS_UPDATE', changes.join(', ') || 'no changes');
    res.json({ settings, message: 'Verification rules updated' });
  } catch (err) { next(err); }
});

// System health & uptime tracking (scope: Admin Monitoring)
router.get('/system-health', async (req, res, next) => {
  try {
    const dbStart = Date.now();
    let dbOk = false; let dbLatency = null;
    try {
      await mongoose.connection.db.admin().ping();
      dbOk = true; dbLatency = Date.now() - dbStart;
    } catch { /* database down */ }

    const [ai, users, ngos, projects, plantations, pending, mismatches, unreadFraud, lastAudit, flagged24h] =
      await Promise.all([
        aiHealth(),
        User.countDocuments(),
        Ngo.countDocuments(),
        Project.countDocuments(),
        Plantation.countDocuments(),
        Plantation.countDocuments({ verificationStatus: 'pending' }),
        Plantation.countDocuments({ verificationStatus: 'mismatch' }),
        Notification.countDocuments({ type: 'fraud', isRead: false, user: req.user._id }),
        AuditLog.findOne().sort('-createdAt').select('action createdAt userEmail'),
        AuditLog.countDocuments({ action: /ESCALATE|REUPLOAD|REVIEW/i, createdAt: { $gte: new Date(Date.now() - 86400000) } }),
      ]);

    const mem = process.memoryUsage();
    const dbStates = ['disconnected', 'connected', 'connecting', 'disconnecting'];
    const components = {
      api: {
        status: 'up',
        uptimeSec: Math.round(process.uptime()),
        startedAt: new Date(Date.now() - process.uptime() * 1000),
        node: process.version,
        env: process.env.NODE_ENV || 'development',
      },
      database: {
        status: dbOk ? 'up' : 'down',
        state: dbStates[mongoose.connection.readyState] || 'unknown',
        host: mongoose.connection.host,
        name: mongoose.connection.name,
        latencyMs: dbLatency,
      },
      aiService: {
        status: ai.reachable ? 'up' : 'down',
        engine: ai.engine || null,
        vegetationClassifier: ai.vegetationClassifier ?? null,
        version: ai.version || null,
        latencyMs: ai.latencyMs,
        url: ai.url,
        error: ai.error || null,
      },
      mailer: { status: 'up', ...mailerStatus() },
    };
    const overall = Object.values(components).every((c) => c.status === 'up') ? 'healthy'
      : components.database.status === 'down' ? 'critical' : 'degraded';

    res.json({
      overall,
      checkedAt: new Date(),
      components,
      resources: {
        rssMB: Math.round(mem.rss / 1048576),
        heapUsedMB: Math.round(mem.heapUsed / 1048576),
        heapTotalMB: Math.round(mem.heapTotal / 1048576),
        systemFreeMemMB: Math.round(os.freemem() / 1048576),
        systemTotalMemMB: Math.round(os.totalmem() / 1048576),
        loadAvg: os.loadavg().map((n) => +n.toFixed(2)),
        cpus: os.cpus().length,
        platform: `${os.platform()} ${os.release()}`,
      },
      data: {
        users, ngos, projects, plantations,
        pendingVerifications: pending,
        mismatches,
        unreadFraudAlerts: unreadFraud,
        reviewActionsLast24h: flagged24h,
      },
      lastAudit,
    });
  } catch (err) { next(err); }
});

module.exports = router;
