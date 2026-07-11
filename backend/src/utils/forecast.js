/**
 * Lightweight time-series forecasting for the analytics dashboard.
 *
 * Fits an ordinary-least-squares linear trend to the monthly history and
 * projects it forward, blended with the recent average so a short/noisy
 * history still yields a sensible, non-negative projection. This is the
 * "AI trend forecast" surfaced on the reporting dashboard (SRS: trend
 * forecasting using AI models).
 */

// add `n` months to a "YYYY-MM" label
function addMonths(label, n) {
  const [y, m] = label.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

// least-squares slope/intercept for points (x = 0..n-1, y = values)
function linearFit(values) {
  const n = values.length;
  if (n === 0) return { slope: 0, intercept: 0 };
  if (n === 1) return { slope: 0, intercept: values[0] };
  const xs = values.map((_, i) => i);
  const meanX = xs.reduce((a, b) => a + b, 0) / n;
  const meanY = values.reduce((a, b) => a + b, 0) / n;
  let num = 0, den = 0;
  for (let i = 0; i < n; i++) { num += (xs[i] - meanX) * (values[i] - meanY); den += (xs[i] - meanX) ** 2; }
  const slope = den === 0 ? 0 : num / den;
  return { slope, intercept: meanY - slope * meanX };
}

/**
 * @param {Array<{month:string, value:number}>} history  ascending by month
 * @param {number} periods  months to project
 * @returns {{history: Array, forecast: Array, slope:number, monthlyGrowth:number}}
 */
function forecastSeries(history, periods = 4) {
  const values = history.map((h) => h.value);
  const { slope, intercept } = linearFit(values);
  const n = values.length;
  const recentAvg = values.length
    ? values.slice(-3).reduce((a, b) => a + b, 0) / Math.min(3, values.length)
    : 0;

  const forecast = [];
  let lastLabel = history.length ? history[history.length - 1].month : null;
  for (let i = 1; i <= periods; i++) {
    const trend = slope * (n - 1 + i) + intercept;
    // blend trend with recent average to damp overshoot on short series
    const blended = Math.max(0, Math.round(0.7 * trend + 0.3 * recentAvg));
    lastLabel = lastLabel ? addMonths(lastLabel, 1) : `${i}`;
    forecast.push({ month: lastLabel, value: blended, forecast: true });
  }
  return {
    history,
    forecast,
    slope: Math.round(slope * 10) / 10,
    monthlyGrowth: recentAvg ? Math.round((slope / recentAvg) * 100) : 0,
  };
}

module.exports = { forecastSeries };
