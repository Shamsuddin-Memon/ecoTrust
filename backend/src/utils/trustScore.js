const Project = require('../models/Project');
const Plantation = require('../models/Plantation');

/**
 * NGO trust score (Sprint / Fig 5.12): 0-100 composite of
 *   - approved project track record          (max 25)
 *   - AI verification accuracy               (max 35)
 *   - verified tree volume                   (max 20)
 *   - survival outcomes                      (max 20)
 */
async function computeTrustScore(ngoId) {
  const projects = await Project.find({ ngoId });
  const plantations = await Plantation.find({ ngoId });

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

  const rates = plantations.filter((p) => p.survivalRate != null).map((p) => p.survivalRate);
  const avgSurvival = rates.length ? rates.reduce((a, b) => a + b, 0) / rates.length : null;
  const survivalScore = avgSurvival != null ? Math.round((avgSurvival / 100) * 20) : 10;

  const score = Math.min(100, projectScore + accuracyScore + volumeScore + survivalScore);

  return {
    score,
    breakdown: {
      projectScore,
      accuracyScore,
      volumeScore,
      survivalScore,
      approvedProjects,
      verifiedTrees,
      avgAccuracy: avgAccuracy != null ? +(avgAccuracy * 100).toFixed(1) : null,
      avgSurvival: avgSurvival != null ? +avgSurvival.toFixed(1) : null,
    },
  };
}

module.exports = { computeTrustScore };
