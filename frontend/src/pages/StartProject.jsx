import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api, { errMsg, refreshNotifications } from '../api';
import { useToast } from '../toast';
import MapView from '../components/MapView';

/**
 * Two clearly separated tasks (report Fig 5.5):
 *   1. Create a new plantation project (goes to admin for approval).
 *   2. Upload field-capture data (GPS + photos) to an already-approved
 *      project, which runs AI verification.
 *
 * New projects start as "pending", so field data can only be attached once
 * an admin approves them - the two tasks are therefore separate tabs.
 */
export default function StartProject() {
  const [mode, setMode] = useState('new'); // 'new' | 'upload'
  const [myProjects, setMyProjects] = useState([]);
  const navigate = useNavigate();
  const { toast } = useToast();

  function loadProjects() {
    api.get('/projects', { params: { mine: 'true' } })
      .then((r) => setMyProjects(r.data.projects)).catch(() => {});
  }
  useEffect(loadProjects, []);

  const approvedProjects = myProjects.filter((p) => p.status === 'approved');

  return (
    <>
      <h1 className="page-title">Start Project &amp; Upload Data</h1>
      <p className="page-sub">Create a plantation project, then submit geo-tagged field evidence for AI verification.</p>

      <div className="tabs">
        <button className={mode === 'new' ? 'active' : ''} onClick={() => setMode('new')}>➕ Create New Project</button>
        <button className={mode === 'upload' ? 'active' : ''} onClick={() => setMode('upload')}>📸 Upload Field Data</button>
      </div>

      {mode === 'new'
        ? <NewProjectForm toast={toast} navigate={navigate} onCreated={loadProjects} existing={myProjects} />
        : <UploadDataForm toast={toast} navigate={navigate} approvedProjects={approvedProjects} />}
    </>
  );
}

/* ---------------- Create New Project ---------------- */
function NewProjectForm({ toast, navigate, onCreated, existing }) {
  const [form, setForm] = useState({ title: '', description: '', category: 'Reforestation', targetFunding: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const titleClash = existing.some(
    (p) => p.title.trim().toLowerCase() === form.title.trim().toLowerCase());

  async function submit(e) {
    e.preventDefault();
    setError('');
    if (titleClash) { setError('You already have a project with this title. Please choose a different one.'); return; }
    setBusy(true);
    try {
      const res = await api.post('/projects', form);
      onCreated();
      toast(`Project "${res.data.project.title}" created and sent to admin for approval.`, 'success');
      // clear feedback + navigate so the user always lands somewhere confirming success
      navigate('/my-projects');
    } catch (err) {
      const msg = errMsg(err);
      setError(msg);
      toast(msg, 'error');
    } finally { setBusy(false); }
  }

  return (
    <form className="card" onSubmit={submit} style={{ maxWidth: 680 }}>
      <h3>Project Details</h3>
      {error && <div className="alert error">{error}</div>}
      <div className="field">
        <label>Project Title</label>
        <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required
          placeholder="e.g. Save Dadu Reforestation Drive" />
        {titleClash && <div className="hint" style={{ color: 'var(--danger)' }}>You already have a project with this title.</div>}
      </div>
      <div className="field">
        <label>Project Description</label>
        <textarea rows={3} maxLength={500} value={form.description}
          onChange={(e) => setForm({ ...form, description: e.target.value })} required
          placeholder="What will this project achieve?" />
      </div>
      <div className="grid cols-2">
        <div className="field">
          <label>Project Category</label>
          <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
            {['Reforestation', 'Urban Forestry', 'Mangroves', 'Agroforestry', 'Watershed Restoration'].map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
        <div className="field">
          <label>Target Funding (PKR)</label>
          <input type="number" min={1} value={form.targetFunding}
            onChange={(e) => setForm({ ...form, targetFunding: e.target.value })} required placeholder="500000" />
        </div>
      </div>
      <div className="alert info">New projects are reviewed by an administrator before they appear to donors. Once approved, upload field data from the <b>Upload Field Data</b> tab.</div>
      <button className="btn block" disabled={busy || titleClash}>
        {busy ? 'Creating…' : 'Create Project'}
      </button>
    </form>
  );
}

/* ---------------- Upload Field Data ---------------- */
function UploadDataForm({ toast, navigate, approvedProjects }) {
  const [projectId, setProjectId] = useState('');
  const [field, setField] = useState({ treeCount: '', latitude: '', longitude: '' });
  const [files, setFiles] = useState([]);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);

  function autoDetectGps() {
    if (!navigator.geolocation) { setError('Geolocation is not supported by this browser'); return; }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setField((f) => ({ ...f, latitude: pos.coords.latitude.toFixed(6), longitude: pos.coords.longitude.toFixed(6) }));
        toast('GPS location detected.', 'info');
      },
      () => setError('Could not auto-detect GPS position. Enter coordinates manually.'));
  }

  async function submit(e) {
    e.preventDefault();
    setError(''); setResult(null);
    if (!projectId) { setError('Select an approved project.'); return; }
    if (files.length === 0) { setError('Attach at least one plantation photo.'); return; }
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('projectId', projectId);
      fd.append('treeCount', field.treeCount);
      fd.append('latitude', field.latitude);
      fd.append('longitude', field.longitude);
      [...files].slice(0, 10).forEach((f) => fd.append('images', f));
      const res = await api.post('/plantations', fd);
      const p = res.data.plantation;
      setResult(p);
      const bad = p.verificationStatus === 'rejected' || p.verificationStatus === 'mismatch';
      toast(res.data.message, bad ? 'error' : 'success', 6000);
      refreshNotifications();
    } catch (err) {
      const msg = errMsg(err);
      setError(msg);
      toast(msg, 'error');
    } finally { setBusy(false); }
  }

  if (approvedProjects.length === 0) {
    return (
      <div className="card" style={{ maxWidth: 680 }}>
        <h3>No approved projects yet</h3>
        <p className="muted">You need an admin-approved project before uploading field data. Create one from the <b>Create New Project</b> tab and wait for approval.</p>
        <Link to="/my-projects" className="btn ghost mt1">Go to My Projects</Link>
      </div>
    );
  }

  const lat = parseFloat(field.latitude);
  const lng = parseFloat(field.longitude);
  const validCoords = !Number.isNaN(lat) && lat >= -90 && lat <= 90
    && !Number.isNaN(lng) && lng >= -180 && lng <= 180;

  return (
    <>
      {error && <div className="alert error">{error}</div>}

      {busy && (
        <div className="card mb1 ai-analyzing">
          <div className="spinner" />
          <div>
            <b>🤖 Analyzing image with the AI verification engine…</b>
            <p className="small muted">Detecting and counting trees, checking the image is a real plantation site, and scoring confidence.</p>
          </div>
        </div>
      )}

      {result && !busy && (
        <div className="card mb1" data-testid="ai-result" style={{ borderColor: result.aiVerified ? 'var(--green-500)' : 'var(--line)' }}>
          <div className="flex between">
            <h3>🤖 AI Verification Result</h3>
            <span className={`badge ${result.verificationStatus}`}>{result.verificationStatus}</span>
          </div>
          <div className="grid cols-4 mt1">
            <div className="stat-card"><div className="label">Reported</div><div className="value">{result.treeCount}</div></div>
            <div className="stat-card"><div className="label">AI Detected 🌳</div><div className="value">{result.aiTreeCount ?? '—'}</div></div>
            <div className="stat-card"><div className="label">Confidence</div><div className="value">{result.confidenceScore != null ? `${Math.round(result.confidenceScore * 100)}%` : '—'}</div></div>
            <div className="stat-card"><div className="label">Vegetation</div><div className="value">{result.vegetationCoverage != null ? `${Math.round(result.vegetationCoverage * 100)}%` : '—'}</div></div>
          </div>
          <p className="small mt1">{result.aiMessage}</p>
          <div className="grid cols-2 mt1">
            {result.annotatedImageUrl && (
              <div>
                <div className="small muted mb1">AI-detected trees (highlighted):</div>
                <img src={result.annotatedImageUrl} alt="AI detection overlay" className="evidence-img" />
              </div>
            )}
            {validCoords && (
              <div>
                <div className="small muted mb1">Plantation location:</div>
                <MapView key={`${lat},${lng}`} height={240} markers={[{ lat, lng, label: `${result.treeCount} trees reported` }]} />
              </div>
            )}
          </div>
          <div className="flex mt1">
            <button className="btn ghost small" onClick={() => setResult(null)}>Upload another</button>
            <button className="btn small" onClick={() => navigate('/my-projects')}>Go to My Projects</button>
          </div>
        </div>
      )}

      {!result && !busy && (
        <form className="card" onSubmit={submit} style={{ maxWidth: 680 }}>
          <h3>Field Capture Data</h3>
          <div className="field">
            <label>Approved Project</label>
            <select value={projectId} onChange={(e) => setProjectId(e.target.value)} required>
              <option value="">Select a project…</option>
              {approvedProjects.map((p) => <option key={p._id} value={p._id}>{p.title}</option>)}
            </select>
          </div>
          <div className="grid cols-2">
            <div className="field">
              <label>Total Trees Planted</label>
              <input type="number" min={1} value={field.treeCount}
                onChange={(e) => setField({ ...field, treeCount: e.target.value })} required placeholder="e.g. 700" />
            </div>
            <div className="field">
              <label>GPS Coordinates</label>
              <div className="flex">
                <input value={field.latitude} onChange={(e) => setField({ ...field, latitude: e.target.value })} placeholder="Latitude" required />
                <input value={field.longitude} onChange={(e) => setField({ ...field, longitude: e.target.value })} placeholder="Longitude" required />
              </div>
              <button type="button" className="btn ghost small mt1" onClick={autoDetectGps}>📍 Auto-Detect via GPS</button>
            </div>
          </div>
          {validCoords && (
            <div className="field">
              <label>Location preview</label>
              <MapView key={`${lat},${lng}`} height={220} markers={[{ lat, lng, label: 'Plantation site' }]} />
            </div>
          )}
          <div className="field">
            <label>Photographic Evidence</label>
            <input type="file" multiple accept=".jpg,.jpeg,.png" onChange={(e) => setFiles(e.target.files)} />
            <div className="hint">Up to 10 JPG/PNG images. The first image is analyzed by the AI verification engine.</div>
          </div>
          <button className="btn block" disabled={busy}>
            {busy ? 'Submitting…' : '🤖 Submit &amp; Run AI Verification'}
          </button>
        </form>
      )}
    </>
  );
}
