import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { errMsg } from '../api';
import { useToast } from '../toast';
import MapView from '../components/MapView';

const TABS = ['NGO Approvals', 'Project Approvals', 'Plantation Review', 'Manage Users', 'Audit Logs', 'Verification Rules'];

export default function Admin() {
  const [tab, setTab] = useState(TABS[0]);
  const { toast } = useToast();
  const onMsg = (m) => toast(m, 'success');
  const onErr = (m) => toast(m, 'error');

  return (
    <>
      <h1 className="page-title">🛡️ Admin Control Center</h1>
      <p className="page-sub">Verify, approve and manage all operations on the EcoTrust platform.</p>
      <div className="tabs">
        {TABS.map((t) => (
          <button key={t} className={tab === t ? 'active' : ''} onClick={() => setTab(t)}>{t}</button>
        ))}
      </div>
      {tab === 'NGO Approvals' && <NgoApprovals onMsg={onMsg} onErr={onErr} />}
      {tab === 'Project Approvals' && <ProjectApprovals onMsg={onMsg} onErr={onErr} />}
      {tab === 'Plantation Review' && <PlantationReview onMsg={onMsg} onErr={onErr} />}
      {tab === 'Manage Users' && <ManageUsers onMsg={onMsg} onErr={onErr} />}
      {tab === 'Audit Logs' && <AuditLogs />}
      {tab === 'Verification Rules' && <Rules onMsg={onMsg} onErr={onErr} />}
    </>
  );
}

/* ---------------- NGO approvals ---------------- */
function NgoApprovals({ onMsg, onErr }) {
  const [ngos, setNgos] = useState([]);
  const [status, setStatus] = useState('pending');

  function load() {
    api.get('/ngos', { params: status ? { status } : {} }).then((r) => setNgos(r.data.ngos));
  }
  useEffect(load, [status]);

  async function decide(id, decision) {
    try {
      const res = await api.put(`/ngos/${id}/status`, { status: decision });
      onMsg(res.data.message);
      load();
    } catch (err) { onErr(errMsg(err)); }
  }

  return (
    <>
      <div className="filter-bar">
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="pending">Pending</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
          <option value="">All</option>
        </select>
      </div>
      <div className="grid cols-2">
        {ngos.map((n) => (
          <div className="card" key={n._id}>
            <div className="flex between">
              <h3>{n.name}</h3>
              <span className={`badge ${n.status}`}>{n.status}</span>
            </div>
            <p className="small muted mt1">{n.mission}</p>
            <p className="small mt1">
              <b>Location:</b> {n.location}<br />
              <b>Contact:</b> {n.contact}<br />
              <b>Applicant:</b> {n.createdBy?.name} ({n.createdBy?.email})<br />
              <b>Document:</b> <a href={n.documents} target="_blank" rel="noreferrer">view uploaded document</a>
            </p>
            {n.status === 'pending' && (
              <div className="flex mt1">
                <button className="btn small" onClick={() => decide(n._id, 'approved')}>Approve</button>
                <button className="btn small danger" onClick={() => decide(n._id, 'rejected')}>Reject</button>
              </div>
            )}
          </div>
        ))}
        {ngos.length === 0 && <p className="muted">No NGO applications with this status.</p>}
      </div>
    </>
  );
}

/* ---------------- project approvals ---------------- */
function ProjectApprovals({ onMsg, onErr }) {
  const [projects, setProjects] = useState([]);
  const [status, setStatus] = useState('pending');
  const [detail, setDetail] = useState(null); // full project detail in modal

  function load() {
    api.get('/projects', { params: { status } }).then((r) => setProjects(r.data.projects));
  }
  useEffect(load, [status]);

  async function openDetail(id) {
    setDetail({ loading: true });
    try {
      const res = await api.get(`/projects/${id}`);
      setDetail(res.data);
    } catch (err) { onErr(errMsg(err)); setDetail(null); }
  }

  async function decide(id, decision) {
    try {
      const res = await api.put(`/projects/${id}/status`, { status: decision });
      onMsg(res.data.message);
      setDetail(null);
      load();
    } catch (err) { onErr(errMsg(err)); }
  }

  return (
    <>
      <div className="filter-bar">
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="pending">Pending</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
        </select>
      </div>
      <div className="table-wrap card">
        <table className="data">
          <thead><tr><th>Project</th><th>NGO</th><th>Category</th><th>Target</th><th>Submitted</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {projects.map((p) => (
              <tr key={p._id}>
                <td><b>{p.title}</b><div className="small muted">{p.description?.slice(0, 80)}…</div></td>
                <td>{p.ngoId?.name}</td>
                <td>{p.category}</td>
                <td>PKR {p.targetFunding.toLocaleString()}</td>
                <td>{new Date(p.createdAt).toLocaleDateString()}</td>
                <td><span className={`badge ${p.status}`}>{p.status}</span></td>
                <td>
                  <div className="flex">
                    <button className="btn small ghost" onClick={() => openDetail(p._id)}>View Details</button>
                    {p.status === 'pending' && (
                      <>
                        <button className="btn small" onClick={() => decide(p._id, 'approved')}>Approve</button>
                        <button className="btn small danger" onClick={() => decide(p._id, 'rejected')}>Reject</button>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {projects.length === 0 && <tr><td colSpan={7} className="muted">No projects with this status.</td></tr>}
          </tbody>
        </table>
      </div>

      {detail && (
        <div className="modal-backdrop" onClick={() => setDetail(null)}>
          <div className="modal" data-testid="project-detail-modal" onClick={(e) => e.stopPropagation()}>
            <button className="modal-close" onClick={() => setDetail(null)}>×</button>
            {detail.loading ? <p className="muted">Loading…</p> : (
              <>
                <div className="flex between">
                  <h3>{detail.project.title}</h3>
                  <span className={`badge ${detail.project.status}`}>{detail.project.status}</span>
                </div>
                <p className="small muted mt1">
                  <b>NGO:</b> {detail.project.ngoId?.name} ({detail.project.ngoId?.location})<br />
                  <b>Category:</b> {detail.project.category} &nbsp; · &nbsp; <b>Target Funding:</b> PKR {detail.project.targetFunding.toLocaleString()}<br />
                  <b>Submitted:</b> {new Date(detail.project.createdAt).toLocaleString()} &nbsp; · &nbsp; <b>Trust score:</b> {detail.trustScore}/100
                </p>
                <h4 className="mt1">Full Description</h4>
                <p className="small">{detail.project.description}</p>
                <div className="grid cols-4 mt1">
                  <div className="stat-card"><div className="label">Raised</div><div className="value" style={{ fontSize: '1.1rem' }}>PKR {detail.raised.toLocaleString()}</div></div>
                  <div className="stat-card"><div className="label">Trees</div><div className="value" style={{ fontSize: '1.1rem' }}>{detail.impact.treesPlanted.toLocaleString()}</div></div>
                  <div className="stat-card"><div className="label">Survival</div><div className="value" style={{ fontSize: '1.1rem' }}>{detail.impact.avgSurvival != null ? `${detail.impact.avgSurvival}%` : '—'}</div></div>
                  <div className="stat-card"><div className="label">CO₂</div><div className="value" style={{ fontSize: '1.1rem' }}>{detail.impact.co2Tonnes} t/yr</div></div>
                </div>
                <h4 className="mt1">Plantation evidence ({detail.plantations.length})</h4>
                {detail.plantations.length === 0 && <p className="muted small">No field data uploaded yet.</p>}
                {detail.plantations.length > 0 && (
                  <div className="table-wrap">
                    <table className="data">
                      <thead><tr><th>Date</th><th>Trees</th><th>AI Count</th><th>Confidence</th><th>Status</th></tr></thead>
                      <tbody>
                        {detail.plantations.map((pl) => (
                          <tr key={pl._id}>
                            <td>{new Date(pl.createdAt).toLocaleDateString()}</td>
                            <td>{pl.treeCount}</td>
                            <td>{pl.aiTreeCount ?? '—'}</td>
                            <td>{pl.confidenceScore != null ? `${Math.round(pl.confidenceScore * 100)}%` : '—'}</td>
                            <td><span className={`badge ${pl.verificationStatus}`}>{pl.verificationStatus}</span></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                {detail.project.status === 'pending' && (
                  <div className="flex mt2">
                    <button className="btn" onClick={() => decide(detail.project._id, 'approved')}>Approve Project</button>
                    <button className="btn danger" onClick={() => decide(detail.project._id, 'rejected')}>Reject</button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}

/* ---------------- plantation review (Fig 5.10) ---------------- */
function PlantationReview({ onMsg, onErr }) {
  const [plantations, setPlantations] = useState([]);
  const [status, setStatus] = useState('pending');
  const [selected, setSelected] = useState(null);
  const [breakdown, setBreakdown] = useState(null);

  function load() {
    api.get('/plantations', { params: status ? { status } : {} }).then((r) => setPlantations(r.data.plantations));
    api.get('/stats/verification-breakdown').then((r) => setBreakdown(r.data.breakdown)).catch(() => {});
    setSelected(null);
  }
  useEffect(load, [status]);

  async function decide(id, decision) {
    try {
      const res = await api.put(`/plantations/${id}/status`, { status: decision });
      onMsg(res.data.message);
      load();
    } catch (err) { onErr(errMsg(err)); }
  }

  return (
    <>
      {breakdown && (
        <div className="grid cols-4 mb1">
          <div className="stat-card"><div className="label">Pending</div><div className="value">{breakdown.pending || 0}</div></div>
          <div className="stat-card"><div className="label">Approved</div><div className="value">{breakdown.approved || 0}</div></div>
          <div className="stat-card"><div className="label">Rejected</div><div className="value">{breakdown.rejected || 0}</div></div>
          <div className="stat-card"><div className="label">Mismatch</div><div className="value">{breakdown.mismatch || 0}</div></div>
        </div>
      )}
      <div className="filter-bar">
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="pending">Pending</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
          <option value="mismatch">Mismatch</option>
          <option value="">All</option>
        </select>
      </div>

      <div className="grid cols-2">
        <div className="table-wrap card" style={{ alignSelf: 'flex-start' }}>
          <table className="data">
            <thead><tr><th>Date</th><th>NGO</th><th>Project</th><th>Trees</th><th>AI</th><th>Status</th></tr></thead>
            <tbody>
              {plantations.map((p) => (
                <tr key={p._id} onClick={() => setSelected(p)} style={{ cursor: 'pointer', background: selected?._id === p._id ? 'var(--green-50)' : undefined }}>
                  <td>{new Date(p.createdAt).toLocaleDateString()}</td>
                  <td>{p.ngoId?.name}</td>
                  <td>{p.projectId?.title}</td>
                  <td>{p.treeCount}</td>
                  <td>{p.aiTreeCount ?? '—'}</td>
                  <td><span className={`badge ${p.verificationStatus}`}>{p.verificationStatus}</span></td>
                </tr>
              ))}
              {plantations.length === 0 && <tr><td colSpan={6} className="muted">Nothing to review.</td></tr>}
            </tbody>
          </table>
        </div>

        {selected ? (
          <div className="card">
            <div className="flex between">
              <h3>Review Submission</h3>
              <span className={`badge ${selected.verificationStatus}`}>{selected.verificationStatus}</span>
            </div>
            <p className="small mt1">
              <b>NGO:</b> {selected.ngoId?.name} ({selected.ngoId?.location})<br />
              <b>Project:</b> {selected.projectId?.title} · {selected.projectId?.category}<br />
              <b>Submitted:</b> {new Date(selected.createdAt).toLocaleString()}
            </p>
            <div className="grid cols-3 mt1">
              <div className="stat-card"><div className="label">Reported</div><div className="value">{selected.treeCount}</div></div>
              <div className="stat-card"><div className="label">AI Count</div><div className="value">{selected.aiTreeCount ?? '—'}</div></div>
              <div className="stat-card"><div className="label">Confidence</div><div className="value">{selected.confidenceScore != null ? `${Math.round(selected.confidenceScore * 100)}%` : '—'}</div></div>
            </div>
            <p className="small muted mt1">{selected.aiMessage}</p>
            <h3 className="mt1">GPS Location</h3>
            <MapView key={selected._id} height={220} markers={[{ lat: selected.latitude, lng: selected.longitude, label: `${selected.treeCount} trees reported` }]} />
            <h3 className="mt1">Evidence {selected.annotatedImageUrl && '(AI detections highlighted)'}</h3>
            <img src={selected.annotatedImageUrl || selected.imageUrl} className="evidence-img" alt="Plantation evidence" />
            {selected.verificationStatus === 'pending' && (
              <div className="flex mt1">
                <button className="btn" onClick={() => decide(selected._id, 'approved')}>Approve</button>
                <button className="btn danger" onClick={() => decide(selected._id, 'rejected')}>Reject</button>
              </div>
            )}
          </div>
        ) : (
          <div className="card muted">Select a submission from the list to review its AI verification, map location and evidence.</div>
        )}
      </div>
    </>
  );
}

/* ---------------- users (Fig 5.6) ---------------- */
function ManageUsers({ onMsg, onErr }) {
  const [users, setUsers] = useState([]);
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');

  function load() {
    api.get('/users', { params: { search, role } }).then((r) => setUsers(r.data.users));
  }
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [search, role]);

  async function update(id, patch) {
    try {
      const res = await api.put(`/users/${id}`, patch);
      onMsg(res.data.message);
      load();
    } catch (err) { onErr(errMsg(err)); }
  }

  async function remove(u) {
    if (!confirm(`Delete account ${u.email}? This cannot be undone.`)) return;
    try {
      const res = await api.delete(`/users/${u._id}`);
      onMsg(res.data.message);
      load();
    } catch (err) { onErr(errMsg(err)); }
  }

  return (
    <>
      <div className="filter-bar">
        <input placeholder="Search name or email…" value={search} onChange={(e) => setSearch(e.target.value)} style={{ minWidth: 240 }} />
        <select value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="">All roles</option>
          <option value="donor">Donor</option>
          <option value="ngo">NGO</option>
          <option value="admin">Admin</option>
        </select>
      </div>
      <div className="table-wrap card">
        <table className="data">
          <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>Joined</th><th>Actions</th></tr></thead>
          <tbody>
            {users.map((u) => (
              <tr key={u._id}>
                <td><b>{u.name}</b></td>
                <td>{u.email}</td>
                <td>
                  <select value={u.role} onChange={(e) => update(u._id, { role: e.target.value })}>
                    <option value="donor">Donor</option>
                    <option value="ngo">NGO</option>
                    <option value="admin">Admin</option>
                  </select>
                </td>
                <td><span className={`badge ${u.isActive ? 'success' : 'rejected'}`}>{u.isActive ? 'Active' : 'Blocked'}</span></td>
                <td>{new Date(u.createdAt).toLocaleDateString()}</td>
                <td>
                  <div className="flex">
                    <button className="btn small warn" onClick={() => update(u._id, { isActive: !u.isActive })}>
                      {u.isActive ? 'Block' : 'Unblock'}
                    </button>
                    <button className="btn small danger" onClick={() => remove(u)}>Delete</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

/* ---------------- audit logs (Sprint 10) ---------------- */
function AuditLogs() {
  const [logs, setLogs] = useState([]);
  const [actions, setActions] = useState([]);
  const [search, setSearch] = useState('');
  const [action, setAction] = useState('');

  useEffect(() => {
    const t = setTimeout(() => {
      api.get('/admin/audit-logs', { params: { search, action } }).then((r) => {
        setLogs(r.data.logs);
        setActions(r.data.actions);
      });
    }, 250);
    return () => clearTimeout(t);
  }, [search, action]);

  return (
    <>
      <div className="filter-bar">
        <input placeholder="Search user, action or details…" value={search} onChange={(e) => setSearch(e.target.value)} style={{ minWidth: 260 }} />
        <select value={action} onChange={(e) => setAction(e.target.value)}>
          <option value="">All actions</option>
          {actions.map((a) => <option key={a} value={a}>{a}</option>)}
        </select>
      </div>
      <div className="table-wrap card">
        <table className="data">
          <thead><tr><th>Timestamp</th><th>User</th><th>Role</th><th>Action</th><th>Details</th></tr></thead>
          <tbody>
            {logs.map((l) => (
              <tr key={l._id}>
                <td>{new Date(l.createdAt).toLocaleString()}</td>
                <td>{l.userEmail}</td>
                <td>{l.role}</td>
                <td><span className="badge info">{l.action}</span></td>
                <td className="small muted">{l.details}</td>
              </tr>
            ))}
            {logs.length === 0 && <tr><td colSpan={5} className="muted">No log entries match.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}

/* ---------------- verification rules (UC13) ---------------- */
function Rules({ onMsg, onErr }) {
  const [settings, setSettings] = useState(null);

  useEffect(() => {
    api.get('/admin/settings').then((r) => setSettings(r.data.settings));
  }, []);

  async function save(e) {
    e.preventDefault();
    try {
      const res = await api.put('/admin/settings', settings);
      setSettings(res.data.settings);
      onMsg(res.data.message);
    } catch (err) { onErr(errMsg(err)); }
  }

  if (!settings) return <div className="page-loading">Loading…</div>;

  return (
    <form className="card" style={{ maxWidth: 620 }} onSubmit={save}>
      <h3>Automated Decision Rules</h3>
      <p className="small muted">These rules drive the AI verification engine's automatic approve/reject decisions (UC13).</p>
      <div className="field mt1">
        <label>Tree count tolerance (%)</label>
        <input type="number" min={1} max={100} value={settings.tolerancePercent}
          onChange={(e) => setSettings({ ...settings, tolerancePercent: Number(e.target.value) })} />
        <div className="hint">Maximum allowed deviation between the NGO-reported count and the AI-detected count.</div>
      </div>
      <div className="field">
        <label>
          <input type="checkbox" checked={settings.autoApprove}
            onChange={(e) => setSettings({ ...settings, autoApprove: e.target.checked })} />
          &nbsp;Auto-approve submissions within tolerance (skip manual review)
        </label>
      </div>
      <div className="field">
        <label>Minimum AI confidence for auto-approval</label>
        <input type="number" step="0.05" min={0} max={1} value={settings.autoApproveMinConfidence}
          onChange={(e) => setSettings({ ...settings, autoApproveMinConfidence: Number(e.target.value) })} />
      </div>
      <div className="field">
        <label>Low survival alert threshold (%)</label>
        <input type="number" min={1} max={100} value={settings.lowSurvivalThreshold}
          onChange={(e) => setSettings({ ...settings, lowSurvivalThreshold: Number(e.target.value) })} />
      </div>
      <div className="field">
        <label>CO₂ absorbed per tree per year (kg)</label>
        <input type="number" min={1} value={settings.co2PerTreePerYearKg}
          onChange={(e) => setSettings({ ...settings, co2PerTreePerYearKg: Number(e.target.value) })} />
      </div>
      <button className="btn">Save Rules</button>
    </form>
  );
}
