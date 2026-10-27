const express = require('express');
const fs = require('fs');
const path = require('path');
const Plantation = require('../models/Plantation');
const Project = require('../models/Project');
const Ngo = require('../models/Ngo');
const SurvivalRecord = require('../models/SurvivalRecord');
const Setting = require('../models/Setting');
const { protect, authorize } = require('../middleware/auth');
const { evidenceUpload, UPLOAD_DIR, IMAGE_TYPES } = require('../middleware/upload');
const { logAction } = require('../middleware/audit');
const { notify, notifyAdmins, notifyProjectDonors } = require('../utils/notify');
const { detectTrees } = require('../utils/aiClient');
const { decideVerification } = require('../utils/verification');

const router = express.Router();

// Persist a base64 JPEG returned by the AI service next to the evidence.
function saveDerived(prefix, primaryFilename, base64) {
  if (!base64) return null;
  const baseName = primaryFilename.replace(/\.[^.]+$/, '');
  const name = `${prefix}-${baseName}.jpg`;
  fs.writeFileSync(path.join(UPLOAD_DIR, name), Buffer.from(base64, 'base64'));
  return `/uploads/${name}`;
}

/**
 * Run the AI engine on the primary image and apply the admin rules.
 * Returns the fields to store on the plantation document.
 */
async function verifyEvidence(primary, reported, settings) {
  const ai = await detectTrees(primary.path, primary.mimetype);
  const decision = decideVerification({ ai, reported, settings });
  const fields = {
    aiTreeCount: ai ? ai.treeCount : null,
    confidenceScore: ai ? ai.confidence : null,
    vegetationCoverage: ai ? ai.vegetationCoverage : null,
    aiEngine: ai ? ai.method : null,
    aiProcessingMs: ai ? ai.processingMs ?? null : null,
    aiDetails: ai ? ai.details || null : null,
    annotatedImageUrl: ai ? saveDerived('annotated', primary.filename, ai.annotatedImage) : null,
    heatmapImageUrl: ai ? saveDerived('heatmap', primary.filename, ai.heatmapImage) : null,
    ...decision,
  };
  return { ai, fields };
}

function splitMedia(files) {
  const images = files.filter((f) => IMAGE_TYPES.includes(f.mimetype));
  const videos = files.filter((f) => !IMAGE_TYPES.includes(f.mimetype));
  return { images, videos };
}

// Notifications after a (re-)verification outcome (UC08 + fraud channel).
async function announceOutcome({ req, ngo, project, plantation, reported, isReupload }) {
  const status = plantation.verificationStatus;
  const what = isReupload ? 'Re-uploaded evidence' : 'New plantation submission';
  if (status === 'rejected') {
    await notifyAdmins('Fraud alert: irrelevant plantation image',
      `NGO "${ngo.name}" uploaded an image with no detectable trees for project "${project.title}".`, 'fraud');
    await notify(req.user._id, 'Submission rejected',
      'The AI verification engine found no trees in your uploaded image. Upload a clear aerial/drone photo of the plantation site.', 'warning', '/my-projects');
    await notifyProjectDonors(project._id, 'Fraud alert on a project you support',
      `A plantation submission for "${project.title}" was automatically rejected: no trees were detected in the evidence. Our team is reviewing the NGO.`, 'fraud');
  } else if (status === 'mismatch') {
    await notifyAdmins('Anomaly: tree count mismatch',
      `NGO "${ngo.name}" reported ${reported} trees but AI detected ${plantation.aiTreeCount} (project "${project.title}").`, 'fraud');
    await notify(req.user._id, 'Tree count mismatch', plantation.aiMessage, 'warning', '/my-projects');
  } else if (status === 'approved') {
    await notify(req.user._id, 'Plantation auto-approved',
      `Your plantation submission for "${project.title}" passed AI verification and was auto-approved.`, 'success', '/my-projects');
    await notifyProjectDonors(project._id, 'Verified impact update',
      `${plantation.treeCount} newly planted trees for "${project.title}" were verified by AI (${plantation.aiTreeCount} detected).`, 'milestone');
  } else {
    await notifyAdmins(what,
      `NGO "${ngo.name}" submitted ${reported} trees for "${project.title}" - pending your review.`, 'approval');
    await notify(req.user._id, isReupload ? 'Re-upload received' : 'Submission received',
      `Your plantation data for "${project.title}" ${plantation.aiVerified ? 'passed AI verification and ' : ''}is pending admin approval.`, 'info', '/my-projects');
  }
}

/**
 * Sprint 3+4: field data upload with AI verification (report Fig 5.9).
 *
 * Decision logic lives in utils/verification.js:
 *  - AI says the image is irrelevant (no vegetation)  -> auto-reject + fraud alert
 *  - |aiCount - reported| within tolerance            -> verified, pending admin
 *        (or auto-approved when the admin enabled the UC13 automation rule)
 *  - major mismatch                                   -> 'mismatch', NGO must re-upload
 *  - AI service unreachable                           -> pending manual review
 */
router.post('/', protect, authorize('ngo'), evidenceUpload.array('images', 10), async (req, res, next) => {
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
    const { images, videos } = splitMedia(req.files || []);
    if (images.length === 0) {
      return res.status(400).json({ message: 'At least one plantation photo (JPG/PNG) is required' });
    }
    const lat = Number(latitude); const lng = Number(longitude);
    if (Number.isNaN(lat) || lat < -90 || lat > 90 || Number.isNaN(lng) || lng < -180 || lng > 180) {
      return res.status(400).json({ message: 'GPS coordinates are invalid' });
    }
    const reported = Number(treeCount);
    if (!Number.isInteger(reported) || reported <= 0) {
      return res.status(400).json({ message: 'Tree count must be a positive whole number' });
    }

    const primary = images[0];
    const settings = await Setting.get();
    const { fields } = await verifyEvidence(primary, reported, settings);

    const plantation = await Plantation.create({
      projectId: project._id,
      ngoId: ngo._id,
      imageUrl: `/uploads/${primary.filename}`,
      extraImages: images.slice(1).map((f) => `/uploads/${f.filename}`),
      videos: videos.map((f) => `/uploads/${f.filename}`),
      fileSize: primary.size,
      fileType: primary.mimetype,
      latitude: lat,
      longitude: lng,
      treeCount: reported,
      capturedOffline: Boolean(req.body.capturedAt),
      ...fields,
    });

    await logAction(req, 'PLANTATION_UPLOAD',
      `${reported} trees @ (${lat.toFixed(4)}, ${lng.toFixed(4)}) -> ${plantation.verificationStatus}` +
      (req.body.capturedAt ? ` (captured offline ${req.body.capturedAt}, synced now)` : ''));
    await announceOutcome({ req, ngo, project, plantation, reported, isReupload: false });

    res.status(201).json({ message: plantation.aiMessage, plantation });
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
      .populate('ngoId', 'name location contact')
      .populate('reviewedBy', 'name');
    if (!plantation) return res.status(404).json({ message: 'Plantation record not found' });
    if (req.user.role === 'donor' && plantation.verificationStatus !== 'approved') {
      return res.status(403).json({ message: 'This record is not yet verified' });
    }
    const survivalHistory = await SurvivalRecord.find({ plantationId: plantation._id }).sort('createdAt');
    res.json({ plantation, survivalHistory });
  } catch (err) { next(err); }
});

// Shared admin decision handler (UC09 + escalation workflow)
async function reviewPlantation(req, res, next, action, note = '') {
  try {
    const plantation = await Plantation.findById(req.params.id)
      .populate('ngoId').populate('projectId', 'title');
    if (!plantation) return res.status(404).json({ message: 'Plantation record not found' });
    const title = plantation.projectId.title;
    plantation.reviewNote = note || '';
    plantation.reviewedBy = req.user._id;
    plantation.reviewedAt = new Date();

    if (action === 'approve' || action === 'reject') {
      plantation.verificationStatus = action === 'approve' ? 'approved' : 'rejected';
      plantation.reuploadRequested = false;
      await plantation.save();
      await logAction(req, 'PLANTATION_REVIEW',
        `${plantation.verificationStatus.toUpperCase()} plantation ${plantation._id} (${plantation.treeCount} trees)${note ? ` - ${note}` : ''}`);
      await notify(plantation.ngoId.createdBy, `Plantation ${plantation.verificationStatus}`,
        action === 'approve'
          ? `Your plantation of ${plantation.treeCount} trees for "${title}" was approved.${note ? ` Admin note: ${note}` : ''}`
          : `Your plantation submission for "${title}" was rejected.${note ? ` Reason: ${note}` : ' Please re-submit corrected evidence.'}`,
        action === 'approve' ? 'success' : 'warning', '/my-projects');
      if (action === 'approve') {
        await notifyProjectDonors(plantation.projectId._id, 'Verified impact update',
          `${plantation.treeCount} trees for "${title}" were verified and approved by the EcoTrust team.`, 'milestone');
      }
      return res.json({ message: `Plantation ${plantation.verificationStatus}`, plantation });
    }

    if (action === 'request-reupload') {
      // UC09 alt. flow 2: ask the NGO to re-submit a corrected image before deciding
      plantation.verificationStatus = 'mismatch';
      plantation.reuploadRequested = true;
      await plantation.save();
      await logAction(req, 'PLANTATION_ESCALATE',
        `Requested re-upload for plantation ${plantation._id}${note ? ` - ${note}` : ''}`);
      await notify(plantation.ngoId.createdBy, 'Corrected evidence requested',
        `An administrator asked you to re-upload clearer evidence for "${title}".${note ? ` Note: ${note}` : ''}`, 'warning', '/my-projects');
      return res.json({ message: 'Re-upload requested from the NGO', plantation });
    }

    return res.status(400).json({ message: 'Unknown review action' });
  } catch (err) { next(err); }
}

// UC09: admin approve/reject plantation record
router.put('/:id/status', protect, authorize('admin'), (req, res, next) => {
  const { status, note } = req.body;
  if (!['approved', 'rejected'].includes(status)) {
    return res.status(400).json({ message: 'Status must be approved or rejected' });
  }
  return reviewPlantation(req, res, next, status === 'approved' ? 'approve' : 'reject', note);
});

// Escalation workflow: approve / reject / request-reupload with an optional note
router.put('/:id/review', protect, authorize('admin'), (req, res, next) => {
  const { action, note } = req.body;
  if (!['approve', 'reject', 'request-reupload'].includes(action)) {
    return res.status(400).json({ message: 'Action must be approve, reject or request-reupload' });
  }
  return reviewPlantation(req, res, next, action, note);
});

// NGO re-uploads corrected evidence for a flagged record (UC11 alt. flow 1).
router.post('/:id/reupload', protect, authorize('ngo'), evidenceUpload.array('images', 10), async (req, res, next) => {
  try {
    const ngo = await Ngo.findOne({ createdBy: req.user._id });
    const plantation = await Plantation.findById(req.params.id).populate('projectId', 'title status');
    if (!plantation) return res.status(404).json({ message: 'Plantation record not found' });
    if (!ngo || String(ngo._id) !== String(plantation.ngoId)) {
      return res.status(403).json({ message: 'You can only re-upload evidence for your own plantations' });
    }
    if (plantation.verificationStatus === 'approved') {
      return res.status(400).json({ message: 'This plantation is already approved' });
    }
    const { images, videos } = splitMedia(req.files || []);
    if (images.length === 0) {
      return res.status(400).json({ message: 'Attach at least one corrected plantation photo' });
    }
    const reported = req.body.treeCount != null && req.body.treeCount !== ''
      ? Number(req.body.treeCount) : plantation.treeCount;
    if (!Number.isInteger(reported) || reported <= 0) {
      return res.status(400).json({ message: 'Tree count must be a positive whole number' });
    }

    // keep the previous evidence in the revision history
    plantation.revisions.push({
      imageUrl: plantation.imageUrl,
      annotatedImageUrl: plantation.annotatedImageUrl,
      treeCount: plantation.treeCount,
      aiTreeCount: plantation.aiTreeCount,
      confidenceScore: plantation.confidenceScore,
      verificationStatus: plantation.verificationStatus,
      aiMessage: plantation.aiMessage,
      reviewNote: plantation.reviewNote,
    });

    const primary = images[0];
    const settings = await Setting.get();
    const { fields } = await verifyEvidence(primary, reported, settings);
    Object.assign(plantation, fields, {
      imageUrl: `/uploads/${primary.filename}`,
      extraImages: images.slice(1).map((f) => `/uploads/${f.filename}`),
      videos: videos.map((f) => `/uploads/${f.filename}`),
      fileSize: primary.size,
      fileType: primary.mimetype,
      treeCount: reported,
      reuploadRequested: false,
      reviewNote: '',
      reviewedBy: null,
      reviewedAt: null,
      aliveCount: null,
      survivalRate: null,
    });
    await plantation.save();

    await logAction(req, 'PLANTATION_REUPLOAD',
      `Re-uploaded evidence for plantation ${plantation._id} (${reported} trees) -> ${plantation.verificationStatus}`);
    await announceOutcome({ req, ngo, project: plantation.projectId, plantation, reported, isReupload: true });
    res.json({ message: plantation.aiMessage, plantation });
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
        `(threshold ${settings.lowSurvivalThreshold}%). Corrective action recommended.`, 'warning', '/my-projects');
      await notifyAdmins('Low survival rate alert',
        `Plantation by "${plantation.ngoId.name}" (project "${plantation.projectId.title}") is at ${survivalRate}% survival.`, 'warning');
      await notifyProjectDonors(plantation.projectId._id, 'Survival alert on a project you support',
        `Tree survival for "${plantation.projectId.title}" dropped to ${survivalRate}%. The NGO has been asked to take corrective action.`, 'warning');
    }
    res.status(201).json({ message: 'Survival record saved', record, plantation });
  } catch (err) { next(err); }
});

module.exports = router;
