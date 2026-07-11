const express = require('express');
const PDFDocument = require('pdfkit');
const ExcelJS = require('exceljs');
const Plantation = require('../models/Plantation');
const Project = require('../models/Project');
const Ngo = require('../models/Ngo');
const Donation = require('../models/Donation');
const Setting = require('../models/Setting');
const { protect } = require('../middleware/auth');
const { summarizePlantations, carbonForPlantation } = require('../utils/carbon');
const { logAction } = require('../middleware/audit');

const router = express.Router();

async function gatherReportData() {
  const [plantations, projects, ngos, donations, settings] = await Promise.all([
    Plantation.find().populate('projectId', 'title').populate('ngoId', 'name location'),
    Project.find({ status: 'approved' }).populate('ngoId', 'name'),
    Ngo.find({ status: 'approved' }),
    Donation.aggregate([{ $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } }]),
    Setting.get(),
  ]);
  const impact = summarizePlantations(plantations, settings.co2PerTreePerYearKg);
  return { plantations, projects, ngos, donations: donations[0] || { total: 0, count: 0 }, impact, settings };
}

// Sprint 12: PDF environmental impact report
router.get('/impact.pdf', protect, async (req, res, next) => {
  try {
    const { plantations, projects, ngos, donations, impact, settings } = await gatherReportData();
    await logAction(req, 'REPORT_EXPORT', 'PDF impact report');

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename=ecotrust-impact-report.pdf');
    const doc = new PDFDocument({ margin: 40 });
    doc.pipe(res);

    doc.fontSize(20).fillColor('#166534').text('EcoTrust Carbon Footprint Optimizer', { align: 'center' });
    doc.fontSize(13).fillColor('#333').text('Environmental Impact Report', { align: 'center' });
    doc.fontSize(9).fillColor('#666').text(`Generated ${new Date().toLocaleString()}`, { align: 'center' });
    doc.moveDown(1.5);

    doc.fontSize(13).fillColor('#166534').text('Platform Summary');
    doc.moveDown(0.4);
    doc.fontSize(10).fillColor('#111');
    const lines = [
      `Verified NGO partners: ${ngos.length}`,
      `Approved projects: ${projects.length}`,
      `Trees planted (approved submissions): ${impact.treesPlanted.toLocaleString()}`,
      `Trees verified by AI: ${impact.treesVerified.toLocaleString()}`,
      `Average survival rate: ${impact.avgSurvival != null ? impact.avgSurvival + '%' : 'no follow-ups yet'}`,
      `Estimated CO2 offset: ${impact.co2Tonnes} tonnes/year (${settings.co2PerTreePerYearKg} kg/tree/year, survival-adjusted)`,
      `Donations recorded: ${donations.count} totalling PKR ${donations.total.toLocaleString()}`,
    ];
    lines.forEach((l) => doc.text(`  •  ${l}`));
    doc.moveDown(1);

    doc.fontSize(13).fillColor('#166534').text('Plantation Verification Ledger');
    doc.moveDown(0.4);
    doc.fontSize(8.5).fillColor('#111');
    plantations.slice(0, 60).forEach((p) => {
      doc.text(
        `${p.createdAt.toISOString().slice(0, 10)}  |  ${p.ngoId?.name || '-'}  |  ` +
        `${p.projectId?.title || '-'}  |  reported ${p.treeCount}, AI ${p.aiTreeCount ?? 'n/a'}  |  ` +
        `${p.verificationStatus.toUpperCase()}  |  CO2 ${carbonForPlantation(p, settings.co2PerTreePerYearKg)} kg/yr`);
    });
    if (plantations.length > 60) doc.text(`... and ${plantations.length - 60} more records`);

    doc.end();
  } catch (err) { next(err); }
});

// Sprint 12: Excel export
router.get('/impact.xlsx', protect, async (req, res, next) => {
  try {
    const { plantations, projects, ngos, donations, impact, settings } = await gatherReportData();
    await logAction(req, 'REPORT_EXPORT', 'Excel impact report');

    const wb = new ExcelJS.Workbook();
    const summary = wb.addWorksheet('Summary');
    summary.columns = [{ header: 'Metric', key: 'm', width: 40 }, { header: 'Value', key: 'v', width: 30 }];
    summary.addRows([
      { m: 'Verified NGO partners', v: ngos.length },
      { m: 'Approved projects', v: projects.length },
      { m: 'Trees planted', v: impact.treesPlanted },
      { m: 'Trees verified by AI', v: impact.treesVerified },
      { m: 'Average survival rate (%)', v: impact.avgSurvival ?? 'n/a' },
      { m: 'Estimated CO2 offset (tonnes/year)', v: impact.co2Tonnes },
      { m: 'Donations total (PKR)', v: donations.total },
    ]);
    summary.getRow(1).font = { bold: true };

    const ws = wb.addWorksheet('Plantations');
    ws.columns = [
      { header: 'Date', key: 'date', width: 12 },
      { header: 'NGO', key: 'ngo', width: 24 },
      { header: 'Project', key: 'project', width: 28 },
      { header: 'Reported Trees', key: 'reported', width: 15 },
      { header: 'AI Count', key: 'ai', width: 12 },
      { header: 'Confidence', key: 'conf', width: 12 },
      { header: 'Status', key: 'status', width: 12 },
      { header: 'Survival %', key: 'survival', width: 12 },
      { header: 'Latitude', key: 'lat', width: 12 },
      { header: 'Longitude', key: 'lng', width: 12 },
      { header: 'CO2 kg/yr', key: 'co2', width: 12 },
    ];
    ws.getRow(1).font = { bold: true };
    plantations.forEach((p) => ws.addRow({
      date: p.createdAt.toISOString().slice(0, 10),
      ngo: p.ngoId?.name || '-',
      project: p.projectId?.title || '-',
      reported: p.treeCount,
      ai: p.aiTreeCount ?? 'n/a',
      conf: p.confidenceScore ?? 'n/a',
      status: p.verificationStatus,
      survival: p.survivalRate ?? 'n/a',
      lat: p.latitude,
      lng: p.longitude,
      co2: carbonForPlantation(p, settings.co2PerTreePerYearKg),
    }));

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename=ecotrust-impact-report.xlsx');
    await wb.xlsx.write(res);
    res.end();
  } catch (err) { next(err); }
});

module.exports = router;
