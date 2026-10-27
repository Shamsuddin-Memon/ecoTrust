const test = require('node:test');
const assert = require('node:assert/strict');
const { carbonForPlantation, summarizePlantations } = require('../src/utils/carbon');

test('unapproved plantations contribute no carbon', () => {
  assert.equal(carbonForPlantation({ verificationStatus: 'pending', treeCount: 1000 }), 0);
  assert.equal(carbonForPlantation({ verificationStatus: 'mismatch', treeCount: 1000 }), 0);
});

test('carbon uses the survival-adjusted alive count when available', () => {
  const p = { verificationStatus: 'approved', treeCount: 1000, aiTreeCount: 950, aliveCount: 900 };
  assert.equal(carbonForPlantation(p, 21), 900 * 21);
});

test('carbon uses the smaller of reported and AI count without a follow-up', () => {
  const p = { verificationStatus: 'approved', treeCount: 1000, aiTreeCount: 950 };
  assert.equal(carbonForPlantation(p, 21), 950 * 21);
  assert.equal(carbonForPlantation({ verificationStatus: 'approved', treeCount: 1000, aiTreeCount: 1200 }, 21), 1000 * 21);
});

test('summary aggregates planted/verified trees, survival and CO2 tonnes', () => {
  const s = summarizePlantations([
    { verificationStatus: 'approved', treeCount: 700, aiTreeCount: 689, aliveCount: 630, survivalRate: 90 },
    { verificationStatus: 'approved', treeCount: 1400, aiTreeCount: 1438, aliveCount: 1190, survivalRate: 85 },
    { verificationStatus: 'pending', treeCount: 1000, aiTreeCount: 1038 },
  ], 21);
  assert.equal(s.treesPlanted, 2100);
  assert.equal(s.treesVerified, 689 + 1400);
  assert.equal(s.avgSurvival, 88);
  assert.equal(s.co2Kg, (630 + 1190) * 21);
  assert.equal(s.co2Tonnes, +(((630 + 1190) * 21) / 1000).toFixed(2));
});
