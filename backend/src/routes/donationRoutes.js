const express = require('express');
const Donation = require('../models/Donation');
const Project = require('../models/Project');
const Plantation = require('../models/Plantation');
const Setting = require('../models/Setting');
const { protect } = require('../middleware/auth');
const { logAction } = require('../middleware/audit');
const { notify, notifyProjectDonors } = require('../utils/notify');
const { summarizePlantations } = require('../utils/carbon');

const router = express.Router();

const MILESTONES = [25, 50, 75, 100];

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
      'Track its verified impact on your dashboard.', 'success', `/projects/${project._id}`);
    await notify(project.ngoId.createdBy, 'New donation received',
      `"${project.title}" received a donation of PKR ${value.toLocaleString()}.`, 'success', `/projects/${project._id}`);

    // project milestone alerts (scope: "alerts for project milestones")
    const agg = await Donation.aggregate([
      { $match: { projectId: project._id } },
      { $group: { _id: null, total: { $sum: '$amount' } } },
    ]);
    const raised = agg[0]?.total || 0;
    const before = raised - value;
    const crossed = MILESTONES.filter(
      (p) => before < (project.targetFunding * p) / 100 && raised >= (project.targetFunding * p) / 100);
    let milestone = null;
    if (crossed.length) {
      milestone = Math.max(...crossed);
      const text = milestone >= 100
        ? `"${project.title}" is now fully funded (PKR ${raised.toLocaleString()} of ${project.targetFunding.toLocaleString()}).`
        : `"${project.title}" reached ${milestone}% of its funding target (PKR ${raised.toLocaleString()} of ${project.targetFunding.toLocaleString()}).`;
      await notify(project.ngoId.createdBy, `Milestone: ${milestone}% funded`, text, 'milestone', `/projects/${project._id}`);
      await notifyProjectDonors(project._id, `Milestone: ${milestone}% funded`, `${text} Thank you for being part of it!`, 'milestone');
    }

    res.status(201).json({ message: 'Donation recorded. Thank you!', donation, raised, milestone });
  } catch (err) { next(err); }
});

// donor contribution history with impact mapping
router.get('/mine', protect, async (req, res, next) => {
  try {
    const donations = await Donation.find({ donorId: req.user._id })
      .populate({ path: 'projectId', select: 'title category status ngoId targetFunding', populate: { path: 'ngoId', select: 'name' } })
      .sort('-createdAt');
    const total = donations.reduce((s, d) => s + d.amount, 0);

    // impact of the projects this donor funded
    const projectIds = [...new Set(donations.filter((d) => d.projectId).map((d) => String(d.projectId._id)))];
    const plantations = await Plantation.find({ projectId: { $in: projectIds } });
    const settings = await Setting.get();
    const impact = summarizePlantations(plantations, settings.co2PerTreePerYearKg);

    // per-project impact mapping (scope: "impact mapping to specific projects")
    const perProject = projectIds.map((id) => {
      const mine = donations.filter((d) => d.projectId && String(d.projectId._id) === id);
      const pl = plantations.filter((p) => String(p.projectId) === id);
      const imp = summarizePlantations(pl, settings.co2PerTreePerYearKg);
      const flagged = pl.filter((p) => p.verificationStatus === 'rejected' || p.verificationStatus === 'mismatch').length;
      return {
        projectId: id,
        title: mine[0].projectId.title,
        ngo: mine[0].projectId.ngoId?.name,
        contributed: mine.reduce((s, d) => s + d.amount, 0),
        ...imp,
        flaggedSubmissions: flagged,
      };
    });

    res.json({ donations, total, impact, projectsSupported: projectIds.length, perProject });
  } catch (err) { next(err); }
});

module.exports = router;
