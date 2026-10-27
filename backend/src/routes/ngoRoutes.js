const express = require('express');
const Ngo = require('../models/Ngo');
const User = require('../models/User');
const Project = require('../models/Project');
const { protect, authorize } = require('../middleware/auth');
const { docUpload } = require('../middleware/upload');
const { logAction } = require('../middleware/audit');
const { notify, notifyAdmins } = require('../utils/notify');
const { computeTrustScore, trustTrend } = require('../utils/trustScore');

const router = express.Router();

// Fig 5.4: submit NGO application (any authenticated user)
router.post('/', protect, docUpload.single('document'), async (req, res, next) => {
  try {
    const existing = await Ngo.findOne({ createdBy: req.user._id });
    if (existing) {
      return res.status(409).json({ message: `You already have an NGO application (status: ${existing.status})` });
    }
    const { name, location, contact, mission } = req.body;
    if (!name || !location || !contact || !mission) {
      return res.status(400).json({ message: 'Name, location, contact and mission are all required' });
    }
    if (!req.file) {
      return res.status(400).json({ message: 'A verification document is required' });
    }
    const ngo = await Ngo.create({
      name, location, contact, mission,
      documents: `/uploads/${req.file.filename}`,
      createdBy: req.user._id,
    });
    await logAction(req, 'NGO_APPLY', `NGO application "${name}"`);
    await notifyAdmins('New NGO Application',
      `"${name}" has applied to join EcoTrust and is awaiting review.`, 'approval');
    await notify(req.user._id, 'Application received',
      `Your NGO application for "${name}" has been submitted and is pending admin review.`, 'info', '/ngo-register');
    res.status(201).json({ message: 'NGO application submitted for review', ngo });
  } catch (err) { next(err); }
});

// my NGO application/profile
router.get('/mine', protect, async (req, res, next) => {
  try {
    const ngo = await Ngo.findOne({ createdBy: req.user._id });
    res.json({ ngo });
  } catch (err) { next(err); }
});

// admin: list NGOs (filter by status)
router.get('/', protect, authorize('admin'), async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.status) filter.status = req.query.status;
    const ngos = await Ngo.find(filter).populate('createdBy', 'name email').sort('-createdAt');
    res.json({ ngos });
  } catch (err) { next(err); }
});

// public NGO profile with trust score + trend (Fig 5.12 / 5.13)
router.get('/:id', protect, async (req, res, next) => {
  try {
    const ngo = await Ngo.findById(req.params.id).populate('createdBy', 'name email');
    if (!ngo) return res.status(404).json({ message: 'NGO not found' });
    const [projects, trust, trend] = await Promise.all([
      Project.find({ ngoId: ngo._id }).sort('-createdAt'),
      computeTrustScore(ngo._id),
      trustTrend(ngo._id, 6),
    ]);
    res.json({ ngo, projects, trust, trend });
  } catch (err) { next(err); }
});

// admin: approve / reject application (UC09 workflow for NGOs)
router.put('/:id/status', protect, authorize('admin'), async (req, res, next) => {
  try {
    const { status, note } = req.body;
    if (!['approved', 'rejected'].includes(status)) {
      return res.status(400).json({ message: 'Status must be approved or rejected' });
    }
    const ngo = await Ngo.findById(req.params.id);
    if (!ngo) return res.status(404).json({ message: 'NGO not found' });
    ngo.status = status;
    await ngo.save();
    if (status === 'approved') {
      // promote the applicant to the NGO role
      await User.updateOne({ _id: ngo.createdBy }, { role: 'ngo' });
    }
    await logAction(req, 'NGO_REVIEW', `${status.toUpperCase()} NGO "${ngo.name}"${note ? ` - ${note}` : ''}`);
    await notify(ngo.createdBy, `NGO application ${status}`,
      status === 'approved'
        ? `Congratulations! "${ngo.name}" is now a verified EcoTrust NGO partner. Sign out and back in to unlock project and field tools.`
        : `Your NGO application for "${ngo.name}" was rejected.${note ? ` Reason: ${note}` : ' Contact support for details.'}`,
      status === 'approved' ? 'success' : 'warning', '/ngo-register');
    res.json({ message: `NGO ${status}`, ngo });
  } catch (err) { next(err); }
});

module.exports = router;
