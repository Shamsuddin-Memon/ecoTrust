const mongoose = require('mongoose');

// audit logs - Sprint 10 (user activity tracking)
const auditLogSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    userEmail: String,
    role: String,
    action: { type: String, required: true },
    method: String,
    path: String,
    ip: String,
    details: { type: String, default: '' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('AuditLog', auditLogSchema);
