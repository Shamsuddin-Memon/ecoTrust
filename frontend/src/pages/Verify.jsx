import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import api, { errMsg } from '../api';

// Consumes the emailed verification link: GET /api/auth/verify/:token (UC01)
export default function Verify() {
  const { token } = useParams();
  const [status, setStatus] = useState('verifying');
  const [message, setMessage] = useState('Verifying your email…');

  useEffect(() => {
    api.get(`/auth/verify/${token}`)
      .then((res) => { setStatus('ok'); setMessage(res.data.message); })
      .catch((err) => { setStatus('error'); setMessage(errMsg(err, 'Verification failed')); });
  }, [token]);

  return (
    <div className="auth-shell">
      <div className="auth-hero">
        <h1>Email Verification</h1>
        <p className="tagline">Confirming your EcoTrust account so you can sign in.</p>
      </div>
      <div className="auth-panel">
        <div className="auth-card">
          <h2>{status === 'ok' ? '✅ Verified' : status === 'error' ? '⚠️ Problem' : '⏳ Please wait'}</h2>
          <div className={`alert ${status === 'ok' ? 'success' : status === 'error' ? 'error' : 'info'}`}>{message}</div>
          <div className="auth-footer"><Link to="/login">Go to Sign In</Link></div>
        </div>
      </div>
    </div>
  );
}
