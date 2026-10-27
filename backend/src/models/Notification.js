const mongoose = require('mongoose');

// notifications collection - report Table 5.4
const notificationSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    title: { type: String, required: true, maxlength: 150 },
    message: { type: String, required: true, maxlength: 500 },
    type: {
      type: String,
      enum: ['info', 'success', 'warning', 'fraud', 'approval', 'milestone'],
      default: 'info',
    },
    isRead: { type: Boolean, default: false },
    emailed: { type: Boolean, default: false }, // multi-channel: an email copy was sent
    link: { type: String, default: '' },         // optional in-app deep link
  },
  { timestamps: true }
);

module.exports = mongoose.model('Notification', notificationSchema);
