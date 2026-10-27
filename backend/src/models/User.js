const mongoose = require('mongoose');

// Notification preferences (scope: "customizable notification preferences",
// "multi-channel delivery"). In-app notifications are always stored; email
// copies are sent per category when enabled.
const notificationPrefsSchema = new mongoose.Schema(
  {
    email: { type: Boolean, default: true },       // master switch for email delivery
    approvals: { type: Boolean, default: true },   // submissions, approvals, rejections
    alerts: { type: Boolean, default: true },      // fraud / anomaly / low-survival alerts
    milestones: { type: Boolean, default: true },  // funding milestones, impact updates
    updates: { type: Boolean, default: false },    // general informational messages
  },
  { _id: false }
);

// Saved project searches (use-case diagram: "User saves searches")
const savedSearchSchema = new mongoose.Schema({
  label: { type: String, maxlength: 80 },
  search: { type: String, default: '', maxlength: 120 },
  category: { type: String, default: '', maxlength: 100 },
  createdAt: { type: Date, default: Date.now },
});

// users collection - report Table 5.1
const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, maxlength: 100 },
    email: { type: String, required: true, unique: true, lowercase: true, maxlength: 255 },
    password: { type: String, maxlength: 255 }, // hashed; absent for Google-only accounts
    role: { type: String, enum: ['donor', 'ngo', 'admin'], default: 'donor' },
    googleId: { type: String, default: null },
    avatar: { type: String, default: '' },
    isVerified: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true }, // admin can block accounts (UC05)
    verifyToken: String,
    resetToken: String,
    resetTokenExpires: Date,
    lastLoginAt: Date,
    notificationPrefs: { type: notificationPrefsSchema, default: () => ({}) },
    savedSearches: { type: [savedSearchSchema], default: [] },
  },
  { timestamps: true }
);

module.exports = mongoose.model('User', userSchema);
