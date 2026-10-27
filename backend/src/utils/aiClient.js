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
    if (res.status === 400 || res.status === 413 || res.status === 415) {
      // the service is up but the file itself is unusable (corrupt / unsupported / too large)
      const body = await res.json().catch(() => ({}));
      return {
        relevant: false, treeCount: 0, confidence: 1, vegetationCoverage: 0,
        method: 'validation', invalidImage: true,
        message: body.detail || 'The uploaded image could not be analysed.',
      };
    }
    if (!res.ok) throw new Error(`AI service responded ${res.status}`);
    return await res.json();
  } catch (err) {
    console.error('AI service unavailable:', err.message);
    return null;
  }
}

// Health probe used by the admin "System Health" panel.
async function aiHealth() {
  const started = Date.now();
  try {
    const res = await fetch(`${AI_SERVICE_URL}/health`, { signal: AbortSignal.timeout(5000) });
    const body = res.ok ? await res.json() : null;
    return { reachable: res.ok, latencyMs: Date.now() - started, url: AI_SERVICE_URL, ...(body || {}) };
  } catch (err) {
    return { reachable: false, latencyMs: Date.now() - started, url: AI_SERVICE_URL, error: err.message };
  }
}

module.exports = { detectTrees, aiHealth, AI_SERVICE_URL };
