import { useEffect, useState } from 'react';
import api, { errMsg } from '../api';
import { useAuth } from '../auth';
import { useToast } from '../toast';

const PREFS = [
  { key: 'email', title: 'Email notifications', text: 'Master switch - send an email copy of my in-app notifications' },
  { key: 'approvals', title: 'Submissions & approvals', text: 'NGO / project / plantation approvals, rejections, thank-you receipts' },
  { key: 'alerts', title: 'Fraud & anomaly alerts', text: 'AI rejections, count mismatches, low survival warnings' },
  { key: 'milestones', title: 'Milestones & impact updates', text: 'Funding milestones and verified impact on projects I support' },
  { key: 'updates', title: 'General updates', text: 'Informational messages' },
];

// Fig 5.8: My Account Settings + notification preferences + saved searches
export default function Profile() {
  const { user, saveUser } = useAuth();
  const { toast } = useToast();
  const [name, setName] = useState(user.name);
  const [email, setEmail] = useState(user.email);
  const [prefs, setPrefs] = useState(null);
  const [saved, setSaved] = useState([]);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/notifications/preferences').then((r) => setPrefs(r.data.preferences)).catch(() => {});
    api.get('/users/me/saved-searches').then((r) => setSaved(r.data.savedSearches)).catch(() => {});
  }, []);

  async function submit(e) {
    e.preventDefault();
    setMsg(''); setError('');
    try {
      const res = await api.put('/auth/me', { name, email });
      saveUser(res.data.user);
      setMsg(res.data.message);
      toast('Profile updated.', 'success');
    } catch (err) {
      const m = errMsg(err);
      setError(m); toast(m, 'error');
    }
  }

  async function togglePref(key) {
    const next = { ...prefs, [key]: !prefs[key] };
    setPrefs(next);
    try {
      const res = await api.put('/notifications/preferences', next);
      setPrefs(res.data.preferences);
      toast('Notification preferences saved.', 'success', 2500);
    } catch (err) { toast(errMsg(err), 'error'); }
  }

  async function removeSaved(sid) {
    try {
      const res = await api.delete(`/users/me/saved-searches/${sid}`);
      setSaved(res.data.savedSearches);
    } catch (err) { toast(errMsg(err), 'error'); }
  }

  return (
    <>
      <h1 className="page-title">My Account Settings</h1>
      <p className="page-sub">Profile details, notification channels and saved searches.</p>
      <div className="grid cols-2" style={{ maxWidth: 1000 }}>
        <div className="card">
          <div className="flex" style={{ gap: '1rem' }}>
            {user.avatar ? <img src={user.avatar} alt="" className="avatar" style={{ width: 64, height: 64, objectFit: 'cover' }} referrerPolicy="no-referrer" />
              : <div className="avatar" style={{ width: 64, height: 64, fontSize: '1.6rem' }}>{user.name?.[0]?.toUpperCase()}</div>}
            <div>
              <h3 style={{ marginBottom: 2 }}>{user.name}</h3>
              <span className="badge info">{user.role === 'ngo' ? 'NGO Partner' : user.role}</span>
              {user.ngoName && <div className="small muted mt1">NGO: {user.ngoName} ({user.ngoStatus})</div>}
            </div>
          </div>
          <dl className="kv mt2">
            <dt>Joined</dt><dd>{new Date(user.createdAt).toLocaleDateString()}</dd>
            <dt>Email status</dt><dd><span className={`badge ${user.isVerified ? 'success' : 'pending'}`}>{user.isVerified ? 'Verified' : 'Unverified'}</span></dd>
            <dt>Account</dt><dd><span className="badge success">Active</span></dd>
          </dl>
        </div>
        <form className="card" onSubmit={submit}>
          <h3>Edit Profile Details</h3>
          {msg && <div className="alert success">{msg}</div>}
          {error && <div className="alert error">{error}</div>}
          <div className="field mt1">
            <label>Full Name</label>
            <input value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          <div className="field">
            <label>Email Address</label>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>
          <button className="btn">Save Changes</button>
        </form>

        <div className="card">
          <h3>🔔 Notification preferences</h3>
          <p className="small muted mb1">Notifications always appear in the in-app bell. Choose which categories should also be delivered by email.</p>
          {!prefs ? <div className="skeleton" style={{ height: 120 }} /> : (
            <div className="pref-list">
              {PREFS.map((p) => (
                <label key={p.key} className="switch" style={{ opacity: p.key !== 'email' && !prefs.email ? .5 : 1 }}>
                  <input type="checkbox" checked={!!prefs[p.key]} onChange={() => togglePref(p.key)} disabled={p.key !== 'email' && !prefs.email} />
                  <span className="track" />
                  <span className="text"><b>{p.title}</b><span>{p.text}</span></span>
                </label>
              ))}
            </div>
          )}
        </div>

        <div className="card">
          <h3>★ Saved searches</h3>
          <p className="small muted mb1">Project searches you saved from the dashboard.</p>
          {saved.length === 0 && <p className="muted small">None yet - use "Save this search" on the dashboard.</p>}
          <div className="chips">
            {saved.map((s) => (
              <span key={s._id} className="chip">★ {s.label}<span className="tiny muted">· {new Date(s.createdAt).toLocaleDateString()}</span>
                <button className="x" onClick={() => removeSaved(s._id)} title="Remove">×</button></span>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
