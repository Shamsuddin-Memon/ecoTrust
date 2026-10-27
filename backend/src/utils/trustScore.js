const Project = require('../models/Project');
const Plantation = require('../models/Plantation');
const SurvivalRecord = require('../models/SurvivalRecord');

/**
 * NGO trust score (Fig 5.12): 0-100 composite of
 *   - approved project track record          (max 25)
 *   - AI verification accuracy               (max 35)
 *   - verified tree volume                   (max 20)
 *   - survival outcomes                      (max 20)
 *   - minus a fraud-risk penalty for rejected / mismatched submissions (max -15)
 *
 * Pure scoring over already-loaded documents so the same formula can be
 * evaluated "as of" any past date for the trust-score trend.
 */
function scoreFrom(projects, plantations, survivalRates) {
  const approvedProjects = projects.filter((p) => p.status === 'approved').length;
  const projectScore = Math.min(25, approvedProjects * 8);

  const verified = plantations.filter((p) => p.aiTreeCount != null && p.treeCount > 0);
  let accuracyScore = 0;
  let avgAccuracy = null;
  if (verified.length) {
    const accs = verified.map((p) => {
      const diff = Math.abs(p.aiTreeCount - p.treeCount) / p.treeCount;
      return Math.max(0, 1 - diff);
    });
    avgAccuracy = accs.reduce((a, b) => a + b, 0) / accs.length;
    accuracyScore = Math.round(avgAccuracy * 35);
  }

  const approvedPlantations = plantations.filter((p) => p.verificationStatus === 'approved');
  const verifiedTrees = approvedPlantations.reduce(
    (s, p) => s + (p.aiTreeCount != null ? Math.min(p.treeCount, p.aiTreeCount) : p.treeCount), 0);
  const volumeScore = Math.min(20, Math.floor(verifiedTrees / 250));

  const fraudFlags = plantations.filter(
    (p) => p.verificationStatus === 'rejected' || p.verificationStatus === 'mismatch').length;
  const fraudPenalty = Math.min(15, fraudFlags * 5); // fraud-risk metric (scope: Trust Scoring)

  const avgSurvival = survivalRates.length
    ? survivalRates.reduce((a, b) => a + b, 0) / survivalRates.length
    : null;
  const survivalScore = avgSurvival != null ? Math.round((avgSurvival / 100) * 20) : 10;

  const score = Math.max(0, Math.min(100,
    projectScore + accuracyScore + volumeScore + survivalScore - fraudPenalty));
  const riskLevel = fraudFlags >= 3 || score < 40 ? 'high' : fraudFlags >= 1 || score < 65 ? 'medium' : 'low';

  return {
    score,
    riskLevel,
    breakdown: {
      projectScore,
      accuracyScore,
      volumeScore,
      survivalScore,
      fraudPenalty,
      fraudFlags,
      approvedProjects,
      verifiedTrees,
      totalPlantations: plantations.length,
      avgAccuracy: avgAccuracy != null ? +(avgAccuracy * 100).toFixed(1) : null,
      avgSurvival: avgSurvival != null ? +avgSurvival.toFixed(1) : null,
    },
  };
}

// latest survival rate per plantation among records up to `asOf`
function latestSurvivalRates(records, plantations, asOf) {
  const latest = {};
  for (const r of records) {
    if (asOf && r.createdAt > asOf) continue;
    const key = String(r.plantationId);
    if (!latest[key] || r.createdAt > latest[key].createdAt) latest[key] = r;
  }
  const rates = Object.values(latest).map((r) => r.survivalRate);
  if (rates.length) return rates;
  // fall back to the denormalized value on the plantation (seeded data)
  return plantations.filter((p) => p.survivalRate != null).map((p) => p.survivalRate);
}

async function loadNgoData(ngoId) {
  const [projects, plantations, records] = await Promise.all([
    Project.find({ ngoId }).lean(),
    Plantation.find({ ngoId }).lean(),
    SurvivalRecord.find({ ngoId }).lean(),
  ]);
  return { projects, plantations, records };
}

async function computeTrustScore(ngoId) {
  const { projects, plantations, records } = await loadNgoData(ngoId);
  return scoreFrom(projects, plantations, latestSurvivalRates(records, plantations));
}

// Monthly trust-score history (scope: "list trust score trends over time").
async function trustTrend(ngoId, months = 6) {
  const { projects, plantations, records } = await loadNgoData(ngoId);
  const points = [];
  const now = new Date();
  for (let i = months - 1; i >= 0; i--) {
    // end of the month `i` months ago
    const asOf = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i + 1, 0, 23, 59, 59));
    const label = `${asOf.getUTCFullYear()}-${String(asOf.getUTCMonth() + 1).padStart(2, '0')}`;
    const pr = projects.filter((p) => p.createdAt <= asOf);
    const pl = plantations.filter((p) => p.createdAt <= asOf);
    const { score } = scoreFrom(pr, pl, latestSurvivalRates(records, pl, asOf));
    points.push({ month: label, score });
  }
  return points;
}

module.exports = { computeTrustScore, trustTrend, scoreFrom };
