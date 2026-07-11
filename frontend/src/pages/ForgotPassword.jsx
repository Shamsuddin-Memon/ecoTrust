import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api, { errMsg } from '../api';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [previewUrl, setPreviewUrl] = useState('');
  const [resetToken, setResetToken] = useState('');
  const navigate = useNavigate();

  async function submit(e) {
    e.preventDefault();
    setError(''); setMsg(''); setPreviewUrl(''); setBusy(true);
    try {
      const res = await api.post('/auth/forgot-password', { email });
      setMsg(res.data.message);
      if (res.data.emailPreviewUrl) setPreviewUrl(res.data.emailPreviewUrl);
      // demo: token returned so the reset flow can be completed here
      if (res.data.demoResetToken) setResetToken(res.data.demoResetToken);
    } catch (err) {
      setError(errMsg(err));
    } finally { setBusy(false); }
  }

  return (
    <div className="auth-shell">
      <div className="auth-hero">
        <h1>Recover Access</h1>
        <p className="tagline">We will email you a secure link to reset your EcoTrust password.</p>
      </div>
      <div className="auth-panel">
        <div className="auth-card">
          <h2>Forgot Password</h2>
          <p className="sub">Enter your registered email address</p>
          {error && <div className="alert error">{error}</div>}
          {msg && <div className="alert success">{msg}</div>}
          {previewUrl && (
            <div className="alert info">
              📧 A real email was sent. <a href={previewUrl} target="_blank" rel="noreferrer">View the email here</a>.
            </div>
          )}
          {!resetToken && (
            <form onSubmit={submit}>
              <div className="field">
                <label>Email Address</label>
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="you@example.com" />
              </div>
              <button className="btn block" disabled={busy}>{busy ? 'Sending…' : 'Send Reset Link'}</button>
            </form>
          )}
          {resetToken && (
            <button className="btn block" onClick={() => navigate(`/reset-password/${resetToken}`)}>
              Continue to Reset Password
            </button>
          )}
          <div className="auth-footer"><Link to="/login">Back to Sign In</Link></div>
        </div>
      </div>
    </div>
  );
}
