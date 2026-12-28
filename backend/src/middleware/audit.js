const AuditLog = require('../models/AuditLog');

// Record a user action in the audit trail (Sprint 10). Never throws.
async function logAction(req, action, details = '', meta = {}) {
  try {
    await AuditLog.create({
      user: meta.user !== undefined ? meta.user : (req.user ? req.user._id : undefined),
      userEmail: meta.userEmail !== undefined ? meta.userEmail : (req.user ? req.user.email : 'anonymous'),
      role: meta.role !== undefined ? meta.role : (req.user ? req.user.role : 'guest'),
      action,
      method: req.method,
      path: req.originalUrl,
      ip: req.ip,
      details,
    });
  } catch (err) {
    console.error('audit log failed:', err.message);
  }
}

module.exports = { logAction };
