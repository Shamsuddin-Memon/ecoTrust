import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { errMsg, refreshNotifications } from '../api';
import { useToast } from '../toast';
import AiResultPanel from '../components/AiResultPanel';
import EvidenceGallery from '../components/EvidenceGallery';

const STATUS_HELP = {
  pending: 'Awaiting admin review',
  approved: 'Verified & approved',
  mismatch: 'Re-upload corrected evidence',
  rejected: 'Rejected by AI / admin',
};

// NGO workspace: projects, plantation records, re-uploads and survival tracking
export default function MyProjects() {
  const [projects, setProjects] = useState([]);
  const [plantations, setPlantations] = useState([]);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [survivalFor, setSurvivalFor] = useState(null); // plantation being updated
  const [aliveCount, setAliveCount] = useState('');
  const [note, setNote] = useState('');
  const [reuploadFor, setReuploadFor] = useState(null);
  const [detail, setDetail] = useState(null);
  const [busy, setBusy] = useState(false);
  const { toast } = useToast();

  function load() {
    api.get('/projects', { params: { mine: 'true' } }).then((r) => setProjects(r.data.projects)).catch(() => {});
    api.get('/plantations').then((r) => setPlantations(r.data.plantations)).catch(() => {});
  }
  useEffect(() => {
    load();
    window.addEventListener('ecotrust:refresh-plantations', load);
    return () => window.removeEventListener('ecotrust:refresh-plantations', load);
  }, []);

  async function saveSurvival(e) {
    e.preventDefault();
    setError(''); setBusy(true);
    try {
      const res = await api.post(`/plantations/${survivalFor._id}/survival`, { aliveCount, note });
      toast(`Survival record saved — ${res.data.record.survivalRate}% surviving.`, 'success');
      setSurvivalFor(null); setAliveCount(''); setNote('');
      refreshNotifications();
      load();
    } catch (err) {
      const m = errMsg(err);
      setError(m); toast(m, 'error');
    } finally { setBusy(false); }
  }

  const counts = plantations.reduce((a, p) => { a[p.verificationStatus] = (a[p.verificationStatus] || 0) + 1; return a; }, {});
  const visible = status ? plantations.filter((p) => p.verificationStatus === status) : plantations;
  const needsAction = plantations.filter((p) => p.verificationStatus === 'mismatch' || p.reuploadRequested);

  return (
    <>
      <h1 className="page-title">My Projects</h1>
      <p className="page-sub">Your plantation projects, verification results, re-uploads and survival tracking.</p>
      {error && <div className="alert error">{error}</div>}

      {needsAction.length > 0 && (
        <div className="alert warning">
          ⚠️ <div><b>{needsAction.length} submission{needsAction.length > 1 ? 's need' : ' needs'} corrected evidence.</b> {needsAction[0].reviewNote ? `Admin note: "${needsAction[0].reviewNote}"` : 'The AI count did not match your reported count.'} Use <b>Re-upload</b> below.</div>
        </div>
      )}

      <div className="grid cols-3 mb1">
        {projects.map((p) => (
          <div className="project-card" key={p._id}>
            <div className="cover" />
            <div className="body">
              <div className="flex between"><h3>{p.title}</h3><span className={`badge ${p.status}`}>{p.status}</span></div>
              <div className="small muted">{p.category}</div>
              <p className="desc">{p.description?.slice(0, 110)}{p.description?.length > 110 ? '…' : ''}</p>
              <div className="small">Raised <b>PKR {(p.raised || 0).toLocaleString()}</b> of {p.targetFunding.toLocaleString()}</div>
              <div className="progress thin"><div style={{ width: `${Math.min(100, Math.round(((p.raised || 0) / p.targetFunding) * 100))}%` }} /></div>
              <Link to={`/projects/${p._id}`} className="btn ghost small">Open</Link>
            </div>
          </div>
        ))}
        {projects.length === 0 && <div className="empty-state card"><div className="icon">🌱</div>No projects yet. <Link to="/start-project">Create your first project</Link>.</div>}
      </div>

      <div className="flex between wrap">
        <h2 className="section-title">🌱 Plantation Submissions</h2>
        <div className="chips">
          {['', 'pending', 'approved', 'mismatch', 'rejected'].map((s) => (
            <button key={s} className={`chip ${status === s ? 'active' : ''}`} onClick={() => setStatus(s)}>
              {s ? s : 'All'} <span className="muted">{s ? counts[s] || 0 : plantations.length}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="table-wrap card">
        <table className="data">
          <thead>
            <tr>
              <th>Date</th><th>Project</th><th>Reported</th><th>AI Count</th>
              <th>Deviation</th><th>Confidence</th><th>Status</th><th>Survival</th><th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((pl) => (
              <tr key={pl._id}>
                <td>{new Date(pl.createdAt).toLocaleDateString()}{pl.capturedOffline && <div className="tiny muted">📴 synced</div>}</td>
                <td><b>{pl.projectId?.title}</b>{pl.revisions?.length > 0 && <div className="tiny muted">revision {pl.revisions.length + 1}</div>}</td>
                <td>{pl.treeCount}</td>
                <td>{pl.aiTreeCount ?? '—'}</td>
                <td>{pl.deviationPercent != null ? `${pl.deviationPercent}%` : '—'}</td>
                <td>{pl.confidenceScore != null ? `${Math.round(pl.confidenceScore * 100)}%` : '—'}</td>
                <td><span className={`badge ${pl.verificationStatus}`} title={STATUS_HELP[pl.verificationStatus]}>{pl.verificationStatus}</span>
                  {pl.reuploadRequested && <div className="tiny" style={{ color: 'var(--warn)' }}>re-upload requested</div>}</td>
                <td>{pl.survivalRate != null ? `${pl.survivalRate}%` : '—'}</td>
                <td>
                  <div className="flex wrap" style={{ gap: '.35rem' }}>
                    <button className="btn xs neutral" onClick={() => setDetail(pl)}>Details</button>
                    {pl.verificationStatus === 'approved' && (
                      <button className="btn xs ghost" onClick={() => { setSurvivalFor(pl); setAliveCount(''); }}>
                        Record survival
                      </button>
                    )}
                    {pl.verificationStatus !== 'approved' && (
                      <button className="btn xs warn" onClick={() => setReuploadFor(pl)}>Re-upload</button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {visible.length === 0 && <tr><td colSpan={9} className="muted">No plantation data{status ? ` with status "${status}"` : ' submitted yet'}.</td></tr>}
          </tbody>
        </table>
      </div>

      {survivalFor && (
        <form className="card mt1" style={{ maxWidth: 540 }} onSubmit={saveSurvival}>
          <h3>Survival follow-up · {survivalFor.projectId?.title}</h3>
          <p className="small muted">Planted: {survivalFor.treeCount} trees{survivalFor.aliveCount != null ? ` · last check ${survivalFor.aliveCount} alive (${survivalFor.survivalRate}%)` : ''}. Enter how many are currently alive.</p>
          <div className="field mt1">
            <label>Trees currently alive</label>
            <input type="number" min={0} max={survivalFor.treeCount} value={aliveCount} onChange={(e) => setAliveCount(e.target.value)} required />
            {aliveCount !== '' && <div className="hint">= {Math.round((Number(aliveCount) / survivalFor.treeCount) * 1000) / 10}% survival</div>}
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

      {reuploadFor && (
        <ReuploadModal plantation={reuploadFor} onClose={() => setReuploadFor(null)}
          onDone={(p) => { setReuploadFor(null); setDetail(p); load(); }} toast={toast} />
      )}

      {detail && (
        <div className="modal-backdrop" onClick={() => setDetail(null)}>
          <div className="modal wide" onClick={(e) => e.stopPropagation()}>
            <button className="modal-close" onClick={() => setDetail(null)}>×</button>
            <h3 style={{ marginBottom: '.2rem' }}>{detail.projectId?.title}</h3>
            <p className="small muted mb1">Submitted {new Date(detail.createdAt).toLocaleString()} · GPS {detail.latitude}, {detail.longitude}</p>
            {detail.reviewNote && <div className="alert warning">📝 <div><b>Admin note:</b> {detail.reviewNote}</div></div>}
            <AiResultPanel plantation={detail} compact>
              <EvidenceGallery plantation={detail} />
              {detail.revisions?.length > 0 && (
                <div className="mt1">
                  <b className="small">Previous submissions</b>
                  {detail.revisions.map((r, i) => (
                    <div className="revision" key={i}>
                      {new Date(r.createdAt).toLocaleString()} — reported {r.treeCount}, AI {r.aiTreeCount ?? '—'} · <span className={`badge ${r.verificationStatus}`}>{r.verificationStatus}</span>
                      {r.reviewNote && <div className="tiny muted">note: {r.reviewNote}</div>}
                    </div>
                  ))}
                </div>
              )}
            </AiResultPanel>
          </div>
        </div>
      )}
    </>
  );
}

/* ---------------- re-upload corrected evidence (UC11 alt. flow) ---------------- */
function ReuploadModal({ plantation, onClose, onDone, toast }) {
  const [files, setFiles] = useState([]);
  const [treeCount, setTreeCount] = useState(String(plantation.treeCount));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e) {
    e.preventDefault();
    setError('');
    if (!files.length) { setError('Attach the corrected plantation photo.'); return; }
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('treeCount', treeCount);
      [...files].slice(0, 10).forEach((f) => fd.append('images', f));
      const res = await api.post(`/plantations/${plantation._id}/reupload`, fd);
      const bad = ['rejected', 'mismatch'].includes(res.data.plantation.verificationStatus);
      toast(res.data.message, bad ? 'error' : 'success', 6000);
      refreshNotifications();
      onDone(res.data.plantation);
    } catch (err) {
      const m = errMsg(err); setError(m); toast(m, 'error');
    } finally { setBusy(false); }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <button type="button" className="modal-close" onClick={onClose}>×</button>
        <h3>Re-upload corrected evidence</h3>
        <p className="small muted">{plantation.projectId?.title} · currently <span className={`badge ${plantation.verificationStatus}`}>{plantation.verificationStatus}</span></p>
        {plantation.reviewNote && <div className="alert warning">📝 <div><b>Admin note:</b> {plantation.reviewNote}</div></div>}
        <div className="alert info">ℹ️ <div>Previous AI result: reported <b>{plantation.treeCount}</b>, detected <b>{plantation.aiTreeCount ?? '—'}</b>. The previous evidence is kept in the record history. The new photo is verified again by the AI immediately.</div></div>
        {error && <div className="alert error">{error}</div>}
        {busy && <div className="card mb1 ai-analyzing"><div className="spinner" /><div><b>🤖 Re-running AI verification…</b></div></div>}
        <div className="field">
          <label>Corrected tree count</label>
          <input type="number" min={1} step={1} value={treeCount} onChange={(e) => setTreeCount(e.target.value)} required />
        </div>
        <div className="field">
          <label>Corrected photo(s) / video</label>
          <input type="file" multiple accept=".jpg,.jpeg,.png,.webp,.mp4,.webm,.mov" onChange={(e) => setFiles(e.target.files)} required />
        </div>
        <div className="flex">
          <button className="btn" disabled={busy}>{busy ? 'Verifying…' : '🤖 Re-upload & Verify'}</button>
          <button type="button" className="btn ghost" onClick={onClose} disabled={busy}>Cancel</button>
        </div>
      </form>
    </div>
  );
}
