import { createContext, useContext, useEffect, useState } from 'react';
import api from './api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const raw = localStorage.getItem('ecotrust_user');
    return raw ? JSON.parse(raw) : null;
  });
  const [loading, setLoading] = useState(!!localStorage.getItem('ecotrust_token'));

  // Re-validate the stored session on first load. If the user signs in as
  // somebody else while this request is in flight (e.g. opening /login with
  // an old token still stored), the stale answer must not overwrite the new
  // session - so the result is only applied when the token is unchanged.
  useEffect(() => {
    const token = localStorage.getItem('ecotrust_token');
    if (!token) return;
    api.get('/auth/me')
      .then((res) => {
        if (localStorage.getItem('ecotrust_token') === token) saveUser(res.data.user);
      })
      .catch(() => {
        if (localStorage.getItem('ecotrust_token') === token) logout();
      })
      .finally(() => setLoading(false));
  }, []);

  function saveUser(u) {
    setUser(u);
    localStorage.setItem('ecotrust_user', JSON.stringify(u));
  }

  function login(token, u) {
    localStorage.setItem('ecotrust_token', token);
    saveUser(u);
  }

  function logout() {
    localStorage.removeItem('ecotrust_token');
    localStorage.removeItem('ecotrust_user');
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, login, logout, saveUser, loading }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
