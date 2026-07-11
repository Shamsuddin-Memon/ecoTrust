import { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import api, { errMsg } from '../api';
import { useAuth } from '../auth';
import GoogleButton from '../components/GoogleButton';

export default function Login() {
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(location.state?.message || '');
  const [busy, setBusy] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  async function submit(e) {
    e.preventDefault();
    setError(''); setBusy(true);
    try {
      const res = await api.post('/auth/login', { email, password });
      login(res.data.token, res.data.user);
      navigate('/');
    } catch (err) {
      setError(errMsg(err, 'Sign in failed'));
    } finally { setBusy(false); }
  }

  return (
    <div className="auth-shell">
      <div className="auth-hero">
        <h1>🌳 EcoTrust</h1>
        <p className="tagline">
          Building trust for the environment. Connect NGOs, donors and field
          teams on one transparent platform.
        </p>
        <div className="stats">
          <div className="stat"><b>50+</b> NGO Partners</div>
          <div className="stat"><b>10K+</b> Trees Planted</div>
          <div className="stat"><b>99%</b> Transparency</div>
        </div>
      </div>
      <div className="auth-panel">
        <div className="auth-card">
          <h2>Welcome Back</h2>
          <p className="sub">Sign in to your EcoTrust account</p>
          {notice && <div className="alert success">{notice}</div>}
          {error && <div className="alert error">{error}</div>}
          <form onSubmit={submit}>
            <div className="field">
              <label>Email Address</label>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="you@example.com" />
            </div>
            <div className="field">
              <label>Password</label>
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required placeholder="••••••••" />
            </div>
            <button className="btn block" disabled={busy}>{busy ? 'Signing in…' : 'Sign In'}</button>
          </form>
          <GoogleButton onError={setError} />
          <div className="auth-footer">
            <Link to="/forgot-password">Forgot your password?</Link>
            <div style={{ marginTop: 8 }}>New to EcoTrust? <Link to="/register">Sign Up</Link></div>
          </div>
        </div>
      </div>
    </div>
  );
}
