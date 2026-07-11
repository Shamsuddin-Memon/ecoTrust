const mongoose = require('mongoose');

// plantations collection - report Table 5.5
const plantationSchema = new mongoose.Schema(
  {
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true },
    ngoId: { type: mongoose.Schema.Types.ObjectId, ref: 'Ngo', required: true },
    imageUrl: { type: String, required: true, maxlength: 255 },
    extraImages: [{ type: String }], // additional evidence photos (Fig 5.5: up to 10)
    annotatedImageUrl: { type: String, default: null }, // AI detection overlay
    fileSize: { type: Number, required: true },
    fileType: { type: String, required: true, maxlength: 50 },
    latitude: { type: Number, required: true },
    longitude: { type: Number, required: true },
    treeCount: { type: Number, required: true, min: 0 }, // NGO self-reported
    aiVerified: { type: Boolean, default: false },
    aiTreeCount: { type: Number, default: null },
    verificationStatus: {
      type: String,
      enum: ['pending', 'approved', 'rejected', 'mismatch'],
      default: 'pending',
    },
    confidenceScore: { type: Number, default: null },
    vegetationCoverage: { type: Number, default: null },
    aiMessage: { type: String, default: '' },
    // survival tracking (Sprint 5)
    aliveCount: { type: Number, default: null }, // latest follow-up alive count
    survivalRate: { type: Number, default: null }, // percent
  },
  { timestamps: true }
);

module.exports = mongoose.model('Plantation', plantationSchema);
