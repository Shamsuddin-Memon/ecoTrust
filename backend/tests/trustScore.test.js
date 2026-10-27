const test = require('node:test');
const assert = require('node:assert/strict');
const { scoreFrom } = require('../src/utils/trustScore');

const approved = (treeCount, aiTreeCount) => ({ verificationStatus: 'approved', treeCount, aiTreeCount });

test('a brand-new NGO starts at the neutral survival baseline', () => {
  const r = scoreFrom([], [], []);
  assert.equal(r.score, 10);
  assert.equal(r.breakdown.survivalScore, 10);
  assert.equal(r.riskLevel, 'high');
});

test('approved projects, accurate AI matches, volume and survival add up', () => {
  const r = scoreFrom(
    [{ status: 'approved' }, { status: 'approved' }, { status: 'pending' }],
    [approved(700, 689), approved(1400, 1438)],
    [90, 85],
  );
  assert.equal(r.breakdown.projectScore, 16);
  assert.ok(r.breakdown.accuracyScore >= 33, 'near-perfect AI agreement scores close to 35');
  assert.equal(r.breakdown.volumeScore, Math.floor((689 + 1400) / 250));
  assert.equal(r.breakdown.survivalScore, 18);
  assert.equal(r.breakdown.fraudPenalty, 0);
  assert.equal(r.riskLevel, 'low');
  assert.equal(r.score, 16 + r.breakdown.accuracyScore + 8 + 18);
});

test('rejected and mismatched submissions reduce the score and raise the risk level', () => {
  const clean = scoreFrom([{ status: 'approved' }], [approved(700, 689)], [90]);
  const flagged = scoreFrom([{ status: 'approved' }],
    [approved(700, 689), { verificationStatus: 'mismatch', treeCount: 3000, aiTreeCount: 1338 }], [90]);
  assert.ok(flagged.score < clean.score);
  assert.equal(flagged.breakdown.fraudFlags, 1);
  assert.equal(flagged.breakdown.fraudPenalty, 5);
  assert.notEqual(flagged.riskLevel, 'low');
});

test('score is clamped to the 0-100 range', () => {
  const r = scoreFrom(
    Array.from({ length: 10 }, () => ({ status: 'approved' })),
    Array.from({ length: 10 }, () => approved(5000, 5000)),
    [100],
  );
  assert.equal(r.score, 100);
});
