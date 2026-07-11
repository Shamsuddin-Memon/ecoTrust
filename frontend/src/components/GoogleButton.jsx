import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import api, { errMsg } from '../api';
import { useAuth } from '../auth';

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;

/**
 * "Continue with Google" via Google Identity Services (UC03).
 * Renders only when VITE_GOOGLE_CLIENT_ID is configured.
 */
export default function GoogleButton({ onError }) {
  const ref = useRef(null);
  const { login } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!CLIENT_ID) return;
    function init() {
      window.google.accounts.id.initialize({
        client_id: CLIENT_ID,
        callback: async (response) => {
          try {
            const res = await api.post('/auth/google', { credential: response.credential });
            login(res.data.token, res.data.user);
            navigate('/');
          } catch (err) {
            onError?.(errMsg(err, 'Google sign-in failed'));
          }
        },
      });
      if (!ref.current) return;
      ref.current.innerHTML = ''; // avoid a stacked button under StrictMode double-effect
      window.google.accounts.id.renderButton(ref.current, {
        theme: 'outline', size: 'large', width: 380, text: 'continue_with',
      });
    }
    if (window.google?.accounts?.id) { init(); return; }
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.onload = init;
    document.head.appendChild(script);
  }, []);

  if (!CLIENT_ID) return null;
  return (
    <>
      <div className="divider">or</div>
      <div ref={ref} />
    </>
  );
}
