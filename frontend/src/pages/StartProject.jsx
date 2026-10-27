import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api, { errMsg, refreshNotifications } from '../api';
import { useToast } from '../toast';
import MapView from '../components/MapView';
import AiResultPanel from '../components/AiResultPanel';
import { enqueueSubmission, isNetworkError } from '../offline';

/**
 * Two clearly separated tasks (report Fig 5.5):
 *   1. Create a new plantation project (goes to admin for approval).
 *   2. Upload field-capture data (GPS + photos/videos) to an already-approved
 *      project, which runs AI verification. Works offline: submissions are
 *      queued locally and synced when connectivity returns.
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
      navigate('/my-projects');
    } catch (err) {
      const msg = errMsg(err);
      setError(msg);
      toast(msg, 'error');
    } finally { setBusy(false); }
  }

  return (
    <form className="card" onSubmit={submit} style={{ maxWidth: 700 }}>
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
        <div className="hint">{form.description.length}/500</div>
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
      <div className="alert info">ℹ️ New projects are reviewed by an administrator before they appear to donors. Once approved, upload field data from the <b>Upload Field Data</b> tab.</div>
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
  const [queued, setQueued] = useState(null);
  const [busy, setBusy] = useState(false);
  const [online, setOnline] = useState(navigator.onLine);

  useEffect(() => {
    const on = () => setOnline(true); const off = () => setOnline(false);
    window.addEventListener('online', on); window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);

  function autoDetectGps() {
    if (!navigator.geolocation) { setError('Geolocation is not supported by this browser'); return; }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setField((f) => ({ ...f, latitude: pos.coords.latitude.toFixed(6), longitude: pos.coords.longitude.toFixed(6) }));
        toast(`GPS location detected (±${Math.round(pos.coords.accuracy)} m).`, 'info');
      },
      () => setError('Could not auto-detect GPS position. Enter coordinates manually.'),
      { enableHighAccuracy: true, timeout: 10000 });
  }

  function validate() {
    if (!projectId) return 'Select an approved project.';
    if (!files.length) return 'Attach at least one plantation photo.';
    if (![...files].some((f) => f.type.startsWith('image/'))) return 'At least one file must be a JPG/PNG photo for the AI to analyse.';
    return '';
  }

  async function saveOffline() {
    const v = validate(); if (v) { setError(v); return; }
    const project = approvedProjects.find((p) => p._id === projectId);
    const item = await enqueueSubmission({ projectId, projectTitle: project?.title, ...field, files });
    setQueued(item);
    toast('Saved on this device. It will be uploaded and AI-verified automatically when you are back online.', 'info', 6000);
  }

  async function submit(e) {
    e.preventDefault();
    setError(''); setResult(null); setQueued(null);
    const v = validate(); if (v) { setError(v); return; }
    if (!navigator.onLine) { await saveOffline(); return; }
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
      if (isNetworkError(err)) {
        await saveOffline();
      } else {
        const msg = errMsg(err);
        setError(msg);
        toast(msg, 'error');
      }
    } finally { setBusy(false); }
  }

  if (approvedProjects.length === 0) {
    return (
      <div className="card" style={{ maxWidth: 700 }}>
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
  const fileList = [...files];
  const photoCount = fileList.filter((f) => f.type.startsWith('image/')).length;
  const videoCount = fileList.length - photoCount;

  return (
    <>
      {error && <div className="alert error">⚠️ {error}</div>}
      {!online && <div className="offline-banner">📴 You are offline. Field data you submit now is saved on this device and synced automatically later.</div>}

      {busy && (
        <div className="card mb1 ai-analyzing">
          <div className="spinner" />
          <div>
            <b>🤖 Analyzing image with the AI verification engine…</b>
            <p className="small muted">Checking the image is a real plantation site, segmenting vegetation, counting tree crowns and scoring confidence.</p>
            <div className="ai-steps"><span>Relevance classifier</span><span>Vegetation segmentation</span><span>Crown detection</span><span>Rule engine</span></div>
          </div>
        </div>
      )}

      {queued && !busy && (
        <div className="card mb1 accent">
          <h3>📴 Saved offline</h3>
          <p className="small">Your field capture for <b>{queued.projectTitle}</b> ({queued.treeCount} trees, {queued.files.length} file{queued.files.length > 1 ? 's' : ''}) is stored on this device.
            It will be uploaded and verified by the AI as soon as you are back online - or press <b>Sync now</b> in the top bar.</p>
          <div className="flex mt1">
            <button className="btn ghost small" onClick={() => setQueued(null)}>Capture another site</button>
            <button className="btn small" onClick={() => navigate('/my-projects')}>Go to My Projects</button>
          </div>
        </div>
      )}

      {result && !busy && (
        <AiResultPanel plantation={result}>
          <div className="flex mt1 wrap">
            <button className="btn ghost small" onClick={() => setResult(null)}>Upload another</button>
            <button className="btn small" onClick={() => navigate('/my-projects')}>Go to My Projects</button>
            {result.verificationStatus === 'mismatch' && <span className="small muted">You can re-upload corrected evidence for this record from My Projects.</span>}
          </div>
        </AiResultPanel>
      )}

      {!result && !queued && !busy && (
        <form className="card" onSubmit={submit} style={{ maxWidth: 700 }}>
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
              <input type="number" min={1} step={1} value={field.treeCount}
                onChange={(e) => setField({ ...field, treeCount: e.target.value })} required placeholder="e.g. 700" />
              <div className="hint">The AI count must agree with this number within the admin tolerance.</div>
            </div>
            <div className="field">
              <label>GPS Coordinates</label>
              <div className="flex">
                <input value={field.latitude} onChange={(e) => setField({ ...field, latitude: e.target.value })} placeholder="Latitude" required inputMode="decimal" />
                <input value={field.longitude} onChange={(e) => setField({ ...field, longitude: e.target.value })} placeholder="Longitude" required inputMode="decimal" />
              </div>
              <button type="button" className="btn ghost small mt1" onClick={autoDetectGps}>📍 Auto-Detect via GPS</button>
            </div>
          </div>
          {validCoords && (
            <div className="field">
              <label>Location preview (satellite)</label>
              <MapView key={`${lat},${lng}`} height={220} markers={[{ lat, lng, label: 'Plantation site' }]} />
            </div>
          )}
          <div className="field">
            <label>Photographic / Video Evidence</label>
            <input type="file" multiple accept=".jpg,.jpeg,.png,.webp,.mp4,.webm,.mov" onChange={(e) => setFiles(e.target.files)} />
            <div className="hint">Up to 10 files: aerial/drone JPG or PNG photos (the first photo is analysed by the AI) and optional MP4/WEBM site videos.</div>
            {fileList.length > 0 && (
              <div className="chips mt1">
                {fileList.slice(0, 10).map((f, i) => <span key={i} className="chip">{f.type.startsWith('video/') ? '🎬' : '🖼️'} {f.name} <span className="muted">({(f.size / 1048576).toFixed(1)} MB)</span></span>)}
                <span className="chip active">{photoCount} photo{photoCount !== 1 ? 's' : ''}{videoCount ? ` · ${videoCount} video${videoCount > 1 ? 's' : ''}` : ''}</span>
              </div>
            )}
          </div>
          <div className="flex wrap">
            <button className="btn" disabled={busy} style={{ flex: 1 }}>
              {busy ? 'Submitting…' : online ? '🤖 Submit & Run AI Verification' : '📴 Save offline'}
            </button>
            {online && <button type="button" className="btn neutral" onClick={saveOffline} title="Store on this device and sync later">Save for later</button>}
          </div>
        </form>
      )}
    </>
  );
}
