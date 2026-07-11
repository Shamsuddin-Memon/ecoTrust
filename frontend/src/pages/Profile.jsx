import { useState } from 'react';
import api, { errMsg } from '../api';
import { useAuth } from '../auth';
import { useToast } from '../toast';

// Fig 5.8: My Account Settings
export default function Profile() {
  const { user, saveUser } = useAuth();
  const { toast } = useToast();
  const [name, setName] = useState(user.name);
  const [email, setEmail] = useState(user.email);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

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

  return (
    <>
      <h1 className="page-title">My Account Settings</h1>
      <div className="grid cols-2" style={{ maxWidth: 900 }}>
        <div className="card">
          <div className="flex" style={{ gap: '1rem' }}>
            <div className="avatar" style={{ width: 64, height: 64, fontSize: '1.6rem' }}>{user.name?.[0]?.toUpperCase()}</div>
            <div>
              <h3 style={{ marginBottom: 2 }}>{user.name}</h3>
              <span className="badge info">{user.role === 'ngo' ? 'NGO Partner' : user.role}</span>
              {user.ngoName && <div className="small muted mt1">NGO: {user.ngoName} ({user.ngoStatus})</div>}
            </div>
          </div>
          <p className="small muted mt2">
            Joined {new Date(user.createdAt).toLocaleDateString()}<br />
            Status: <span className="badge success">{user.isVerified ? 'Verified' : 'Unverified'}</span>{' '}
            <span className="badge success">Active</span>
          </p>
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
      </div>
    </>
  );
}
