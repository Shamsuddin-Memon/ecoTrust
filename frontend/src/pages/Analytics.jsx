import { useEffect, useState } from 'react';
import api, { errMsg } from '../api';
import { useToast } from '../toast';
import { Line, Bar, Doughnut, GREEN, GREEN_LIGHT, AMBER, PALETTE } from '../charts';

// Sprint 8 + 12: impact monitoring, reporting and analytics (Chart.js)
export default function Analytics() {
  const [overview, setOverview] = useState(null);
  const [series, setSeries] = useState(null);
  const [regions, setRegions] = useState(null);
  const [forecast, setForecast] = useState(null);
  const [survival, setSurvival] = useState(null);
  const [forecastMetric, setForecastMetric] = useState('trees');
  const [exporting, setExporting] = useState('');
  const { toast } = useToast();

  useEffect(() => {
    api.get('/stats/overview').then((r) => setOverview(r.data)).catch(() => {});
    api.get('/stats/timeseries').then((r) => setSeries(r.data)).catch(() => {});
    api.get('/stats/regions').then((r) => setRegions(r.data.regions)).catch(() => {});
    api.get('/stats/forecast?periods=4').then((r) => setForecast(r.data)).catch(() => {});
    api.get('/stats/survival-comparison').then((r) => setSurvival(r.data)).catch(() => {});
  }, []);

  async function download(kind) {
    setExporting(kind);
    try {
      const res = await api.get(`/reports/impact.${kind}`, { responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ecotrust-impact-report.${kind}`;
      a.click();
      URL.revokeObjectURL(url);
      toast(`${kind.toUpperCase()} report downloaded.`, 'success');
    } catch (err) { toast(errMsg(err), 'error'); } finally { setExporting(''); }
  }

  async function shareReport() {
    if (!overview) return;
    const summary =
      `EcoTrust Environmental Impact Summary\n` +
      `• Trees planted: ${overview.treesPlanted.toLocaleString()} (${overview.treesVerified.toLocaleString()} AI-verified)\n` +
      `• Avg survival: ${overview.avgSurvival != null ? `${overview.avgSurvival}%` : '—'}\n` +
      `• CO₂ offset: ${overview.co2Tonnes} t/yr\n` +
      `• Donations: PKR ${overview.donationsTotal.toLocaleString()} (${overview.donationsCount} contributions)\n` +
      `${window.location.href}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'EcoTrust Impact Report', text: summary, url: window.location.href });
        toast('Report shared.', 'success');
        return;
      }
    } catch (err) {
      if (err?.name === 'AbortError') return;
    }
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(summary);
      } else {
        const ta = document.createElement('textarea');
        ta.value = summary;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      toast('Report summary and link copied to clipboard.', 'success');
    } catch {
      toast('Could not copy report summary.', 'error');
    }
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
      borderColor: AMBER, backgroundColor: 'rgba(217,119,6,.15)', fill: true, tension: 0.35,
    }],
  };
  const regionData = regions && {
    labels: Object.keys(regions),
    datasets: [{
      label: 'Verified trees by region',
      data: Object.values(regions).map((r) => r.trees),
      backgroundColor: PALETTE,
    }],
  };
  const comparisonData = survival && survival.projects.length && {
    labels: survival.projects.map((p) => p.title),
    datasets: [{
      label: 'Average survival (%)',
      data: survival.projects.map((p) => p.avgSurvival ?? 0),
      backgroundColor: survival.projects.map((p) => p.belowThreshold ? '#ef4444' : p.avgSurvival == null ? '#d1d5db' : GREEN),
      borderRadius: 6,
    }],
  };

  // AI trend forecast: solid history + dashed projected line (trees or donations)
  let forecastData = null;
  let forecastNote = '';
  const activeForecast = forecast && forecast[forecastMetric];
  if (activeForecast) {
    const hist = activeForecast.history;
    const proj = activeForecast.forecast;
    const labels = [...hist.map((h) => h.month), ...proj.map((p) => p.month)];
    const histValues = hist.map((h) => h.value);
    const lastHist = histValues[histValues.length - 1] ?? null;
    const actualLabel = forecastMetric === 'trees' ? 'Trees planted (actual)' : 'Donations (PKR, actual)';
    forecastData = {
      labels,
      datasets: [
        {
          label: actualLabel,
          data: [...histValues, ...proj.map(() => null)],
          borderColor: GREEN, backgroundColor: GREEN_LIGHT, fill: true, tension: 0.35,
        },
        {
          label: 'AI forecast',
          data: [...hist.slice(0, -1).map(() => null), lastHist, ...proj.map((p) => p.value)],
          borderColor: AMBER, borderDash: [6, 4], pointStyle: 'triangle', tension: 0.35,
        },
      ],
    };
    forecastNote = activeForecast.slope > 0
      ? `Trend is rising (~${activeForecast.monthlyGrowth}% / month). Projected next ${proj.length} months shown dashed.`
      : `Projected next ${proj.length} months shown dashed (least-squares trend blended with the recent average).`;
  }

  const pctOpts = { scales: { y: { min: 0, max: 100, ticks: { callback: (v) => `${v}%` } } }, plugins: { legend: { display: false } } };

  return (
    <>
      <div className="flex between wrap">
        <div>
          <h1 className="page-title">📈 Reporting &amp; Analytics</h1>
          <p className="page-sub">Transparency dashboard with verified impact metrics for all stakeholders.</p>
        </div>
        <div className="flex wrap">
          <button className="btn ghost" onClick={shareReport}>🔗 Share</button>
          <button className="btn ghost" onClick={() => download('pdf')} disabled={!!exporting}>{exporting === 'pdf' ? 'Preparing…' : '⬇ Export PDF'}</button>
          <button className="btn ghost" onClick={() => download('xlsx')} disabled={!!exporting}>{exporting === 'xlsx' ? 'Preparing…' : '⬇ Export Excel'}</button>
        </div>
      </div>

      <div className="grid cols-4 mb1">
        <div className="stat-card"><div className="label">Trees Planted</div><div className="value">{overview.treesPlanted.toLocaleString()}</div><div className="extra">{overview.treesVerified.toLocaleString()} AI-verified</div></div>
        <div className="stat-card"><div className="label">Avg Survival</div><div className="value">{overview.avgSurvival != null ? `${overview.avgSurvival}%` : '—'}</div><div className="extra">latest follow-ups</div></div>
        <div className="stat-card"><div className="label">CO₂ Offset</div><div className="value">{overview.co2Tonnes} t/yr</div><div className="extra">survival-adjusted</div></div>
        <div className="stat-card"><div className="label">Donations</div><div className="value">PKR {overview.donationsTotal.toLocaleString()}</div><div className="extra">{overview.donationsCount} contributions</div></div>
      </div>
      <div className="grid cols-4 mb1 tight">
        <div className="stat-card info"><div className="label">Submissions</div><div className="value">{overview.plantationsSubmitted}</div><div className="extra">{overview.plantationsApproved} approved</div></div>
        <div className="stat-card"><div className="label">Pending review</div><div className="value">{overview.pendingVerifications}</div></div>
        <div className="stat-card warn"><div className="label">Mismatches</div><div className="value">{overview.mismatches}</div><div className="extra">count anomalies</div></div>
        <div className="stat-card danger"><div className="label">Rejected</div><div className="value">{overview.rejected}</div><div className="extra">fraud / irrelevant</div></div>
      </div>

      {forecastData && (
        <div className="card mb1">
          <div className="flex between wrap">
            <h3>🔮 AI Trend Forecast — {forecastMetric === 'trees' ? 'Trees Planted' : 'Donations (PKR)'}</h3>
            <div className="tabs sub" style={{ marginBottom: 0 }}>
              <button className={forecastMetric === 'trees' ? 'active' : ''} onClick={() => setForecastMetric('trees')}>Trees</button>
              <button className={forecastMetric === 'donations' ? 'active' : ''} onClick={() => setForecastMetric('donations')}>Donations</button>
            </div>
          </div>
          <p className="small muted">{forecastNote}</p>
          <Line data={forecastData} options={{ plugins: { legend: { position: 'bottom' } } }} />
        </div>
      )}

      <div className="grid cols-2">
        <div className="card"><h3>🌳 Verified trees planted per month</h3><Line data={treeData} /></div>
        <div className="card"><h3>💚 Donations per month</h3><Bar data={donationData} /></div>
        <div className="card"><h3>🍂 Seasonal survival trend</h3>
          {series.survival.length ? <Line data={survivalData} options={pctOpts} /> : <p className="muted small">No survival follow-ups recorded yet.</p>}
        </div>
        <div className="card"><h3>🗺️ Regional comparison</h3>
          {regionData && Object.keys(regions).length ? (
            <>
              <Doughnut data={regionData} />
              <table className="data mt1"><thead><tr><th>Region</th><th>Trees</th><th>Sites</th><th>Survival</th></tr></thead>
                <tbody>{Object.entries(regions).map(([name, r]) => <tr key={name}><td>{name}</td><td>{r.trees.toLocaleString()}</td><td>{r.plantations}</td><td>{r.avgSurvival != null ? `${r.avgSurvival}%` : '—'}</td></tr>)}</tbody></table>
            </>
          ) : <p className="muted small">No regional data yet.</p>}
        </div>
      </div>

      <div className="card mt1">
        <h3>🌱 Survival comparison across projects</h3>
        {comparisonData ? (
          <div className="grid cols-2">
            <Bar data={comparisonData} options={pctOpts} />
            <div className="table-wrap">
              <table className="data">
                <thead><tr><th>Project</th><th>NGO</th><th>Planted</th><th>Tracked</th><th>Alive</th><th>Survival</th></tr></thead>
                <tbody>
                  {survival.projects.map((p) => (
                    <tr key={p.projectId}>
                      <td><b>{p.title}</b></td><td>{p.ngo}</td><td>{p.planted.toLocaleString()}</td><td>{p.tracked.toLocaleString()}</td><td>{p.alive.toLocaleString()}</td>
                      <td>{p.avgSurvival != null ? <span className={`badge ${p.belowThreshold ? 'rejected' : 'approved'}`}>{p.avgSurvival}%</span> : <span className="muted">no follow-up</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="tiny muted mt1">Red bars fall below the admin low-survival threshold ({survival.threshold}%).</p>
            </div>
          </div>
        ) : <p className="muted small">No approved plantations with survival data yet.</p>}
      </div>
    </>
  );
}
