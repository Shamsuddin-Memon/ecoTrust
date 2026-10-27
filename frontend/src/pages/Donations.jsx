import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api';

// Sprint 7: donor contribution history with impact mapping
export default function Donations() {
  const [data, setData] = useState(null);

  useEffect(() => {
    api.get('/donations/mine').then((r) => setData(r.data)).catch(() => {});
  }, []);

  if (!data) return <div className="page-loading">Loading…</div>;
  const { donations, total, impact, projectsSupported, perProject = [] } = data;

  return (
    <>
      <h1 className="page-title">My Donations</h1>
      <p className="page-sub">Every contribution is mapped to verified plantation outcomes.</p>

      <div className="grid cols-4 mb1">
        <div className="stat-card"><div className="label">Total Contributed</div><div className="value">PKR {total.toLocaleString()}</div></div>
        <div className="stat-card"><div className="label">Projects Supported</div><div className="value">{projectsSupported}</div></div>
        <div className="stat-card"><div className="label">Trees in Funded Projects</div><div className="value">{impact.treesPlanted.toLocaleString()}</div><div className="extra">{impact.treesVerified.toLocaleString()} verified</div></div>
        <div className="stat-card"><div className="label">CO₂ Impact</div><div className="value">{impact.co2Tonnes} t/yr</div><div className="extra">survival-adjusted</div></div>
      </div>

      {perProject.length > 0 && (
        <>
          <h2 className="section-title">🎯 Impact by project</h2>
          <div className="grid cols-3 mb1">
            {perProject.map((p) => (
              <div className="card lift" key={p.projectId}>
                <div className="flex between"><h3 style={{ margin: 0 }}>{p.title}</h3>{p.flaggedSubmissions > 0 && <span className="badge fraud" title="This project has rejected or mismatched submissions under review">{p.flaggedSubmissions} flagged</span>}</div>
                <div className="small muted">{p.ngo}</div>
                <dl className="kv mt1">
                  <dt>You gave</dt><dd>PKR {p.contributed.toLocaleString()}</dd>
                  <dt>Trees planted</dt><dd>{p.treesPlanted.toLocaleString()} <span className="muted">({p.treesVerified.toLocaleString()} verified)</span></dd>
                  <dt>Survival</dt><dd>{p.avgSurvival != null ? `${p.avgSurvival}%` : '—'}</dd>
                  <dt>CO₂</dt><dd>{p.co2Tonnes} t/yr</dd>
                </dl>
                <Link className="btn small ghost mt1" to={`/projects/${p.projectId}`}>Open project</Link>
              </div>
            ))}
          </div>
        </>
      )}

      <h2 className="section-title">🧾 Contribution history</h2>
      <div className="table-wrap card">
        <table className="data">
          <thead><tr><th>Date &amp; Time</th><th>Project</th><th>NGO</th><th>Amount</th><th>Message</th><th></th></tr></thead>
          <tbody>
            {donations.map((d) => (
              <tr key={d._id}>
                <td>{new Date(d.createdAt).toLocaleString()}</td>
                <td><b>{d.projectId?.title || '(removed)'}</b></td>
                <td>{d.projectId?.ngoId?.name || '—'}</td>
                <td><b>PKR {d.amount.toLocaleString()}</b></td>
                <td className="muted">{d.message || '—'}</td>
                <td>{d.projectId && <Link className="btn small ghost" to={`/projects/${d.projectId._id}`}>Impact</Link>}</td>
              </tr>
            ))}
            {donations.length === 0 && <tr><td colSpan={6} className="muted">No donations yet — <Link to="/">discover projects</Link> to support.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
