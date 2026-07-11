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
  const { donations, total, impact, projectsSupported } = data;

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
