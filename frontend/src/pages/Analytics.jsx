import { useEffect, useState } from 'react';
import api from '../api';
import { useAuth } from '../auth';
import { Line, Bar, Doughnut, GREEN, GREEN_LIGHT, AMBER } from '../charts';

// Sprint 8 + 12: impact monitoring, reporting and analytics (Chart.js)
export default function Analytics() {
  const { user } = useAuth();
  const [overview, setOverview] = useState(null);
  const [series, setSeries] = useState(null);
  const [regions, setRegions] = useState(null);
  const [forecast, setForecast] = useState(null);

  useEffect(() => {
    api.get('/stats/overview').then((r) => setOverview(r.data)).catch(() => {});
    api.get('/stats/timeseries').then((r) => setSeries(r.data)).catch(() => {});
    api.get('/stats/regions').then((r) => setRegions(r.data.regions)).catch(() => {});
    api.get('/stats/forecast?periods=4').then((r) => setForecast(r.data)).catch(() => {});
  }, []);

  async function download(kind) {
    const res = await api.get(`/reports/impact.${kind}`, { responseType: 'blob' });
    const url = URL.createObjectURL(res.data);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ecotrust-impact-report.${kind}`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (!overview || !series) return <div className="page-loading">Loading analytics…</div>;

  const treeData = {
    labels: series.trees.map((t) => t._id),
    datasets: [{
      label: 'Verified trees planted',
      data: series.trees.map((t) => t.trees),
      borderColor: GREEN, backgroundColor: GREEN_LIGHT, fill: true, tension: 0.35,
    }],
  };
  const donationData = {
    labels: series.donations.map((d) => d._id),
    datasets: [{
      label: 'Donations (PKR)',
      data: series.donations.map((d) => d.total),
      backgroundColor: GREEN,
      borderRadius: 6,
    }],
  };
  const survivalData = {
    labels: series.survival.map((s) => s._id),
    datasets: [{
      label: 'Average survival rate (%)',
      data: series.survival.map((s) => Math.round(s.avgRate * 10) / 10),
      borderColor: '#d97706', backgroundColor: 'rgba(217,119,6,.15)', fill: true, tension: 0.35,
    }],
  };
  const regionData = regions && {
    labels: Object.keys(regions),
    datasets: [{
      label: 'Verified trees by region',
      data: Object.values(regions).map((r) => r.trees),
      backgroundColor: ['#16a34a', '#22c55e', '#4ade80', '#86efac', '#15803d', '#166534'],
    }],
  };

  // AI trend forecast: solid history + dashed projected line
  let forecastData = null;
  let forecastNote = '';
  if (forecast && forecast.trees) {
    const hist = forecast.trees.history;
    const proj = forecast.trees.forecast;
    const labels = [...hist.map((h) => h.month), ...proj.map((p) => p.month)];
    const histValues = hist.map((h) => h.value);
    const lastHist = histValues[histValues.length - 1] ?? null;
    forecastData = {
      labels,
      datasets: [
        {
          label: 'Trees planted (actual)',
          data: [...histValues, ...proj.map(() => null)],
          borderColor: GREEN, backgroundColor: GREEN_LIGHT, fill: true, tension: 0.35,
        },
        {
          label: 'AI forecast',
          // connect from the last actual point into the projection
          data: [...hist.slice(0, -1).map(() => null), lastHist, ...proj.map((p) => p.value)],
          borderColor: AMBER, borderDash: [6, 4], pointStyle: 'triangle', tension: 0.35,
        },
      ],
    };
    forecastNote = forecast.trees.slope > 0
      ? `Trend is rising (~${forecast.trees.monthlyGrowth}% / month). Projected next ${proj.length} months shown dashed.`
      : `Projected next ${proj.length} months shown dashed.`;
  }

  return (
    <>
      <div className="flex between wrap">
        <div>
          <h1 className="page-title">📈 Reporting &amp; Analytics</h1>
          <p className="page-sub">Transparency dashboard with verified impact metrics for all stakeholders.</p>
        </div>
        <div className="flex">
          <button className="btn ghost" onClick={() => download('pdf')}>⬇ Export PDF</button>
          <button className="btn ghost" onClick={() => download('xlsx')}>⬇ Export Excel</button>
        </div>
      </div>

      <div className="grid cols-4 mb1">
        <div className="stat-card"><div className="label">Trees Planted</div><div className="value">{overview.treesPlanted.toLocaleString()}</div><div className="extra">{overview.treesVerified.toLocaleString()} AI-verified</div></div>
        <div className="stat-card"><div className="label">Avg Survival</div><div className="value">{overview.avgSurvival != null ? `${overview.avgSurvival}%` : '—'}</div></div>
        <div className="stat-card"><div className="label">CO₂ Offset</div><div className="value">{overview.co2Tonnes} t/yr</div><div className="extra">survival-adjusted</div></div>
        <div className="stat-card"><div className="label">Donations</div><div className="value">PKR {overview.donationsTotal.toLocaleString()}</div><div className="extra">{overview.donationsCount} contributions</div></div>
      </div>

      {forecastData && (
        <div className="card mb1">
          <h3>🔮 AI Trend Forecast — Trees Planted</h3>
          <p className="small muted">{forecastNote}</p>
          <Line data={forecastData} options={{ plugins: { legend: { position: 'bottom' } } }} />
        </div>
      )}

      <div className="grid cols-2">
        <div className="card"><h3>🌳 Verified trees planted per month</h3><Line data={treeData} /></div>
        <div className="card"><h3>💚 Donations per month</h3><Bar data={donationData} /></div>
        <div className="card"><h3>🍂 Seasonal survival trend</h3>
          {series.survival.length ? <Line data={survivalData} /> : <p className="muted small">No survival follow-ups recorded yet.</p>}
        </div>
        <div className="card"><h3>🗺️ Regional comparison</h3>
          {regionData && Object.keys(regions).length ? <Doughnut data={regionData} /> : <p className="muted small">No regional data yet.</p>}
        </div>
      </div>
    </>
  );
}
