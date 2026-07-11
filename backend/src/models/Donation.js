const mongoose = require('mongoose');

// donations - Sprint 7 (donor contribution tracking)
const donationSchema = new mongoose.Schema(
  {
    donorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true },
    amount: { type: Number, required: true, min: 1 },
    message: { type: String, maxlength: 300, default: '' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Donation', donationSchema);
