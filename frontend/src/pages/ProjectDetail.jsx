import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import api, { errMsg } from '../api';
import { useAuth } from '../auth';
import MapView from '../components/MapView';
import DonateBox from '../components/DonateBox';

export default function ProjectDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  function load() {
    api.get(`/projects/${id}`).then((r) => setData(r.data)).catch((e) => setError(errMsg(e)));
  }
  useEffect(load, [id]);

  if (!data) return <div className="page-loading">{error || 'Loading…'}</div>;
  const { project, plantations, donations, raised, impact, trustScore } = data;
  const approvedPlantations = plantations.filter((p) => p.verificationStatus === 'approved');
  const pct = Math.min(100, Math.round((raised / project.targetFunding) * 100));

  return (
    <>
      <div className="flex between wrap">
        <div>
          <h1 className="page-title">{project.title}</h1>
          <p className="page-sub">
            {project.category} · by <Link to={`/ngos/${project.ngoId._id}`}>{project.ngoId.name}</Link>
            {' '}<span className="badge verified">Trust {trustScore}/100</span>
          </p>
        </div>
        <span className={`badge ${project.status}`} style={{ alignSelf: 'flex-start' }}>{project.status}</span>
      </div>

      {error && <div className="alert error">{error}</div>}

      <div className="grid cols-4 mb1">
        <div className="stat-card"><div className="label">Raised</div><div className="value">PKR {raised.toLocaleString()}</div><div className="extra">{pct}% of {project.targetFunding.toLocaleString()}</div></div>
        <div className="stat-card"><div className="label">Trees Planted</div><div className="value">{impact.treesPlanted.toLocaleString()}</div><div className="extra">{impact.treesVerified.toLocaleString()} AI-verified</div></div>
        <div className="stat-card"><div className="label">Survival Rate</div><div className="value">{impact.avgSurvival != null ? `${impact.avgSurvival}%` : '—'}</div></div>
        <div className="stat-card"><div className="label">CO₂ Offset</div><div className="value">{impact.co2Tonnes} t/yr</div><div className="extra">survival-adjusted</div></div>
      </div>

      <div className="grid cols-2">
        <div className="card">
          <h3>About this project</h3>
          <p className="small">{project.description}</p>
          <h3 className="mt2">Plantation sites</h3>
          <MapView markers={approvedPlantations.map((p) => ({
            lat: p.latitude, lng: p.longitude,
            label: `${p.treeCount} trees · ${new Date(p.createdAt).toLocaleDateString()}`,
          }))} />
        </div>

        <div>
          {user.role === 'donor' && project.status === 'approved' && (
            <DonateBox projectId={id} projectTitle={project.title} onDone={load} />
          )}

          <div className="card">
            <h3>🌱 Verified field evidence</h3>
            {approvedPlantations.length === 0 && <p className="muted small">No verified plantation evidence yet.</p>}
            {approvedPlantations.map((p) => (
              <div key={p._id} className="mt1" style={{ borderTop: '1px solid var(--line)', paddingTop: '.8rem' }}>
                <div className="flex between small">
                  <b>{p.treeCount} trees</b>
                  <span className="muted">{new Date(p.createdAt).toLocaleDateString()}</span>
                </div>
                <div className="small muted">
                  AI detected {p.aiTreeCount ?? '—'} trees
                  {p.confidenceScore != null && ` · ${Math.round(p.confidenceScore * 100)}% confidence`}
                  {p.survivalRate != null && ` · ${p.survivalRate}% surviving`}
                </div>
                <img loading="lazy" src={p.annotatedImageUrl || p.imageUrl} alt="Plantation evidence" className="evidence-img mt1" />
              </div>
            ))}
          </div>

          <div className="card mt1">
            <h3>Recent donations</h3>
            {donations.length === 0 && <p className="muted small">Be the first to contribute!</p>}
            {donations.slice(0, 8).map((d) => (
              <div key={d._id} className="flex between small" style={{ padding: '.35rem 0' }}>
                <span>{d.donorId?.name || 'Anonymous'}{d.message ? ` — “${d.message}”` : ''}</span>
                <b>PKR {d.amount.toLocaleString()}</b>
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
