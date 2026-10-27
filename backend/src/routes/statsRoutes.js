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
const { computeTrustScore, trustTrend } = require('../utils/trustScore');

const router = express.Router();

// Public highlights for the landing page (no auth required)
router.get('/public', async (req, res, next) => {
  try {
    const [ngos, projects, plantations, donationAgg] = await Promise.all([
      Ngo.countDocuments({ status: 'approved' }),
      Project.countDocuments({ status: 'approved' }),
      Plantation.find({ verificationStatus: 'approved' }).select('treeCount survivalRate aiTreeCount aliveCount'),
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
    const byStatus = (s) => plantations.filter((p) => p.verificationStatus === s).length;
    res.json({
      users,
      ngos,
      projects,
      plantationsSubmitted: plantations.length,
      plantationsApproved: byStatus('approved'),
      pendingVerifications: byStatus('pending'),
      mismatches: byStatus('mismatch'),
      rejected: byStatus('rejected'),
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
      regions[region] = regions[region] || { trees: 0, plantations: 0, survivalRates: [] };
      regions[region].trees += p.treeCount;
      regions[region].plantations += 1;
      if (p.survivalRate != null) regions[region].survivalRates.push(p.survivalRate);
    }
    for (const r of Object.values(regions)) {
      r.avgSurvival = r.survivalRates.length
        ? Math.round(r.survivalRates.reduce((a, b) => a + b, 0) / r.survivalRates.length) : null;
      delete r.survivalRates;
    }
    res.json({ regions });
  } catch (err) { next(err); }
});

// Survival tracking: comparative analysis across projects
router.get('/survival-comparison', protect, async (req, res, next) => {
  try {
    const plantations = await Plantation.find({ verificationStatus: 'approved' })
      .populate('projectId', 'title').populate('ngoId', 'name');
    const projects = {};
    for (const p of plantations) {
      const key = String(p.projectId?._id || 'unknown');
      projects[key] = projects[key] || {
        projectId: key, title: p.projectId?.title || 'Unknown', ngo: p.ngoId?.name || '-',
        planted: 0, alive: 0, tracked: 0, plantations: 0, rates: [],
      };
      const row = projects[key];
      row.planted += p.treeCount;
      row.plantations += 1;
      if (p.survivalRate != null) {
        row.rates.push(p.survivalRate);
        row.alive += p.aliveCount || 0;
        row.tracked += p.treeCount;
      }
    }
    const settings = await Setting.get();
    const rows = Object.values(projects).map((r) => ({
      ...r,
      avgSurvival: r.rates.length ? Math.round((r.rates.reduce((a, b) => a + b, 0) / r.rates.length) * 10) / 10 : null,
      belowThreshold: r.rates.length ? r.rates.some((x) => x < settings.lowSurvivalThreshold) : false,
      rates: undefined,
    })).sort((a, b) => (b.avgSurvival ?? -1) - (a.avgSurvival ?? -1));
    res.json({ projects: rows, threshold: settings.lowSurvivalThreshold });
  } catch (err) { next(err); }
});

// Trust score trend for an NGO (scope: "list trust score trends over time")
router.get('/trust-trend/:ngoId', protect, async (req, res, next) => {
  try {
    const months = Math.min(12, Math.max(3, parseInt(req.query.months, 10) || 6));
    const [trend, current] = await Promise.all([
      trustTrend(req.params.ngoId, months),
      computeTrustScore(req.params.ngoId),
    ]);
    res.json({ trend, current });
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
