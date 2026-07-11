const express = require('express');
const fs = require('fs');
const path = require('path');
const Plantation = require('../models/Plantation');
const Project = require('../models/Project');
const Ngo = require('../models/Ngo');
const SurvivalRecord = require('../models/SurvivalRecord');
const Setting = require('../models/Setting');
const { protect, authorize } = require('../middleware/auth');
const { imageUpload, UPLOAD_DIR } = require('../middleware/upload');
const { logAction } = require('../middleware/audit');
const { notify, notifyAdmins } = require('../utils/notify');
const { detectTrees } = require('../utils/aiClient');

const router = express.Router();

/**
 * Sprint 3+4: field data upload with AI verification (report Fig 5.9).
 *
 * Decision logic:
 *  - AI says the image is irrelevant (no vegetation)  -> auto-reject + fraud alert
 *  - |aiCount - reported| within tolerance            -> verified, pending admin
 *        (or auto-approved when the admin enabled the UC13 automation rule)
 *  - major mismatch                                   -> 'mismatch', NGO must re-upload
 *  - AI service unreachable                           -> pending manual review
 */
router.post('/', protect, authorize('ngo'), imageUpload.array('images', 10), async (req, res, next) => {
  try {
    const ngo = await Ngo.findOne({ createdBy: req.user._id });
    if (!ngo || ngo.status !== 'approved') {
      return res.status(403).json({ message: 'Only approved NGO partners can upload plantation data' });
    }
    const { projectId, latitude, longitude, treeCount } = req.body;
    if (!projectId || latitude == null || longitude == null || treeCount == null) {
      return res.status(400).json({ message: 'Project, GPS coordinates and tree count are required' });
    }
    const project = await Project.findById(projectId);
    if (!project || String(project.ngoId) !== String(ngo._id)) {
      return res.status(404).json({ message: 'Project not found for your NGO' });
    }
    if (project.status !== 'approved') {
      return res.status(400).json({ message: 'The project must be approved before uploading field data' });
    }
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ message: 'At least one plantation image is required' });
    }
    const lat = Number(latitude); const lng = Number(longitude);
    if (Number.isNaN(lat) || lat < -90 || lat > 90 || Number.isNaN(lng) || lng < -180 || lng > 180) {
      return res.status(400).json({ message: 'GPS coordinates are invalid' });
    }
    const reported = Number(treeCount);
    if (Number.isNaN(reported) || reported <= 0) {
      return res.status(400).json({ message: 'Tree count must be a positive number' });
    }

    const primary = req.files[0];
    const settings = await Setting.get();

    // ---- AI verification -------------------------------------------------
    const ai = await detectTrees(primary.path, primary.mimetype);

    let verificationStatus = 'pending';
    let aiVerified = false;
    let aiTreeCount = null;
    let confidenceScore = null;
    let vegetationCoverage = null;
    let aiMessage = 'AI service unavailable - queued for manual admin review.';
    let annotatedImageUrl = null;

    if (ai) {
      aiTreeCount = ai.treeCount;
      confidenceScore = ai.confidence;
      vegetationCoverage = ai.vegetationCoverage;
      aiMessage = ai.message;

      if (ai.annotatedImage) {
        const baseName = primary.filename.replace(/\.[^.]+$/, '');
        const annotatedName = `annotated-${baseName}.jpg`;
        fs.writeFileSync(path.join(UPLOAD_DIR, annotatedName),
          Buffer.from(ai.annotatedImage, 'base64'));
        annotatedImageUrl = `/uploads/${annotatedName}`;
      }

      if (!ai.relevant || ai.treeCount === 0) {
        verificationStatus = 'rejected';
        aiMessage = 'No trees detected in the image. Submission rejected as irrelevant.';
      } else {
        const deviation = Math.abs(ai.treeCount - reported) / reported;
        if (deviation <= settings.tolerancePercent / 100) {
          aiVerified = true;
          if (settings.autoApprove && ai.confidence >= settings.autoApproveMinConfidence) {
            verificationStatus = 'approved'; // UC13 automated decision
            aiMessage += ' Auto-approved by verification rule.';
          }
        } else {
          verificationStatus = 'mismatch';
          aiMessage = `Reported ${reported} trees but AI detected ${ai.treeCount} ` +
            `(deviation ${(deviation * 100).toFixed(1)}% exceeds the ${settings.tolerancePercent}% tolerance). ` +
            'Please re-upload a corrected image.';
        }
      }
    }

    const plantation = await Plantation.create({
      projectId: project._id,
      ngoId: ngo._id,
      imageUrl: `/uploads/${primary.filename}`,
      extraImages: req.files.slice(1).map((f) => `/uploads/${f.filename}`),
      annotatedImageUrl,
      fileSize: primary.size,
      fileType: primary.mimetype,
      latitude: lat,
      longitude: lng,
      treeCount: reported,
      aiVerified,
      aiTreeCount,
      confidenceScore,
      vegetationCoverage,
      verificationStatus,
      aiMessage,
    });

    await logAction(req, 'PLANTATION_UPLOAD',
      `${reported} trees @ (${lat.toFixed(4)}, ${lng.toFixed(4)}) -> ${verificationStatus}`);

    // UC08: notify admin of new submissions; fraud channel for anomalies
    if (verificationStatus === 'rejected') {
      await notifyAdmins('Fraud alert: irrelevant plantation image',
        `NGO "${ngo.name}" uploaded an image with no detectable trees for project "${project.title}".`, 'fraud');
      await notify(req.user._id, 'Submission rejected',
        'The AI verification engine found no trees in your uploaded image.', 'warning');
    } else if (verificationStatus === 'mismatch') {
      await notifyAdmins('Anomaly: tree count mismatch',
        `NGO "${ngo.name}" reported ${reported} trees but AI detected ${aiTreeCount} (project "${project.title}").`, 'fraud');
      await notify(req.user._id, 'Tree count mismatch', aiMessage, 'warning');
    } else if (verificationStatus === 'approved') {
      await notify(req.user._id, 'Plantation auto-approved',
        `Your plantation submission for "${project.title}" passed AI verification and was auto-approved.`, 'success');
    } else {
      await notifyAdmins('New plantation submission',
        `NGO "${ngo.name}" submitted ${reported} trees for "${project.title}" - pending your review.`, 'approval');
      await notify(req.user._id, 'Submission received',
        `Your plantation data for "${project.title}" ${aiVerified ? 'passed AI verification and ' : ''}is pending admin approval.`, 'info');
    }

    res.status(201).json({ message: aiMessage, plantation });
  } catch (err) { next(err); }
});

// list plantations: admin sees all (filterable), NGO sees own
router.get('/', protect, async (req, res, next) => {
  try {
    const { status, projectId } = req.query;
    const filter = {};
    if (req.user.role === 'admin') {
      if (status) filter.verificationStatus = status;
    } else if (req.user.role === 'ngo') {
      const ngo = await Ngo.findOne({ createdBy: req.user._id });
      if (!ngo) return res.json({ plantations: [] });
      filter.ngoId = ngo._id;
      if (status) filter.verificationStatus = status;
    } else {
      filter.verificationStatus = 'approved'; // donors see verified evidence only
    }
    if (projectId) filter.projectId = projectId;
    const plantations = await Plantation.find(filter)
      .populate('projectId', 'title category')
      .populate('ngoId', 'name location')
      .sort('-createdAt');
    res.json({ plantations });
  } catch (err) { next(err); }
});

router.get('/:id', protect, async (req, res, next) => {
  try {
    const plantation = await Plantation.findById(req.params.id)
      .populate('projectId', 'title category description targetFunding')
      .populate('ngoId', 'name location contact');
    if (!plantation) return res.status(404).json({ message: 'Plantation record not found' });
    const survivalHistory = await SurvivalRecord.find({ plantationId: plantation._id }).sort('createdAt');
    res.json({ plantation, survivalHistory });
  } catch (err) { next(err); }
});

// UC09: admin approve/reject plantation record
router.put('/:id/status', protect, authorize('admin'), async (req, res, next) => {
  try {
    const { status } = req.body;
    if (!['approved', 'rejected'].includes(status)) {
      return res.status(400).json({ message: 'Status must be approved or rejected' });
    }
    const plantation = await Plantation.findById(req.params.id)
      .populate('ngoId').populate('projectId', 'title');
    if (!plantation) return res.status(404).json({ message: 'Plantation record not found' });
    plantation.verificationStatus = status;
    await plantation.save();
    await logAction(req, 'PLANTATION_REVIEW',
      `${status.toUpperCase()} plantation ${plantation._id} (${plantation.treeCount} trees)`);
    await notify(plantation.ngoId.createdBy, `Plantation ${status}`,
      status === 'approved'
        ? `Your plantation of ${plantation.treeCount} trees for "${plantation.projectId.title}" was approved.`
        : `Your plantation submission for "${plantation.projectId.title}" was rejected. Please re-submit corrected evidence.`,
      status === 'approved' ? 'success' : 'warning');
    res.json({ message: `Plantation ${status}`, plantation });
  } catch (err) { next(err); }
});

// Sprint 5: record a survival follow-up
router.post('/:id/survival', protect, authorize('ngo', 'admin'), async (req, res, next) => {
  try {
    const plantation = await Plantation.findById(req.params.id)
      .populate('ngoId').populate('projectId', 'title');
    if (!plantation) return res.status(404).json({ message: 'Plantation record not found' });
    if (req.user.role === 'ngo') {
      const ngo = await Ngo.findOne({ createdBy: req.user._id });
      if (!ngo || String(ngo._id) !== String(plantation.ngoId._id)) {
        return res.status(403).json({ message: 'You can only track survival for your own plantations' });
      }
    }
    if (plantation.verificationStatus !== 'approved') {
      return res.status(400).json({ message: 'Survival tracking is only available for approved plantations' });
    }
    const aliveCount = Number(req.body.aliveCount);
    if (Number.isNaN(aliveCount) || aliveCount < 0 || aliveCount > plantation.treeCount) {
      return res.status(400).json({ message: `Alive count must be between 0 and ${plantation.treeCount}` });
    }
    const survivalRate = Math.round((aliveCount / plantation.treeCount) * 1000) / 10;
    const record = await SurvivalRecord.create({
      plantationId: plantation._id,
      ngoId: plantation.ngoId._id,
      aliveCount,
      survivalRate,
      note: req.body.note || '',
    });
    plantation.aliveCount = aliveCount;
    plantation.survivalRate = survivalRate;
    await plantation.save();
    await logAction(req, 'SURVIVAL_RECORD', `${survivalRate}% alive on plantation ${plantation._id}`);

    const settings = await Setting.get();
    if (survivalRate < settings.lowSurvivalThreshold) {
      await notify(plantation.ngoId.createdBy, 'Low survival rate alert',
        `Survival for "${plantation.projectId.title}" dropped to ${survivalRate}% ` +
        `(threshold ${settings.lowSurvivalThreshold}%). Corrective action recommended.`, 'warning');
      await notifyAdmins('Low survival rate alert',
        `Plantation by "${plantation.ngoId.name}" (project "${plantation.projectId.title}") is at ${survivalRate}% survival.`, 'warning');
    }
    res.status(201).json({ message: 'Survival record saved', record, plantation });
  } catch (err) { next(err); }
});

module.exports = router;
