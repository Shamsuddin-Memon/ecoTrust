import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { errMsg } from '../api';
import { useAuth } from '../auth';
import { useToast } from '../toast';
import ProjectCard from '../components/ProjectCard';
import DashboardCharts from '../components/DashboardCharts';

export default function Dashboard() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [projects, setProjects] = useState([]);
  const [overview, setOverview] = useState(null);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [saved, setSaved] = useState([]);
  const [allCategories, setAllCategories] = useState([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    api.get('/stats/overview').then((r) => setOverview(r.data)).catch(() => {});
    api.get('/users/me/saved-searches').then((r) => setSaved(r.data.savedSearches)).catch(() => {});
    api.get('/projects').then((r) => setAllCategories([...new Set(r.data.projects.map((p) => p.category))])).catch(() => {});
  }, []);

  useEffect(() => {
    const params = {};
    if (search) params.search = search;
    if (category) params.category = category;
    const t = setTimeout(() => {
      api.get('/projects', { params }).then((r) => { setProjects(r.data.projects); setLoaded(true); }).catch(() => setLoaded(true));
    }, 250);
    return () => clearTimeout(t);
  }, [search, category]);

  async function saveSearch() {
    try {
      const res = await api.post('/users/me/saved-searches', { search, category });
      setSaved(res.data.savedSearches);
      toast(res.data.message, 'success');
    } catch (err) { toast(errMsg(err), 'error'); }
  }
  async function removeSaved(sid) {
    try {
      const res = await api.delete(`/users/me/saved-searches/${sid}`);
      setSaved(res.data.savedSearches);
    } catch (err) { toast(errMsg(err), 'error'); }
  }

  const isCurrentSaved = saved.some((s) => s.search === search && s.category === category);

  return (
    <>
      <h1 className="page-title">Hello, {user.name} 👋</h1>
      <p className="page-sub">
        {user.role === 'ngo' && 'Manage your environmental projects and field data.'}
        {user.role === 'donor' && 'Discover verified projects and track your impact.'}
        {user.role === 'admin' && 'Monitor the platform, review approvals and keep reporting trustworthy.'}
      </p>

      {overview && (
        <div className="grid cols-4 mb1">
          <div className="stat-card"><div className="label">Trees Planted</div><div className="value">{overview.treesPlanted.toLocaleString()}</div><div className="extra">{overview.treesVerified.toLocaleString()} AI-verified</div></div>
          <div className="stat-card"><div className="label">CO₂ Offset</div><div className="value">{overview.co2Tonnes} t/yr</div><div className="extra">survival-adjusted</div></div>
          <div className="stat-card"><div className="label">Verified NGOs</div><div className="value">{overview.ngos}</div><div className="extra">{overview.projects} active projects</div></div>
          <div className="stat-card"><div className="label">Donations</div><div className="value">PKR {overview.donationsTotal.toLocaleString()}</div><div className="extra">{overview.donationsCount} contributions</div></div>
        </div>
      )}

      <DashboardCharts role={user.role} />

      {user.role === 'ngo' && (
        <div className="grid cols-2 mt1 mb1">
          <div className="card lift">
            <h3>📂 My Projects</h3>
            <p className="muted small">Your current environmental projects, plantations, re-uploads and survival tracking.</p>
            <Link to="/my-projects" className="btn mt1">Open workspace</Link>
          </div>
          <div className="card lift">
            <h3>📸 Field Capture &amp; Projects</h3>
            <p className="muted small">Start a new project or upload geo-tagged plantation evidence for AI verification - works offline too.</p>
            <Link to="/start-project" className="btn mt1">Capture field data</Link>
          </div>
        </div>
      )}

      {user.role === 'donor' && user.ngoStatus == null && (
        <div className="alert info">
          🌱 <div>Are you part of an NGO? <Link to="/ngo-register">Register your NGO</Link> to create plantation projects and receive funding.</div>
        </div>
      )}
      {user.ngoStatus === 'pending' && (
        <div className="alert info">⏳ <div>Your NGO application is <b>pending admin review</b>. You will be notified once it is processed.</div></div>
      )}

      {user.role === 'admin' && overview && (
        <div className="grid cols-4 mt1 mb1">
          <div className="card lift"><h3>🗂️ Pending Approvals</h3><p className="muted small">{overview.pendingVerifications} plantation submissions await review.</p><Link to="/admin?tab=Plantation%20Review" className="btn mt1">Review now</Link></div>
          <div className="card lift"><h3>🚩 Flagged</h3><p className="muted small">{overview.mismatches} mismatches · {overview.rejected} rejected by the AI.</p><Link to="/admin?tab=Plantation%20Review" className="btn ghost mt1">Escalations</Link></div>
          <div className="card lift"><h3>👥 Users &amp; Audit</h3><p className="muted small">{overview.users} accounts. Assign roles, block accounts, audit activity.</p><Link to="/admin?tab=Manage%20Users" className="btn ghost mt1">Manage Users</Link></div>
          <div className="card lift"><h3>💓 System Health</h3><p className="muted small">API, database, AI engine and email channel status with uptime.</p><Link to="/admin?tab=System%20Health" className="btn ghost mt1">Open monitor</Link></div>
        </div>
      )}

      <h2 className="section-title">🌍 Discover Environmental Projects</h2>
      <div className="filter-bar">
        <input placeholder="Search projects…" value={search} onChange={(e) => setSearch(e.target.value)} style={{ minWidth: 240 }} />
        <select value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">All categories</option>
          {allCategories.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        {(search || category) && !isCurrentSaved && <button className="btn ghost small" onClick={saveSearch}>☆ Save this search</button>}
        {(search || category) && <button className="btn neutral small" onClick={() => { setSearch(''); setCategory(''); }}>Clear</button>}
      </div>
      {saved.length > 0 && (
        <div className="chips mb1">
          <span className="small muted">Saved searches:</span>
          {saved.map((s) => (
            <span key={s._id} className={`chip ${s.search === search && s.category === category ? 'active' : ''}`} onClick={() => { setSearch(s.search); setCategory(s.category); }}>
              ★ {s.label}
              <button className="x" title="Remove" onClick={(e) => { e.stopPropagation(); removeSaved(s._id); }}>×</button>
            </span>
          ))}
        </div>
      )}
      <div className="grid cols-3">
        {projects.map((p) => <ProjectCard key={p._id} project={p} />)}
        {!loaded && projects.length === 0 && [1, 2, 3].map((i) => <div key={i} className="skeleton" style={{ height: 220 }} />)}
        {loaded && projects.length === 0 && <div className="empty-state card"><div className="icon">🔎</div>No approved projects match your search.</div>}
      </div>
    </>
  );
}
