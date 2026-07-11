import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import api, { errMsg } from '../api';

// Figs 5.12 / 5.13: public NGO profile with trust score breakdown
export default function NgoProfile() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get(`/ngos/${id}`).then((r) => setData(r.data)).catch((e) => setError(errMsg(e)));
  }, [id]);

  if (!data) return <div className="page-loading">{error || 'Loading…'}</div>;
  const { ngo, projects, trust } = data;
  const b = trust.breakdown;

  return (
    <>
      <div className="flex between wrap">
        <div>
          <h1 className="page-title">{ngo.name} {ngo.status === 'approved' && <span className="badge verified">Verified NGO</span>}</h1>
          <p className="page-sub">{ngo.location} · {ngo.contact}</p>
        </div>
      </div>

      <div className="grid cols-2 mb1">
        <div className="card">
          <h3>Mission</h3>
          <p className="small">{ngo.mission}</p>
          <p className="small muted mt1">Partner since {new Date(ngo.createdAt).toLocaleDateString()}</p>
        </div>
        <div className="card">
          <h3>🏅 Trust Score</h3>
          <div className="flex" style={{ gap: '1.6rem' }}>
            <div className="score-ring" style={{ '--pct': trust.score }}>
              <div>{trust.score}<span>/ 100</span></div>
            </div>
            <div className="small" style={{ flex: 1 }}>
              <div className="flex between"><span>Approved projects ({b.approvedProjects})</span><b>{b.projectScore}/25</b></div>
              <div className="flex between"><span>AI verification accuracy {b.avgAccuracy != null ? `(${b.avgAccuracy}%)` : ''}</span><b>{b.accuracyScore}/35</b></div>
              <div className="flex between"><span>Verified trees ({b.verifiedTrees.toLocaleString()})</span><b>{b.volumeScore}/20</b></div>
              <div className="flex between"><span>Survival outcomes {b.avgSurvival != null ? `(${b.avgSurvival}%)` : ''}</span><b>{b.survivalScore}/20</b></div>
              <p className="muted mt1">Automatically calculated from approved projects, AI verification accuracy and verified tree survival.</p>
            </div>
          </div>
        </div>
      </div>

      <h2 style={{ fontSize: '1.2rem' }} className="mb1">Projects by {ngo.name}</h2>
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
