import { useEffect, useState } from 'react';
import api from '../api';
import { Bar, Doughnut, GREEN, AMBER } from '../charts';

// Role-specific charts embedded on the dashboard.
export default function DashboardCharts({ role }) {
  const [donor, setDonor] = useState(null);
  const [ngo, setNgo] = useState(null);

  useEffect(() => {
    if (role === 'donor') {
      api.get('/donations/mine').then((r) => setDonor(r.data)).catch(() => {});
    } else if (role === 'ngo') {
      Promise.all([
        api.get('/projects', { params: { mine: 'true' } }),
        api.get('/plantations'),
      ]).then(([p, pl]) => setNgo({ projects: p.data.projects, plantations: pl.data.plantations })).catch(() => {});
    }
  }, [role]);

  if (role === 'donor') {
    if (!donor || donor.donations.length === 0) return null;
    // sum donations by project
    const byProject = {};
    for (const d of donor.donations) {
      const t = d.projectId?.title || 'Other';
      byProject[t] = (byProject[t] || 0) + d.amount;
    }
    const data = {
      labels: Object.keys(byProject),
      datasets: [{ label: 'Your donations (PKR)', data: Object.values(byProject), backgroundColor: GREEN, borderRadius: 6 }],
    };
    return (
      <div className="grid cols-2 mb1">
        <div className="card"><h3>💚 Your contributions by project</h3><Bar data={data} options={{ plugins: { legend: { display: false } } }} /></div>
        <div className="card">
          <h3>🌍 Your verified impact</h3>
          <div className="grid cols-2 mt1">
            <div className="stat-card"><div className="label">Trees funded</div><div className="value">{donor.impact.treesPlanted.toLocaleString()}</div></div>
            <div className="stat-card"><div className="label">CO₂ impact</div><div className="value">{donor.impact.co2Tonnes} t/yr</div></div>
            <div className="stat-card"><div className="label">Projects</div><div className="value">{donor.projectsSupported}</div></div>
            <div className="stat-card"><div className="label">Total given</div><div className="value" style={{ fontSize: '1.2rem' }}>PKR {donor.total.toLocaleString()}</div></div>
          </div>
        </div>
      </div>
    );
  }

  if (role === 'ngo') {
    if (!ngo || ngo.plantations.length === 0) return null;
    // trees per project (approved plantations)
    const byProject = {};
    const statusCounts = { approved: 0, pending: 0, rejected: 0, mismatch: 0 };
    for (const pl of ngo.plantations) {
      const t = pl.projectId?.title || 'Project';
      byProject[t] = (byProject[t] || 0) + pl.treeCount;
      statusCounts[pl.verificationStatus] = (statusCounts[pl.verificationStatus] || 0) + 1;
    }
    const treesData = {
      labels: Object.keys(byProject),
      datasets: [{ label: 'Trees planted', data: Object.values(byProject), backgroundColor: GREEN, borderRadius: 6 }],
    };
    const statusData = {
      labels: ['Approved', 'Pending', 'Rejected', 'Mismatch'],
      datasets: [{
        data: [statusCounts.approved, statusCounts.pending, statusCounts.rejected, statusCounts.mismatch],
        backgroundColor: [GREEN, '#eab308', '#dc2626', AMBER],
      }],
    };
    return (
      <div className="grid cols-2 mb1">
        <div className="card"><h3>🌳 Trees planted per project</h3><Bar data={treesData} options={{ plugins: { legend: { display: false } } }} /></div>
        <div className="card"><h3>✅ Verification status of your submissions</h3><div style={{ maxWidth: 340, margin: "0 auto" }}><Doughnut data={statusData} /></div></div>
      </div>
    );
  }

  return null;
}
