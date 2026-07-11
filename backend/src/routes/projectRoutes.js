const express = require('express');
const Project = require('../models/Project');
const Ngo = require('../models/Ngo');
const Plantation = require('../models/Plantation');
const Donation = require('../models/Donation');
const Setting = require('../models/Setting');
const { protect, authorize } = require('../middleware/auth');
const { logAction } = require('../middleware/audit');
const { notify, notifyAdmins } = require('../utils/notify');
const { summarizePlantations } = require('../utils/carbon');
const { computeTrustScore } = require('../utils/trustScore');
const escapeRegex = require('../utils/escapeRegex');

const router = express.Router();

async function requireApprovedNgo(req, res) {
  const ngo = await Ngo.findOne({ createdBy: req.user._id });
  if (!ngo || ngo.status !== 'approved') {
    res.status(403).json({ message: 'Only approved NGO partners can perform this action' });
    return null;
  }
  return ngo;
}

// UC06: create project (approved NGO only)
router.post('/', protect, authorize('ngo'), async (req, res, next) => {
  try {
    const ngo = await requireApprovedNgo(req, res);
    if (!ngo) return;
    const { description, category, targetFunding } = req.body;
    const title = (req.body.title || '').trim();
    if (!title || !description || !category || targetFunding == null) {
      return res.status(400).json({ message: 'Title, description, category and target funding are required' });
    }
    if (Number(targetFunding) <= 0) {
      return res.status(400).json({ message: 'Target funding must be a positive amount' });
    }
    // prevent duplicate project titles for the same NGO (case-insensitive)
    const duplicate = await Project.findOne({
      ngoId: ngo._id,
      title: { $regex: `^${escapeRegex(title)}$`, $options: 'i' },
    });
    if (duplicate) {
      return res.status(409).json({
        message: `You already have a project titled "${title}". Please choose a different title.`,
      });
    }
    const project = await Project.create({
      title, description, category,
      targetFunding: Number(targetFunding),
      ngoId: ngo._id,
    });
    await logAction(req, 'PROJECT_CREATE', `Project "${title}"`);
    await notifyAdmins('New Project Submission',
      `NGO "${ngo.name}" submitted project "${title}" for approval.`, 'approval');
    res.status(201).json({ message: 'Project submitted for admin approval', project });
  } catch (err) { next(err); }
});

// UC07 / UC12: browse projects.
// Donors and the public dashboard see approved projects only; search/filter supported.
router.get('/', protect, async (req, res, next) => {
  try {
    const { search, category, status, mine } = req.query;
    const filter = {};
    if (mine === 'true') {
      const ngo = await Ngo.findOne({ createdBy: req.user._id });
      if (!ngo) return res.json({ projects: [] });
      filter.ngoId = ngo._id;
      if (status) filter.status = status;
    } else if (req.user.role === 'admin' && status) {
      filter.status = status;
    } else {
      filter.status = 'approved';
    }
    if (search) {
      const safe = escapeRegex(search);
      filter.$or = [
        { title: { $regex: safe, $options: 'i' } },
        { description: { $regex: safe, $options: 'i' } },
      ];
    }
    if (category) filter.category = category;
    const projects = await Project.find(filter)
      .populate('ngoId', 'name location status')
      .sort('-createdAt');

    // funding progress per project
    const ids = projects.map((p) => p._id);
    const funding = await Donation.aggregate([
      { $match: { projectId: { $in: ids } } },
      { $group: { _id: '$projectId', raised: { $sum: '$amount' } } },
    ]);
    const raisedMap = Object.fromEntries(funding.map((f) => [String(f._id), f.raised]));
    res.json({
      projects: projects.map((p) => ({
        ...p.toObject(),
        raised: raisedMap[String(p._id)] || 0,
      })),
    });
  } catch (err) { next(err); }
});

// project detail: plantations, impact, funding, trust score
router.get('/:id', protect, async (req, res, next) => {
  try {
    const project = await Project.findById(req.params.id).populate('ngoId', 'name location mission status');
    if (!project) return res.status(404).json({ message: 'Project not found' });
    const plantations = await Plantation.find({ projectId: project._id }).sort('-createdAt');
    const donations = await Donation.find({ projectId: project._id })
      .populate('donorId', 'name').sort('-createdAt').limit(50);
    // total across ALL donations (the list above is capped at 50 for display)
    const raisedAgg = await Donation.aggregate([
      { $match: { projectId: project._id } },
      { $group: { _id: null, total: { $sum: '$amount' } } },
    ]);
    const raised = raisedAgg[0]?.total || 0;
    const settings = await Setting.get();
    const impact = summarizePlantations(plantations, settings.co2PerTreePerYearKg);
    const trust = await computeTrustScore(project.ngoId._id);
    res.json({ project, plantations, donations, raised, impact, trustScore: trust.score });
  } catch (err) { next(err); }
});

// admin approve/reject project
router.put('/:id/status', protect, authorize('admin'), async (req, res, next) => {
  try {
    const { status } = req.body;
    if (!['approved', 'rejected'].includes(status)) {
      return res.status(400).json({ message: 'Status must be approved or rejected' });
    }
    const project = await Project.findById(req.params.id).populate('ngoId');
    if (!project) return res.status(404).json({ message: 'Project not found' });
    project.status = status;
    await project.save();
    await logAction(req, 'PROJECT_REVIEW', `${status.toUpperCase()} project "${project.title}"`);
    await notify(project.ngoId.createdBy, `Project ${status}`,
      status === 'approved'
        ? `Your project "${project.title}" was approved and is now visible to donors.`
        : `Your project "${project.title}" was rejected by the administrator.`,
      status === 'approved' ? 'success' : 'warning');
    res.json({ message: `Project ${status}`, project });
  } catch (err) { next(err); }
});

module.exports = router;
