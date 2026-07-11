const mongoose = require('mongoose');

// projects collection - report Table 5.3
const projectSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, maxlength: 150 },
    description: { type: String, required: true, maxlength: 500 },
    category: { type: String, required: true, maxlength: 100 },
    targetFunding: { type: Number, required: true, min: 0 },
    status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
    ngoId: { type: mongoose.Schema.Types.ObjectId, ref: 'Ngo', required: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Project', projectSchema);
