const express = require('express');
const User = require('../models/User');
const Ngo = require('../models/Ngo');
const Project = require('../models/Project');
const Plantation = require('../models/Plantation');
const Donation = require('../models/Donation');
const SurvivalRecord = require('../models/SurvivalRecord');
const Setting = require('../models/Setting');
const { protect, authorize } = require('../middleware/auth');
const { summarizePlantations } = require('../utils/carbon');
const { forecastSeries } = require('../utils/forecast');

const router = express.Router();

// Public highlights for the landing page (no auth required)
router.get('/public', async (req, res, next) => {
  try {
    const [ngos, projects, plantations, donationAgg] = await Promise.all([
      Ngo.countDocuments({ status: 'approved' }),
      Project.countDocuments({ status: 'approved' }),
      Plantation.find({ verificationStatus: 'approved' }).select('treeCount survivalRate'),
      Donation.aggregate([{ $group: { _id: null, total: { $sum: '$amount' } } }]),
    ]);
    const settings = await Setting.get();
    const impact = summarizePlantations(
      plantations.map((p) => ({ ...p.toObject(), verificationStatus: 'approved' })),
      settings.co2PerTreePerYearKg);
    res.json({
      ngos,
      projects,
      treesPlanted: impact.treesPlanted,
      co2Tonnes: impact.co2Tonnes,
      donationsTotal: donationAgg[0]?.total || 0,
    });
  } catch (err) { next(err); }
});

// Sprint 8: platform-wide impact metrics (transparency dashboard)
router.get('/overview', protect, async (req, res, next) => {
  try {
    const [users, ngos, projects, plantations, donationAgg] = await Promise.all([
      User.countDocuments(),
      Ngo.countDocuments({ status: 'approved' }),
      Project.countDocuments({ status: 'approved' }),
      Plantation.find(),
      Donation.aggregate([{ $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } }]),
    ]);
    const settings = await Setting.get();
    const impact = summarizePlantations(plantations, settings.co2PerTreePerYearKg);
    res.json({
      users,
      ngos,
      projects,
      plantationsSubmitted: plantations.length,
      plantationsApproved: plantations.filter((p) => p.verificationStatus === 'approved').length,
      pendingVerifications: plantations.filter((p) => p.verificationStatus === 'pending').length,
      ...impact,
      donationsTotal: donationAgg[0]?.total || 0,
      donationsCount: donationAgg[0]?.count || 0,
    });
  } catch (err) { next(err); }
});

// Sprint 8/12: monthly time series for Chart.js dashboards
router.get('/timeseries', protect, async (req, res, next) => {
  try {
    const monthly = (dateField = '$createdAt') => ({
      $group: {
        _id: { $dateToString: { format: '%Y-%m', date: dateField } },
        count: { $sum: 1 },
      },
    });
    const [plantations, donations, treeAgg, survival] = await Promise.all([
      Plantation.aggregate([monthly(), { $sort: { _id: 1 } }]),
      Donation.aggregate([
        { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } }, total: { $sum: '$amount' } } },
        { $sort: { _id: 1 } },
      ]),
      Plantation.aggregate([
        { $match: { verificationStatus: 'approved' } },
        { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } }, trees: { $sum: '$treeCount' } } },
        { $sort: { _id: 1 } },
      ]),
      SurvivalRecord.aggregate([
        { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } }, avgRate: { $avg: '$survivalRate' } } },
        { $sort: { _id: 1 } },
      ]),
    ]);
    res.json({ plantations, donations, trees: treeAgg, survival });
  } catch (err) { next(err); }
});

// Sprint 12: AI trend forecast - projects trees planted & donations forward
router.get('/forecast', protect, async (req, res, next) => {
  try {
    const periods = Math.min(12, Math.max(1, parseInt(req.query.periods, 10) || 4));
    const [treeAgg, donationAgg] = await Promise.all([
      Plantation.aggregate([
        { $match: { verificationStatus: 'approved' } },
        { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } }, value: { $sum: '$treeCount' } } },
        { $sort: { _id: 1 } },
      ]),
      Donation.aggregate([
        { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } }, value: { $sum: '$amount' } } },
        { $sort: { _id: 1 } },
      ]),
    ]);
    const toHistory = (agg) => agg.map((a) => ({ month: a._id, value: a.value }));
    res.json({
      trees: forecastSeries(toHistory(treeAgg), periods),
      donations: forecastSeries(toHistory(donationAgg), periods),
      periods,
    });
  } catch (err) { next(err); }
});

// Sprint 12: comparative analytics across regions (NGO locations)
router.get('/regions', protect, async (req, res, next) => {
  try {
    const plantations = await Plantation.find({ verificationStatus: 'approved' }).populate('ngoId', 'location');
    const regions = {};
    for (const p of plantations) {
      const region = (p.ngoId?.location || 'Unknown').split(',')[0].trim();
      regions[region] = regions[region] || { trees: 0, plantations: 0 };
      regions[region].trees += p.treeCount;
      regions[region].plantations += 1;
    }
    res.json({ regions });
  } catch (err) { next(err); }
});

// admin verification status breakdown (project management dashboard)
router.get('/verification-breakdown', protect, authorize('admin'), async (req, res, next) => {
  try {
    const agg = await Plantation.aggregate([
      { $group: { _id: '$verificationStatus', count: { $sum: 1 } } },
    ]);
    res.json({ breakdown: Object.fromEntries(agg.map((a) => [a._id, a.count])) });
  } catch (err) { next(err); }
});

module.exports = router;
