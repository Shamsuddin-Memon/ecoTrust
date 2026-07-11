const fs = require('fs');
const path = require('path');

const AI_SERVICE_URL = process.env.AI_SERVICE_URL || 'http://localhost:8001';

/**
 * Send an uploaded plantation image to the AI verification service.
 * Uses Node 18+ global fetch/FormData/Blob.
 * Returns the AI result, or null when the service is unreachable
 * (verification then falls back to manual admin review).
 */
async function detectTrees(filePath, mimeType) {
  try {
    const buffer = fs.readFileSync(filePath);
    const form = new FormData();
    form.append('image', new Blob([buffer], { type: mimeType }), path.basename(filePath));
    const res = await fetch(`${AI_SERVICE_URL}/detect`, {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(120000),
    });
    if (!res.ok) throw new Error(`AI service responded ${res.status}`);
    return await res.json();
  } catch (err) {
    console.error('AI service unavailable:', err.message);
    return null;
  }
}

module.exports = { detectTrees, AI_SERVICE_URL };
