import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api';
import { useAuth } from '../auth';
import ProjectCard from '../components/ProjectCard';
import DashboardCharts from '../components/DashboardCharts';

export default function Dashboard() {
  const { user } = useAuth();
  const [projects, setProjects] = useState([]);
  const [overview, setOverview] = useState(null);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');

  useEffect(() => {
    api.get('/stats/overview').then((r) => setOverview(r.data)).catch(() => {});
  }, []);

  useEffect(() => {
    const params = {};
    if (search) params.search = search;
    if (category) params.category = category;
    const t = setTimeout(() => {
      api.get('/projects', { params }).then((r) => setProjects(r.data.projects)).catch(() => {});
    }, 250);
    return () => clearTimeout(t);
  }, [search, category]);

  const categories = [...new Set(projects.map((p) => p.category))];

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
          <div className="card">
            <h3>📂 My Projects</h3>
            <p className="muted small">Your current environmental projects, plantations and survival tracking.</p>
            <Link to="/my-projects" className="btn mt1">Open My Projects</Link>
          </div>
          <div className="card">
            <h3>📸 Field Capture &amp; Projects</h3>
            <p className="muted small">Start a new project or upload geo-tagged plantation evidence for AI verification.</p>
            <Link to="/start-project" className="btn mt1">Start Project / Upload Data</Link>
          </div>
        </div>
      )}

      {user.role === 'donor' && user.ngoStatus == null && (
        <div className="alert info">
          Are you part of an NGO? <Link to="/ngo-register">Register your NGO</Link> to create
          plantation projects and receive funding.
        </div>
      )}
      {user.ngoStatus === 'pending' && (
        <div className="alert info">Your NGO application is <b>pending admin review</b>. You will be notified once it is processed.</div>
      )}

      {user.role === 'admin' && (
        <div className="grid cols-3 mt1 mb1">
          <div className="card"><h3>🗂️ Pending Approvals</h3><p className="muted small">{overview ? `${overview.pendingVerifications} plantation submissions await review.` : '…'}</p><Link to="/admin" className="btn mt1">Open Admin Panel</Link></div>
          <div className="card"><h3>👥 User Management</h3><p className="muted small">Assign roles, block accounts, audit activity.</p><Link to="/admin" className="btn ghost mt1">Manage Users</Link></div>
          <div className="card"><h3>📈 Reports</h3><p className="muted small">Platform analytics with PDF / Excel export.</p><Link to="/analytics" className="btn ghost mt1">View Analytics</Link></div>
        </div>
      )}

      <h2 className="mt2 mb1" style={{ fontSize: '1.25rem' }}>🌍 Discover Environmental Projects</h2>
      <div className="filter-bar">
        <input placeholder="Search projects…" value={search} onChange={(e) => setSearch(e.target.value)} style={{ minWidth: 240 }} />
        <select value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">All categories</option>
          {categories.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>
      <div className="grid cols-3">
        {projects.map((p) => <ProjectCard key={p._id} project={p} />)}
        {projects.length === 0 && <p className="muted">No approved projects match your search.</p>}
      </div>
    </>
  );
}
