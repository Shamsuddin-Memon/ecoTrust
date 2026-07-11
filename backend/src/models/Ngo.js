const mongoose = require('mongoose');

// ngos collection - report Table 5.2
const ngoSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, maxlength: 100 },
    location: { type: String, required: true, maxlength: 150 },
    contact: { type: String, required: true, maxlength: 255 },
    mission: { type: String, required: true, maxlength: 500 },
    documents: { type: String, required: true, maxlength: 255 }, // verification document URL
    status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Ngo', ngoSchema);
