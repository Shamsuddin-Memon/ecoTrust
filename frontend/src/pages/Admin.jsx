import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import api, { errMsg, refreshNotifications } from '../api';
import { useToast } from '../toast';
import MapView from '../components/MapView';
import AiResultPanel from '../components/AiResultPanel';
import EvidenceGallery from '../components/EvidenceGallery';

const TABS = ['NGO Approvals', 'Project Approvals', 'Plantation Review', 'Manage Users', 'Audit Logs', 'Verification Rules', 'System Health'];

export default function Admin() {
  const [params, setParams] = useSearchParams();
  const initial = TABS.includes(params.get('tab')) ? params.get('tab') : TABS[0];
  const [tab, setTabState] = useState(initial);
  const { toast } = useToast();
  const onMsg = (m) => toast(m, 'success');
  const onErr = (m) => toast(m, 'error');
  const setTab = (t, extra = {}) => { setTabState(t); setParams(t === TABS[0] ? {} : { tab: t, ...extra }, { replace: true }); };
  const inspectUser = (email) => setTab('Audit Logs', { user: email });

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
      {tab === 'Manage Users' && <ManageUsers onMsg={onMsg} onErr={onErr} onInspectUser={inspectUser} />}
      {tab === 'Audit Logs' && <AuditLogs initialUser={params.get('user') || ''} onMsg={onMsg} onErr={onErr} />}
      {tab === 'Verification Rules' && <Rules onMsg={onMsg} onErr={onErr} />}
      {tab === 'System Health' && <SystemHealth />}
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
      const note = decision === 'rejected' ? (prompt('Reason for rejection (sent to the applicant):') || '') : '';
      const res = await api.put(`/ngos/${id}/status`, { status: decision, note });
      onMsg(res.data.message);
      refreshNotifications();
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
          <div className="card lift" key={n._id}>
            <div className="flex between">
              <h3>{n.name}</h3>
              <span className={`badge ${n.status}`}>{n.status}</span>
            </div>
            <p className="small muted mt1">{n.mission}</p>
            <dl className="kv mt1">
              <dt>Location</dt><dd>{n.location}</dd>
              <dt>Contact</dt><dd>{n.contact}</dd>
              <dt>Applicant</dt><dd>{n.createdBy?.name} ({n.createdBy?.email})</dd>
              <dt>Applied</dt><dd>{new Date(n.createdAt).toLocaleDateString()}</dd>
              <dt>Document</dt><dd><a href={n.documents} target="_blank" rel="noreferrer">view uploaded document ↗</a></dd>
            </dl>
            {n.status === 'pending' && (
              <div className="flex mt1">
                <button className="btn small" onClick={() => decide(n._id, 'approved')}>Approve</button>
                <button className="btn small danger" onClick={() => decide(n._id, 'rejected')}>Reject</button>
              </div>
            )}
          </div>
        ))}
        {ngos.length === 0 && <div className="empty-state card"><div className="icon">📭</div>No NGO applications with this status.</div>}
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
      refreshNotifications();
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
                <div className="grid cols-4 mt1 tight">
                  <div className="stat-card"><div className="label">Raised</div><div className="value" style={{ fontSize: '1.1rem' }}>PKR {detail.raised.toLocaleString()}</div></div>
                  <div className="stat-card"><div className="label">Trees</div><div className="value" style={{ fontSize: '1.1rem' }}>{detail.impact.treesPlanted.toLocaleString()}</div></div>
                  <div className="stat-card"><div className="label">Survival</div><div className="value" style={{ fontSize: '1.1rem' }}>{detail.impact.avgSurvival != null ? `${detail.impact.avgSurvival}%` : '—'}</div></div>
                  <div className="stat-card"><div className="label">CO₂</div><div className="value" style={{ fontSize: '1.1rem' }}>{detail.impact.co2Tonnes} t/yr</div></div>
                </div>
                <h4 className="mt1">Plantation evidence ({detail.plantations.length})</h4>
                {detail.plantations.length === 0 && <p className="muted small">No field data uploaded yet.</p>}
                {detail.plantations.length > 0 && (
                  <>
                    <MapView height={200} markers={detail.plantations.map((pl) => ({ lat: pl.latitude, lng: pl.longitude, label: `${pl.treeCount} trees · ${pl.verificationStatus}` }))} />
                    <div className="table-wrap mt1">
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
                  </>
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

/* ---------------- plantation review (Fig 5.10) + escalation workflow ---------------- */
function PlantationReview({ onMsg, onErr }) {
  const [plantations, setPlantations] = useState([]);
  const [status, setStatus] = useState('pending');
  const [selected, setSelected] = useState(null);
  const [breakdown, setBreakdown] = useState(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  function load(keepSelection = false) {
    api.get('/plantations', { params: status ? { status } : {} }).then((r) => {
      setPlantations(r.data.plantations);
      if (keepSelection && selected) setSelected(r.data.plantations.find((p) => p._id === selected._id) || null);
    });
    api.get('/stats/verification-breakdown').then((r) => setBreakdown(r.data.breakdown)).catch(() => {});
    if (!keepSelection) setSelected(null);
  }
  useEffect(() => load(false), [status]);

  async function review(action) {
    if (!selected) return;
    setBusy(true);
    try {
      const res = await api.put(`/plantations/${selected._id}/review`, { action, note });
      onMsg(res.data.message);
      refreshNotifications();
      setNote('');
      load(false);
    } catch (err) { onErr(errMsg(err)); } finally { setBusy(false); }
  }

  const total = breakdown ? Object.values(breakdown).reduce((a, b) => a + b, 0) : 0;

  return (
    <>
      {breakdown && (
        <div className="grid cols-4 mb1 tight">
          <div className="stat-card"><div className="label">Pending</div><div className="value">{breakdown.pending || 0}</div><div className="extra">awaiting review</div></div>
          <div className="stat-card"><div className="label">Approved</div><div className="value">{breakdown.approved || 0}</div><div className="extra">{total ? Math.round(((breakdown.approved || 0) / total) * 100) : 0}% of all</div></div>
          <div className="stat-card danger"><div className="label">Rejected</div><div className="value">{breakdown.rejected || 0}</div><div className="extra">fraud / irrelevant</div></div>
          <div className="stat-card warn"><div className="label">Mismatch</div><div className="value">{breakdown.mismatch || 0}</div><div className="extra">escalated to NGO</div></div>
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
        <span className="small muted">Click a submission to open the AI verification review panel.</span>
      </div>

      <div className="grid cols-2">
        <div className="table-wrap card" style={{ alignSelf: 'flex-start' }}>
          <table className="data">
            <thead><tr><th>Date</th><th>NGO</th><th>Project</th><th>Trees</th><th>AI</th><th>Dev.</th><th>Status</th></tr></thead>
            <tbody>
              {plantations.map((p) => (
                <tr key={p._id} className={`clickable ${selected?._id === p._id ? 'selected' : ''}`} onClick={() => { setSelected(p); setNote(''); }}>
                  <td>{new Date(p.createdAt).toLocaleDateString()}</td>
                  <td>{p.ngoId?.name}</td>
                  <td>{p.projectId?.title}</td>
                  <td>{p.treeCount}</td>
                  <td>{p.aiTreeCount ?? '—'}</td>
                  <td>{p.deviationPercent != null ? `${p.deviationPercent}%` : '—'}</td>
                  <td><span className={`badge ${p.verificationStatus}`}>{p.verificationStatus}</span></td>
                </tr>
              ))}
              {plantations.length === 0 && <tr><td colSpan={7} className="muted">Nothing to review.</td></tr>}
            </tbody>
          </table>
        </div>

        {selected ? (
          <div>
            <div className="card mb1">
              <div className="flex between">
                <h3>Review Submission</h3>
                <span className={`badge ${selected.verificationStatus}`}>{selected.verificationStatus}</span>
              </div>
              <dl className="kv mt1">
                <dt>NGO</dt><dd>{selected.ngoId?.name} ({selected.ngoId?.location})</dd>
                <dt>Project</dt><dd>{selected.projectId?.title} · {selected.projectId?.category}</dd>
                <dt>Submitted</dt><dd>{new Date(selected.createdAt).toLocaleString()}{selected.capturedOffline ? ' · captured offline' : ''}</dd>
                <dt>GPS</dt><dd className="mono">{selected.latitude}, {selected.longitude}</dd>
                {selected.revisions?.length > 0 && <><dt>Revisions</dt><dd>{selected.revisions.length} previous upload{selected.revisions.length > 1 ? 's' : ''}</dd></>}
                {selected.reviewNote && <><dt>Last note</dt><dd>{selected.reviewNote}</dd></>}
              </dl>
              <h3 className="mt1">GPS Location</h3>
              <MapView key={selected._id} height={220} markers={[{ lat: selected.latitude, lng: selected.longitude, label: `${selected.treeCount} trees reported` }]} radiusMeters={120} />
              {(selected.extraImages?.length > 0 || selected.videos?.length > 0) && (
                <>
                  <h3 className="mt1">Additional evidence</h3>
                  <EvidenceGallery plantation={selected} />
                </>
              )}

              {selected.revisions?.length > 0 && (
                <div className="mt1">
                  <b className="small">Revision history ({selected.revisions.length} previous upload{selected.revisions.length > 1 ? 's' : ''})</b>
                  {selected.revisions.map((r, i) => (
                    <div className="revision" key={i}>
                      {new Date(r.createdAt).toLocaleString()} — reported {r.treeCount}, AI {r.aiTreeCount ?? '—'} · <span className={`badge ${r.verificationStatus}`}>{r.verificationStatus}</span>
                      {r.reviewNote && <div className="tiny muted">note: {r.reviewNote}</div>}
                    </div>
                  ))}
                </div>
              )}
              {selected.verificationStatus !== 'approved' && (
                <div className="mt1">
                  <div className="field">
                    <label>Review note (optional, sent to the NGO)</label>
                    <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={300}
                      placeholder="e.g. Please upload a full-site drone image taken at midday." />
                  </div>
                  <div className="flex wrap">
                    <button className="btn" disabled={busy} onClick={() => review('approve')}>Approve</button>
                    <button className="btn danger" disabled={busy} onClick={() => review('reject')}>Reject</button>
                    <button className="btn warn" disabled={busy} onClick={() => review('request-reupload')} title="Escalate: ask the NGO for corrected evidence before deciding">
                      Request re-upload
                    </button>
                  </div>
                </div>
              )}
            </div>
            <AiResultPanel plantation={selected} compact showMap={false} />
          </div>
        ) : (
          <div className="card muted empty-state"><div className="icon">🔍</div>Select a submission from the list to review its AI verification, map location and evidence.</div>
        )}
      </div>
    </>
  );
}

/* ---------------- users (Fig 5.6) ---------------- */
function ManageUsers({ onMsg, onErr, onInspectUser }) {
  const [users, setUsers] = useState([]);
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const [status, setStatus] = useState('');

  function load() {
    api.get('/users', { params: { search, role, status } }).then((r) => setUsers(r.data.users));
  }
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [search, role, status]);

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
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Any status</option>
          <option value="active">Active</option>
          <option value="blocked">Blocked</option>
        </select>
        <span className="small muted">{users.length} account{users.length !== 1 ? 's' : ''}</span>
      </div>
      <div className="table-wrap card">
        <table className="data">
          <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>Joined</th><th>Last Login</th><th>Actions</th></tr></thead>
          <tbody>
            {users.map((u) => (
              <tr key={u._id}>
                <td><div className="flex"><div className="avatar" style={{ width: 28, height: 28, fontSize: '.8rem' }}>{u.name?.[0]?.toUpperCase()}</div><b>{u.name}</b></div></td>
                <td>{u.email}{u.googleId && <span className="badge info" style={{ marginLeft: 6 }}>Google</span>}</td>
                <td>
                  <select value={u.role} onChange={(e) => update(u._id, { role: e.target.value })}>
                    <option value="donor">Donor</option>
                    <option value="ngo">NGO</option>
                    <option value="admin">Admin</option>
                  </select>
                </td>
                <td><span className={`badge ${u.isActive ? 'success' : 'rejected'}`}>{u.isActive ? 'Active' : 'Blocked'}</span></td>
                <td>{new Date(u.createdAt).toLocaleDateString()}</td>
                <td className="small muted">{u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString() : '—'}</td>
                <td>
                  <div className="flex wrap" style={{ gap: '.35rem' }}>
                    <button className="btn small ghost" onClick={() => onInspectUser(u.email)} title="View this user's activity logs">
                      Activity
                    </button>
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
function AuditLogs({ initialUser = '', onMsg, onErr }) {
  const [logs, setLogs] = useState([]);
  const [total, setTotal] = useState(0);
  const [actions, setActions] = useState([]);
  const [search, setSearch] = useState(initialUser);
  const [action, setAction] = useState('');
  const [role, setRole] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  useEffect(() => {
    setSearch(initialUser);
  }, [initialUser]);

  const params = { search, action, role, from, to: to ? `${to}T23:59:59` : '' };
  const hasFilters = Boolean(search || action || role || from || to);

  useEffect(() => {
    const t = setTimeout(() => {
      api.get('/admin/audit-logs', { params }).then((r) => {
        setLogs(r.data.logs);
        setTotal(r.data.total ?? r.data.logs.length);
        setActions(r.data.actions);
      }).catch((err) => onErr(errMsg(err)));
    }, 250);
    return () => clearTimeout(t);
  }, [search, action, role, from, to]);

  async function exportLogs(format) {
    try {
      const res = await api.get('/admin/audit-logs/export', { params: { ...params, format }, responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url; a.download = `ecotrust-audit-${new Date().toISOString().slice(0, 10)}.${format}`; a.click();
      URL.revokeObjectURL(url);
      onMsg(`Audit logs exported as ${format.toUpperCase()}.`);
    } catch (err) { onErr(errMsg(err)); }
  }

  function clearFilters() {
    setSearch(''); setAction(''); setRole(''); setFrom(''); setTo('');
  }

  return (
    <>
      <div className="filter-bar">
        <input placeholder="Search user, action or details…" value={search} onChange={(e) => setSearch(e.target.value)} style={{ minWidth: 240 }} />
        <select value={action} onChange={(e) => setAction(e.target.value)}>
          <option value="">All actions</option>
          {actions.map((a) => <option key={a} value={a}>{a}</option>)}
        </select>
        <select value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="">All roles</option><option value="admin">Admin</option><option value="ngo">NGO</option><option value="donor">Donor</option><option value="guest">Guest</option>
        </select>
        <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} title="From" />
        <input type="date" value={to} onChange={(e) => setTo(e.target.value)} title="To" />
        {hasFilters && <button className="btn neutral small" onClick={clearFilters}>Clear</button>}
        <span style={{ flex: 1 }} />
        <button className="btn ghost small" onClick={() => exportLogs('csv')}>⬇ Export CSV</button>
        <button className="btn ghost small" onClick={() => exportLogs('json')}>⬇ Export JSON</button>
      </div>
      <div className="flex between wrap mb1">
        <p className="small muted" style={{ margin: 0 }}>Timestamped, searchable compliance trail. Exports are compatible with external audit systems (CSV / JSON).</p>
        <span className="small muted">
          {total > logs.length ? `Showing ${logs.length} of ${total}` : `${logs.length}`} entr{logs.length === 1 ? 'y' : 'ies'}
        </span>
      </div>
      <div className="table-wrap card">
        <table className="data">
          <thead><tr><th>Timestamp</th><th>User</th><th>Role</th><th>Action</th><th>Details</th><th>IP</th></tr></thead>
          <tbody>
            {logs.map((l) => (
              <tr key={l._id}>
                <td className="mono">{new Date(l.createdAt).toLocaleString()}</td>
                <td>{l.userEmail}</td>
                <td><span className="badge neutral">{l.role}</span></td>
                <td><span className={`badge ${/REJECT|FRAUD|DELETE|ESCALATE|FAILED|BLOCKED/.test(l.action) ? 'warning' : 'info'}`}>{l.action}</span></td>
                <td className="small muted">
                  {l.details}
                  {(l.method || l.path) && <div className="tiny mono muted">{l.method} {l.path}</div>}
                </td>
                <td className="mono muted">{l.ip}</td>
              </tr>
            ))}
            {logs.length === 0 && <tr><td colSpan={6} className="muted">No log entries match.</td></tr>}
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
    <div className="grid cols-2">
      <form className="card" onSubmit={save}>
        <h3>Automated Decision Rules</h3>
        <p className="small muted">These rules drive the AI verification engine's automatic approve/reject decisions (UC13).</p>
        <div className="field mt1">
          <label>Tree count tolerance (%)</label>
          <input type="number" min={1} max={100} value={settings.tolerancePercent}
            onChange={(e) => setSettings({ ...settings, tolerancePercent: Number(e.target.value) })} />
          <div className="hint">Maximum allowed deviation between the NGO-reported count and the AI-detected count.</div>
        </div>
        <div className="field">
          <label className="switch">
            <input type="checkbox" checked={settings.autoApprove}
              onChange={(e) => setSettings({ ...settings, autoApprove: e.target.checked })} />
            <span className="track" />
            <span className="text"><b>Auto-approve submissions within tolerance</b><span>skips manual review when the AI is confident</span></span>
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
      <div className="card">
        <h3>How the rule engine decides</h3>
        <ul className="timeline mt1">
          <li><b>1. Relevance check</b><time>RandomForest classifier over 64 image tiles</time>No vegetation → <span className="badge rejected">rejected</span> + fraud alert to admins and donors.</li>
          <li><b>2. Tree counting</b><time>adaptive crown detection (OpenCV watershed) or DeepForest</time>AI count, confidence, density heatmap and spatial grid are stored with the record.</li>
          <li><b>3. Tolerance rule</b><time>|AI − reported| ÷ reported ≤ {settings.tolerancePercent}%</time>Within tolerance → <span className="badge pending">pending</span> admin approval{settings.autoApprove ? <> or <span className="badge approved">auto-approved</span> when confidence ≥ {Math.round(settings.autoApproveMinConfidence * 100)}%</> : ''}.</li>
          <li><b>4. Mismatch</b><time>deviation above tolerance</time>→ <span className="badge mismatch">mismatch</span>, NGO must re-upload; admins may also request a re-upload (escalation) with a note.</li>
          <li><b>5. Survival follow-ups</b><time>below {settings.lowSurvivalThreshold}% triggers alerts</time>NGO, admins and the project's donors are notified; carbon impact is survival-adjusted at {settings.co2PerTreePerYearKg} kg CO₂ / tree / year.</li>
        </ul>
      </div>
    </div>
  );
}

/* ---------------- system health & uptime (scope: Admin Monitoring) ---------------- */
function fmtUptime(sec) {
  if (sec == null) return '—';
  const d = Math.floor(sec / 86400), h = Math.floor((sec % 86400) / 3600), m = Math.floor((sec % 3600) / 60);
  return d ? `${d}d ${h}h ${m}m` : h ? `${h}h ${m}m` : `${m}m ${sec % 60}s`;
}

function SystemHealth() {
  const [health, setHealth] = useState(null);
  const [error, setError] = useState('');
  const [auto, setAuto] = useState(true);

  function load() {
    api.get('/admin/system-health').then((r) => { setHealth(r.data); setError(''); }).catch((e) => setError(errMsg(e)));
  }
  useEffect(() => {
    load();
    if (!auto) return undefined;
    const t = setInterval(load, 10000);
    return () => clearInterval(t);
  }, [auto]);

  if (error) return <div className="alert error">{error}</div>;
  if (!health) return <div className="page-loading">Checking components…</div>;
  const { components: c, resources: r, data } = health;
  const memPct = r.systemTotalMemMB ? Math.round(((r.systemTotalMemMB - r.systemFreeMemMB) / r.systemTotalMemMB) * 100) : 0;

  return (
    <>
      <div className={`overall ${health.overall}`}>
        <span className={`status-dot ${health.overall === 'healthy' ? 'up' : health.overall === 'critical' ? 'down' : 'degraded'}`} />
        <div style={{ flex: 1 }}>
          <h3>Platform status</h3>
          <div className="big">{health.overall}</div>
        </div>
        <div className="small" style={{ textAlign: 'right' }}>
          Checked {new Date(health.checkedAt).toLocaleTimeString()}<br />
          <label className="switch" style={{ color: '#fff', marginTop: 4 }}>
            <input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} /><span className="track" /><span className="text"><b style={{ color: '#fff' }}>auto-refresh 10s</b></span>
          </label>
        </div>
      </div>

      <div className="health-grid mb1">
        <div className="health-card">
          <div className="top"><b>🖥️ REST API</b><span className={`status-dot ${c.api.status}`} /></div>
          <dl className="kv"><dt>Uptime</dt><dd>{fmtUptime(c.api.uptimeSec)}</dd><dt>Started</dt><dd>{new Date(c.api.startedAt).toLocaleString()}</dd><dt>Node</dt><dd>{c.api.node}</dd><dt>Env</dt><dd>{c.api.env}</dd></dl>
        </div>
        <div className="health-card">
          <div className="top"><b>🗄️ MongoDB</b><span className={`status-dot ${c.database.status}`} /></div>
          <dl className="kv"><dt>State</dt><dd>{c.database.state}</dd><dt>Latency</dt><dd>{c.database.latencyMs != null ? `${c.database.latencyMs} ms` : '—'}</dd><dt>Database</dt><dd>{c.database.name}</dd><dt>Host</dt><dd className="mono" style={{ wordBreak: 'break-all' }}>{c.database.host}</dd></dl>
        </div>
        <div className="health-card">
          <div className="top"><b>🤖 AI Service</b><span className={`status-dot ${c.aiService.status}`} /></div>
          <dl className="kv"><dt>Engine</dt><dd>{c.aiService.engine || '—'} {c.aiService.version ? `v${c.aiService.version}` : ''}</dd><dt>Classifier</dt><dd>{c.aiService.vegetationClassifier == null ? '—' : c.aiService.vegetationClassifier ? 'loaded' : 'missing'}</dd><dt>Latency</dt><dd>{c.aiService.latencyMs} ms</dd><dt>URL</dt><dd className="mono">{c.aiService.url}</dd></dl>
          {c.aiService.error && <div className="tiny" style={{ color: 'var(--danger)' }}>{c.aiService.error}</div>}
        </div>
        <div className="health-card">
          <div className="top"><b>✉️ Email channel</b><span className={`status-dot ${c.mailer.status}`} /></div>
          <dl className="kv"><dt>Mode</dt><dd>{c.mailer.mode}</dd><dt>Host</dt><dd className="mono">{c.mailer.host}</dd><dt>Sent</dt><dd>{c.mailer.sent} · failed {c.mailer.failed}</dd>{c.mailer.lastSentAt && <><dt>Last</dt><dd>{new Date(c.mailer.lastSentAt).toLocaleTimeString()}</dd></>}</dl>
          {c.mailer.lastError && <div className="tiny" style={{ color: 'var(--danger)' }}>{c.mailer.lastError}</div>}
        </div>
      </div>

      <div className="grid cols-2">
        <div className="card">
          <h3>Resources</h3>
          <dl className="kv">
            <dt>API memory (RSS)</dt><dd>{r.rssMB} MB · heap {r.heapUsedMB}/{r.heapTotalMB} MB</dd>
            <dt>System memory</dt><dd>{memPct}% used of {Math.round(r.systemTotalMemMB / 1024)} GB</dd>
            <dt>CPU</dt><dd>{r.cpus} cores · load {r.loadAvg.join(' / ')}</dd>
            <dt>Platform</dt><dd>{r.platform}</dd>
          </dl>
          <div className="meter mt1"><div style={{ width: `${memPct}%` }} /></div>
        </div>
        <div className="card">
          <h3>Verification queue</h3>
          <div className="grid cols-2 tight">
            <div className="stat-card"><div className="label">Pending</div><div className="value">{data.pendingVerifications}</div></div>
            <div className="stat-card warn"><div className="label">Mismatches</div><div className="value">{data.mismatches}</div></div>
            <div className="stat-card danger"><div className="label">Unread fraud alerts</div><div className="value">{data.unreadFraudAlerts}</div></div>
            <div className="stat-card info"><div className="label">Reviews (24h)</div><div className="value">{data.reviewActionsLast24h}</div></div>
          </div>
          <p className="small muted mt1">{data.users} users · {data.ngos} NGOs · {data.projects} projects · {data.plantations} plantation records.
            {health.lastAudit && <> Last audited action: <b>{health.lastAudit.action}</b> by {health.lastAudit.userEmail} at {new Date(health.lastAudit.createdAt).toLocaleString()}.</>}</p>
        </div>
      </div>
    </>
  );
}
