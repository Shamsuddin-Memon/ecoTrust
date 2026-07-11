const express = require('express');
const Donation = require('../models/Donation');
const Project = require('../models/Project');
const Plantation = require('../models/Plantation');
const Setting = require('../models/Setting');
const { protect } = require('../middleware/auth');
const { logAction } = require('../middleware/audit');
const { notify } = require('../utils/notify');
const { summarizePlantations } = require('../utils/carbon');

const router = express.Router();

// UC12 / Sprint 7: donate to an approved project
router.post('/', protect, async (req, res, next) => {
  try {
    const { projectId, amount, message } = req.body;
    const value = Number(amount);
    if (!projectId || Number.isNaN(value) || value < 1) {
      return res.status(400).json({ message: 'A project and a positive amount are required' });
    }
    const project = await Project.findById(projectId).populate('ngoId');
    if (!project || project.status !== 'approved') {
      return res.status(404).json({ message: 'This project is not available for donations' });
    }
    const donation = await Donation.create({
      donorId: req.user._id,
      projectId: project._id,
      amount: value,
      message: message || '',
    });
    await logAction(req, 'DONATION', `PKR ${value} to "${project.title}"`);
    // automated thank-you (scope: Donor Tracking)
    await notify(req.user._id, 'Thank you for your contribution!',
      `Your donation of PKR ${value.toLocaleString()} to "${project.title}" was recorded. ` +
      'Track its verified impact on your dashboard.', 'success');
    await notify(project.ngoId.createdBy, 'New donation received',
      `"${project.title}" received a donation of PKR ${value.toLocaleString()}.`, 'success');
    res.status(201).json({ message: 'Donation recorded. Thank you!', donation });
  } catch (err) { next(err); }
});

// donor contribution history with impact mapping
router.get('/mine', protect, async (req, res, next) => {
  try {
    const donations = await Donation.find({ donorId: req.user._id })
      .populate({ path: 'projectId', select: 'title category status ngoId', populate: { path: 'ngoId', select: 'name' } })
      .sort('-createdAt');
    const total = donations.reduce((s, d) => s + d.amount, 0);

    // impact of the projects this donor funded
    const projectIds = [...new Set(donations.filter((d) => d.projectId).map((d) => String(d.projectId._id)))];
    const plantations = await Plantation.find({ projectId: { $in: projectIds } });
    const settings = await Setting.get();
    const impact = summarizePlantations(plantations, settings.co2PerTreePerYearKg);

    res.json({ donations, total, impact, projectsSupported: projectIds.length });
  } catch (err) { next(err); }
});

module.exports = router;
