import { Link } from 'react-router-dom';

export default function ProjectCard({ project }) {
  const pct = Math.min(100, Math.round(((project.raised || 0) / project.targetFunding) * 100));
  return (
    <div className="project-card">
      <div className="cover" />
      <div className="body">
        <div className="flex between">
          <h3>{project.title}</h3>
          <span className={`badge ${project.status}`}>{project.status}</span>
        </div>
        <div className="small muted">
          {project.category} · {project.ngoId?.name || 'NGO'}
          {project.ngoId?.status === 'approved' && <span className="badge verified" style={{ marginLeft: 6 }}>Verified NGO</span>}
        </div>
        <p className="desc">{project.description?.slice(0, 140)}{project.description?.length > 140 ? '…' : ''}</p>
        <div>
          <div className="flex between small">
            <span><b>PKR {(project.raised || 0).toLocaleString()}</b> raised</span>
            <span className="muted">{pct}% of PKR {project.targetFunding.toLocaleString()}</span>
          </div>
          <div className="progress" style={{ marginTop: 6 }}><div style={{ width: `${pct}%` }} /></div>
        </div>
        <div className="flex between mt1">
          <span className="small muted">{new Date(project.createdAt).toLocaleDateString()}</span>
          <Link className="btn small" to={`/projects/${project._id}`}>Details</Link>
        </div>
      </div>
    </div>
  );
}
