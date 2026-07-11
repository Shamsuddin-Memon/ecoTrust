import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { errMsg } from '../api';
import { useToast } from '../toast';

// NGO workspace: projects, plantation records and survival tracking (Sprint 5)
export default function MyProjects() {
  const [projects, setProjects] = useState([]);
  const [plantations, setPlantations] = useState([]);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [survivalFor, setSurvivalFor] = useState(null); // plantation being updated
  const [aliveCount, setAliveCount] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const { toast } = useToast();

  function load() {
    api.get('/projects', { params: { mine: 'true' } }).then((r) => setProjects(r.data.projects)).catch(() => {});
    api.get('/plantations').then((r) => setPlantations(r.data.plantations)).catch(() => {});
  }
  useEffect(load, []);

  async function saveSurvival(e) {
    e.preventDefault();
    setError(''); setMsg('');
    setBusy(true);
    try {
      const res = await api.post(`/plantations/${survivalFor._id}/survival`, { aliveCount, note });
      toast(`Survival record saved — ${res.data.record.survivalRate}% surviving.`, 'success');
      setMsg(res.data.message + ` — survival ${res.data.record.survivalRate}%`);
      setSurvivalFor(null); setAliveCount(''); setNote('');
      load();
    } catch (err) {
      const m = errMsg(err);
      setError(m); toast(m, 'error');
    } finally { setBusy(false); }
  }

  return (
    <>
      <h1 className="page-title">My Projects</h1>
      <p className="page-sub">Your plantation projects, verification results and survival tracking.</p>
      {error && <div className="alert error">{error}</div>}
      {msg && <div className="alert success">{msg}</div>}

      <div className="grid cols-3 mb1">
        {projects.map((p) => (
          <div className="project-card" key={p._id}>
            <div className="body">
              <div className="flex between"><h3>{p.title}</h3><span className={`badge ${p.status}`}>{p.status}</span></div>
              <div className="small muted">{p.category}</div>
              <p className="desc">{p.description?.slice(0, 110)}…</p>
              <div className="small">Raised <b>PKR {(p.raised || 0).toLocaleString()}</b> of {p.targetFunding.toLocaleString()}</div>
              <Link to={`/projects/${p._id}`} className="btn ghost small">Open</Link>
            </div>
          </div>
        ))}
        {projects.length === 0 && <p className="muted">No projects yet. <Link to="/start-project">Create your first project</Link>.</p>}
      </div>

      <h2 style={{ fontSize: '1.2rem' }} className="mb1 mt2">🌱 Plantation Submissions</h2>
      <div className="table-wrap card">
        <table className="data">
          <thead>
            <tr>
              <th>Date</th><th>Project</th><th>Reported</th><th>AI Count</th>
              <th>Confidence</th><th>Status</th><th>Survival</th><th></th>
            </tr>
          </thead>
          <tbody>
            {plantations.map((pl) => (
              <tr key={pl._id}>
                <td>{new Date(pl.createdAt).toLocaleDateString()}</td>
                <td>{pl.projectId?.title}</td>
                <td>{pl.treeCount}</td>
                <td>{pl.aiTreeCount ?? '—'}</td>
                <td>{pl.confidenceScore != null ? `${Math.round(pl.confidenceScore * 100)}%` : '—'}</td>
                <td><span className={`badge ${pl.verificationStatus}`}>{pl.verificationStatus}</span></td>
                <td>{pl.survivalRate != null ? `${pl.survivalRate}%` : '—'}</td>
                <td>
                  {pl.verificationStatus === 'approved' && (
                    <button className="btn small ghost" onClick={() => { setSurvivalFor(pl); setAliveCount(''); }}>
                      Record survival
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {plantations.length === 0 && <tr><td colSpan={8} className="muted">No plantation data submitted yet.</td></tr>}
          </tbody>
        </table>
      </div>

      {survivalFor && (
        <form className="card mt1" style={{ maxWidth: 520 }} onSubmit={saveSurvival}>
          <h3>Survival follow-up · {survivalFor.projectId?.title}</h3>
          <p className="small muted">Planted: {survivalFor.treeCount} trees. Enter how many are currently alive.</p>
          <div className="field mt1">
            <label>Trees currently alive</label>
            <input type="number" min={0} max={survivalFor.treeCount} value={aliveCount} onChange={(e) => setAliveCount(e.target.value)} required />
          </div>
          <div className="field">
            <label>Note (optional)</label>
            <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder="e.g. post-monsoon check" />
          </div>
          <div className="flex">
            <button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Save Record'}</button>
            <button type="button" className="btn ghost" onClick={() => setSurvivalFor(null)}>Cancel</button>
          </div>
        </form>
      )}
    </>
  );
}
