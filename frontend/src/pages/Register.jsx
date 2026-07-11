import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api, { errMsg } from '../api';
import GoogleButton from '../components/GoogleButton';

export default function Register() {
  const [form, setForm] = useState({ name: '', email: '', password: '', confirm: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();

  function set(k, v) { setForm({ ...form, [k]: v }); }

  async function submit(e) {
    e.preventDefault();
    setError('');
    if (form.password !== form.confirm) { setError('Passwords do not match'); return; }
    setBusy(true);
    try {
      const res = await api.post('/auth/register', {
        name: form.name, email: form.email, password: form.password,
      });
      navigate('/login', { state: { message: res.data.message } });
    } catch (err) {
      setError(errMsg(err, 'Registration failed'));
    } finally { setBusy(false); }
  }

  return (
    <div className="auth-shell">
      <div className="auth-hero">
        <h1>Join EcoTrust</h1>
        <p className="tagline">One transparent platform for verified carbon reporting in Pakistan.</p>
        <div className="roles">
          <div className="role-item"><b>🌱 NGO Partners</b> Record projects and upload field information with GPS and photo evidence.</div>
          <div className="role-item"><b>💚 Donors</b> Contribute to projects and see their verified impact in full transparency.</div>
          <div className="role-item"><b>🛡️ Administrators</b> Verify, approve and manage operations with AI-assisted review.</div>
        </div>
      </div>
      <div className="auth-panel">
        <div className="auth-card">
          <h2>Create Account</h2>
          <p className="sub">Start making a verified impact today</p>
          {error && <div className="alert error">{error}</div>}
          <form onSubmit={submit}>
            <div className="field">
              <label>Full Name</label>
              <input value={form.name} onChange={(e) => set('name', e.target.value)} required placeholder="Your full name" />
            </div>
            <div className="field">
              <label>Email Address</label>
              <input type="email" value={form.email} onChange={(e) => set('email', e.target.value)} required placeholder="you@example.com" />
            </div>
            <div className="field">
              <label>Password</label>
              <input type="password" value={form.password} onChange={(e) => set('password', e.target.value)} required minLength={6} placeholder="At least 6 characters" />
            </div>
            <div className="field">
              <label>Confirm Password</label>
              <input type="password" value={form.confirm} onChange={(e) => set('confirm', e.target.value)} required placeholder="Repeat your password" />
            </div>
            <button className="btn block" disabled={busy}>{busy ? 'Creating…' : 'Create Account'}</button>
          </form>
          <GoogleButton onError={setError} />
          <div className="auth-footer">Already have an account? <Link to="/login">Sign In</Link></div>
        </div>
      </div>
    </div>
  );
}
