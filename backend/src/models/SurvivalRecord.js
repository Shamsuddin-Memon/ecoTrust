const mongoose = require('mongoose');

// survival follow-ups - Sprint 5 (tree survival monitoring)
const survivalRecordSchema = new mongoose.Schema(
  {
    plantationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Plantation', required: true },
    ngoId: { type: mongoose.Schema.Types.ObjectId, ref: 'Ngo', required: true },
    aliveCount: { type: Number, required: true, min: 0 },
    survivalRate: { type: Number, required: true }, // percent at time of check
    note: { type: String, maxlength: 300, default: '' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('SurvivalRecord', survivalRecordSchema);
