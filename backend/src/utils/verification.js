/**
 * AI verification rule engine (UC13 - Automate Decision Making).
 *
 * The AI service only *reports* (tree count, confidence, relevance). This
 * pure function turns that report plus the admin-configurable rules into the
 * approve / pending / mismatch / rejected decision, so the logic is unit
 * testable and identical for first uploads and re-uploads.
 *
 * @param {object|null} ai        response of the AI service (null = unreachable)
 * @param {number}      reported  NGO self-reported tree count
 * @param {object}      settings  Setting document (tolerancePercent, autoApprove, autoApproveMinConfidence)
 */
function decideVerification({ ai, reported, settings = {} }) {
  const tolerancePercent = Number(settings.tolerancePercent ?? 25);
  const tolerance = tolerancePercent / 100;

  if (!ai) {
    return {
      verificationStatus: 'pending',
      aiVerified: false,
      deviationPercent: null,
      aiMessage: 'AI service unavailable - queued for manual admin review.',
    };
  }

  if (ai.invalidImage) {
    return {
      verificationStatus: 'rejected',
      aiVerified: false,
      deviationPercent: null,
      aiMessage: `The uploaded file could not be analysed (${ai.message}). Submission rejected - upload a valid JPG/PNG plantation photo.`,
    };
  }

  if (!ai.relevant || !ai.treeCount) {
    return {
      verificationStatus: 'rejected',
      aiVerified: false,
      deviationPercent: null,
      aiMessage: 'No trees detected in the image. Submission rejected as irrelevant to a plantation site.',
    };
  }

  const deviation = Math.abs(ai.treeCount - reported) / reported;
  const deviationPercent = Math.round(deviation * 1000) / 10;

  if (deviation <= tolerance) {
    const autoApproved = Boolean(settings.autoApprove)
      && Number(ai.confidence) >= Number(settings.autoApproveMinConfidence ?? 0.8);
    return {
      verificationStatus: autoApproved ? 'approved' : 'pending',
      aiVerified: true,
      deviationPercent,
      aiMessage:
        `AI detected ${ai.treeCount} trees (reported ${reported}, deviation ${deviationPercent}%) - ` +
        `within the ${tolerancePercent}% tolerance.` +
        (autoApproved ? ' Auto-approved by verification rule.' : ' Awaiting admin approval.'),
    };
  }

  return {
    verificationStatus: 'mismatch',
    aiVerified: false,
    deviationPercent,
    aiMessage:
      `Reported ${reported} trees but AI detected ${ai.treeCount} ` +
      `(deviation ${deviationPercent}% exceeds the ${tolerancePercent}% tolerance). ` +
      'Please re-upload corrected evidence.',
  };
}

module.exports = { decideVerification };
