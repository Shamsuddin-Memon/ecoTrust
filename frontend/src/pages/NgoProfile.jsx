import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import api, { errMsg } from '../api';
import { Line, GREEN, GREEN_LIGHT } from '../charts';

const RISK_TEXT = { low: 'Low fraud risk', medium: 'Medium fraud risk', high: 'High fraud risk' };

// Figs 5.12 / 5.13: public NGO profile with trust score breakdown + trend
export default function NgoProfile() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get(`/ngos/${id}`).then((r) => setData(r.data)).catch((e) => setError(errMsg(e)));
  }, [id]);

  if (!data) return <div className="page-loading">{error || 'Loading…'}</div>;
  const { ngo, projects, trust, trend = [] } = data;
  const b = trust.breakdown;
  const delta = trend.length >= 2 ? trend[trend.length - 1].score - trend[0].score : 0;

  const trendData = {
    labels: trend.map((t) => t.month),
    datasets: [{ label: 'Trust score', data: trend.map((t) => t.score), borderColor: GREEN, backgroundColor: GREEN_LIGHT, fill: true, tension: 0.35 }],
  };

  return (
    <>
      <div className="flex between wrap">
        <div>
          <h1 className="page-title">{ngo.name} {ngo.status === 'approved' && <span className="badge verified">Verified NGO</span>}</h1>
          <p className="page-sub">{ngo.location} · {ngo.contact}</p>
        </div>
        <span className={`badge ${trust.riskLevel}`} title="Fraud-risk assessment derived from rejected / mismatched submissions and the trust score">{RISK_TEXT[trust.riskLevel]}</span>
      </div>

      <div className="grid cols-2 mb1">
        <div className="card">
          <h3>Mission</h3>
          <p className="small">{ngo.mission}</p>
          <p className="small muted mt1">Partner since {new Date(ngo.createdAt).toLocaleDateString()} · {projects.length} project{projects.length !== 1 ? 's' : ''} · {b.totalPlantations} plantation record{b.totalPlantations !== 1 ? 's' : ''}</p>
          <h3 className="mt2">📈 Trust score trend (6 months)</h3>
          {trend.length ? (
            <>
              <Line data={trendData} options={{ scales: { y: { min: 0, max: 100 } }, plugins: { legend: { display: false } } }} />
              <p className="tiny muted mt1">{delta > 0 ? `▲ up ${delta} points` : delta < 0 ? `▼ down ${Math.abs(delta)} points` : 'Stable'} over the period. Recomputed from the NGO's history at the end of each month.</p>
            </>
          ) : <p className="muted small">No history yet.</p>}
        </div>
        <div className="card">
          <h3>🏅 Trust Score</h3>
          <div className="flex start" style={{ gap: '1.6rem' }}>
            <div className="score-ring" style={{ '--pct': trust.score }}>
              <div>{trust.score}<span>/ 100</span></div>
            </div>
            <div className="small" style={{ flex: 1 }}>
              <div className="flex between"><span>Approved projects ({b.approvedProjects})</span><b>{b.projectScore}/25</b></div>
              <div className="meter"><div style={{ width: `${(b.projectScore / 25) * 100}%` }} /></div>
              <div className="flex between mt1"><span>AI verification accuracy {b.avgAccuracy != null ? `(${b.avgAccuracy}%)` : ''}</span><b>{b.accuracyScore}/35</b></div>
              <div className="meter"><div style={{ width: `${(b.accuracyScore / 35) * 100}%` }} /></div>
              <div className="flex between mt1"><span>Verified trees ({b.verifiedTrees.toLocaleString()})</span><b>{b.volumeScore}/20</b></div>
              <div className="meter"><div style={{ width: `${(b.volumeScore / 20) * 100}%` }} /></div>
              <div className="flex between mt1"><span>Survival outcomes {b.avgSurvival != null ? `(${b.avgSurvival}%)` : ''}</span><b>{b.survivalScore}/20</b></div>
              <div className="meter"><div style={{ width: `${(b.survivalScore / 20) * 100}%` }} /></div>
              <div className="flex between mt1" style={{ color: b.fraudPenalty ? 'var(--danger)' : undefined }}><span>Fraud-risk penalty ({b.fraudFlags} flagged submission{b.fraudFlags !== 1 ? 's' : ''})</span><b>−{b.fraudPenalty}</b></div>
              <p className="muted mt1">Donor confidence index: automatically calculated from approved projects, AI verification accuracy, verified tree volume, survival outcomes and fraud flags.</p>
            </div>
          </div>
        </div>
      </div>

      <h2 className="section-title">Projects by {ngo.name}</h2>
      <div className="table-wrap card">
        <table className="data">
          <thead><tr><th>Project</th><th>Category</th><th>Target Funding</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {projects.map((p) => (
              <tr key={p._id}>
                <td><b>{p.title}</b></td>
                <td>{p.category}</td>
                <td>PKR {p.targetFunding.toLocaleString()}</td>
                <td><span className={`badge ${p.status}`}>{p.status}</span></td>
                <td><Link to={`/projects/${p._id}`} className="btn small ghost">View</Link></td>
              </tr>
            ))}
            {projects.length === 0 && <tr><td colSpan={5} className="muted">No projects yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
