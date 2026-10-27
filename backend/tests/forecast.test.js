const test = require('node:test');
const assert = require('node:assert/strict');
const { forecastSeries } = require('../src/utils/forecast');

test('empty history yields zero forecasts with placeholder labels', () => {
  const f = forecastSeries([], 3);
  assert.equal(f.forecast.length, 3);
  assert.ok(f.forecast.every((p) => p.value === 0 && p.forecast === true));
});

test('rising trend projects upward and continues the month labels', () => {
  const history = [
    { month: '2026-01', value: 100 }, { month: '2026-02', value: 200 },
    { month: '2026-03', value: 300 }, { month: '2026-04', value: 400 },
  ];
  const f = forecastSeries(history, 2);
  assert.deepEqual(f.forecast.map((p) => p.month), ['2026-05', '2026-06']);
  assert.ok(f.forecast[0].value > 400, 'first projection should exceed last actual');
  assert.ok(f.forecast[1].value > f.forecast[0].value);
  assert.ok(f.slope > 0);
});

test('year boundary is handled when adding months', () => {
  const f = forecastSeries([{ month: '2025-11', value: 10 }, { month: '2025-12', value: 12 }], 2);
  assert.deepEqual(f.forecast.map((p) => p.month), ['2026-01', '2026-02']);
});

test('projections never go negative on a falling trend', () => {
  const f = forecastSeries([{ month: '2026-01', value: 50 }, { month: '2026-02', value: 5 }], 4);
  assert.ok(f.forecast.every((p) => p.value >= 0));
});
