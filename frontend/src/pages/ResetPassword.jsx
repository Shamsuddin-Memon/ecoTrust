import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import api, { errMsg } from '../api';
import { useToast } from '../toast';

export default function ResetPassword() {
  const { token } = useParams();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const { toast } = useToast();

  async function submit(e) {
    e.preventDefault();
    setError('');
    if (password !== confirm) { setError('Passwords do not match'); return; }
    setBusy(true);
    try {
      const res = await api.post(`/auth/reset-password/${token}`, { password });
      toast(res.data.message, 'success');
      navigate('/login', { state: { message: res.data.message } });
    } catch (err) {
      setError(errMsg(err));
    } finally { setBusy(false); }
  }

  return (
    <div className="auth-shell">
      <div className="auth-hero">
        <h1>Set a New Password</h1>
        <p className="tagline">Choose a strong password to secure your EcoTrust account.</p>
      </div>
      <div className="auth-panel">
        <div className="auth-card">
          <h2>Reset Password</h2>
          <p className="sub">Enter and confirm your new password</p>
          {error && <div className="alert error">{error}</div>}
          <form onSubmit={submit}>
            <div className="field">
              <label>New Password</label>
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} />
            </div>
            <div className="field">
              <label>Confirm New Password</label>
              <input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required />
            </div>
            <button className="btn block" disabled={busy}>{busy ? 'Saving…' : 'Update Password'}</button>
          </form>
          <div className="auth-footer"><Link to="/login">Back to Sign In</Link></div>
        </div>
      </div>
    </div>
  );
}
