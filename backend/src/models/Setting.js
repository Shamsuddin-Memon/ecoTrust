const mongoose = require('mongoose');

// singleton settings document - UC13 automated decision rules
const settingSchema = new mongoose.Schema(
  {
    key: { type: String, unique: true, default: 'global' },
    // AI verification tolerance: |ai - reported| / reported must be <= this
    tolerancePercent: { type: Number, default: 25 },
    // auto-approve plantations when within tolerance and confident enough
    autoApprove: { type: Boolean, default: false },
    autoApproveMinConfidence: { type: Number, default: 0.8 },
    // survival alert threshold (percent)
    lowSurvivalThreshold: { type: Number, default: 50 },
    // carbon model: kg CO2 absorbed per tree per year
    co2PerTreePerYearKg: { type: Number, default: 21 },
  },
  { timestamps: true }
);

settingSchema.statics.get = async function () {
  let doc = await this.findOne({ key: 'global' });
  if (!doc) doc = await this.create({ key: 'global' });
  return doc;
};

module.exports = mongoose.model('Setting', settingSchema);
