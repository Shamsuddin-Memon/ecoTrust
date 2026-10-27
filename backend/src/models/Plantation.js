const mongoose = require('mongoose');

// A previous version of the evidence, kept when the NGO re-uploads after a
// mismatch / rejection / admin re-upload request (UC09 alt. flow 2, UC11 alt. flow 1).
const revisionSchema = new mongoose.Schema(
  {
    imageUrl: String,
    annotatedImageUrl: String,
    treeCount: Number,
    aiTreeCount: Number,
    confidenceScore: Number,
    verificationStatus: String,
    aiMessage: String,
    reviewNote: String,
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

// plantations collection - report Table 5.5
const plantationSchema = new mongoose.Schema(
  {
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true },
    ngoId: { type: mongoose.Schema.Types.ObjectId, ref: 'Ngo', required: true },
    imageUrl: { type: String, required: true, maxlength: 255 },
    extraImages: [{ type: String }], // additional evidence photos (Fig 5.5: up to 10)
    videos: [{ type: String }],      // optional video evidence (scope: photo/video upload)
    annotatedImageUrl: { type: String, default: null }, // AI detection overlay
    heatmapImageUrl: { type: String, default: null },   // AI crown-density heatmap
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
    deviationPercent: { type: Number, default: null },
    aiMessage: { type: String, default: '' },
    aiEngine: { type: String, default: null },        // opencv | deepforest
    aiProcessingMs: { type: Number, default: null },
    aiDetails: { type: mongoose.Schema.Types.Mixed, default: null }, // crown stats, grid counts, ...
    capturedOffline: { type: Boolean, default: false }, // queued offline and synced later
    // admin review / escalation workflow
    reviewNote: { type: String, default: '' },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date, default: null },
    reuploadRequested: { type: Boolean, default: false },
    revisions: { type: [revisionSchema], default: [] },
    // survival tracking (Sprint 5)
    aliveCount: { type: Number, default: null }, // latest follow-up alive count
    survivalRate: { type: Number, default: null }, // percent
  },
  { timestamps: true }
);

module.exports = mongoose.model('Plantation', plantationSchema);
