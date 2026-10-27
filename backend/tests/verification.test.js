const test = require('node:test');
const assert = require('node:assert/strict');
const { decideVerification } = require('../src/utils/verification');

const settings = { tolerancePercent: 25, autoApprove: false, autoApproveMinConfidence: 0.8 };

test('AI unreachable -> pending manual review', () => {
  const d = decideVerification({ ai: null, reported: 500, settings });
  assert.equal(d.verificationStatus, 'pending');
  assert.equal(d.aiVerified, false);
  assert.match(d.aiMessage, /unavailable/i);
});

test('irrelevant image (no vegetation) -> rejected', () => {
  const d = decideVerification({ ai: { relevant: false, treeCount: 0, confidence: 0.95 }, reported: 500, settings });
  assert.equal(d.verificationStatus, 'rejected');
  assert.match(d.aiMessage, /No trees detected/);
});

test('zero trees detected is treated as irrelevant', () => {
  const d = decideVerification({ ai: { relevant: true, treeCount: 0, confidence: 0.9 }, reported: 10, settings });
  assert.equal(d.verificationStatus, 'rejected');
});

test('within tolerance -> verified, pending admin approval', () => {
  const d = decideVerification({ ai: { relevant: true, treeCount: 690, confidence: 0.9 }, reported: 700, settings });
  assert.equal(d.verificationStatus, 'pending');
  assert.equal(d.aiVerified, true);
  assert.equal(d.deviationPercent, 1.4);
  assert.match(d.aiMessage, /within the 25% tolerance/);
});

test('exactly on the tolerance boundary still passes', () => {
  const d = decideVerification({ ai: { relevant: true, treeCount: 750, confidence: 0.9 }, reported: 1000, settings });
  assert.equal(d.verificationStatus, 'pending');
  assert.equal(d.aiVerified, true);
});

test('large mismatch -> mismatch with re-upload request', () => {
  const d = decideVerification({ ai: { relevant: true, treeCount: 1300, confidence: 0.9 }, reported: 3000, settings });
  assert.equal(d.verificationStatus, 'mismatch');
  assert.equal(d.aiVerified, false);
  assert.equal(d.deviationPercent, 56.7);
  assert.match(d.aiMessage, /re-upload/i);
});

test('auto-approve rule approves confident matches (UC13)', () => {
  const auto = { ...settings, autoApprove: true };
  const d = decideVerification({ ai: { relevant: true, treeCount: 980, confidence: 0.91 }, reported: 1000, settings: auto });
  assert.equal(d.verificationStatus, 'approved');
  assert.match(d.aiMessage, /Auto-approved/);
});

test('auto-approve rule does not fire below the confidence floor', () => {
  const auto = { ...settings, autoApprove: true, autoApproveMinConfidence: 0.95 };
  const d = decideVerification({ ai: { relevant: true, treeCount: 980, confidence: 0.91 }, reported: 1000, settings: auto });
  assert.equal(d.verificationStatus, 'pending');
  assert.equal(d.aiVerified, true);
});

test('admin can tighten the tolerance', () => {
  const strict = { ...settings, tolerancePercent: 5 };
  const d = decideVerification({ ai: { relevant: true, treeCount: 900, confidence: 0.9 }, reported: 1000, settings: strict });
  assert.equal(d.verificationStatus, 'mismatch');
});

test('corrupt or unsupported image reported by the AI service -> rejected', () => {
  const d = decideVerification({ ai: { invalidImage: true, relevant: false, treeCount: 0, message: 'Unsupported or corrupt image' }, reported: 50, settings });
  assert.equal(d.verificationStatus, 'rejected');
  assert.match(d.aiMessage, /could not be analysed/);
});
