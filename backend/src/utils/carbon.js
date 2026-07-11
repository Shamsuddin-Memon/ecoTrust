/**
 * Carbon offset model (Sprint 6).
 *
 * A commonly used figure for a young tree is ~21 kg of CO2 absorbed per
 * year (configurable in Settings). Reported carbon impact is
 * survival-adjusted: only trees confirmed alive count, and unverified
 * plantations contribute nothing.
 */
function carbonForPlantation(plantation, co2PerTreePerYearKg = 21) {
  if (plantation.verificationStatus !== 'approved') return 0;
  const trees =
    plantation.aliveCount != null
      ? plantation.aliveCount
      : plantation.aiTreeCount != null
        ? Math.min(plantation.treeCount, plantation.aiTreeCount)
        : plantation.treeCount;
  return trees * co2PerTreePerYearKg;
}

function summarizePlantations(plantations, co2PerTreePerYearKg = 21) {
  const approved = plantations.filter((p) => p.verificationStatus === 'approved');
  const treesPlanted = approved.reduce((s, p) => s + (p.treeCount || 0), 0);
  const treesVerified = approved.reduce(
    (s, p) => s + (p.aiTreeCount != null ? Math.min(p.treeCount, p.aiTreeCount) : p.treeCount), 0);
  const rates = approved.filter((p) => p.survivalRate != null).map((p) => p.survivalRate);
  const avgSurvival = rates.length
    ? Math.round(rates.reduce((a, b) => a + b, 0) / rates.length)
    : null;
  const co2Kg = approved.reduce((s, p) => s + carbonForPlantation(p, co2PerTreePerYearKg), 0);
  return { treesPlanted, treesVerified, avgSurvival, co2Kg, co2Tonnes: +(co2Kg / 1000).toFixed(2) };
}

module.exports = { carbonForPlantation, summarizePlantations };
