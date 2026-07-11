import { createContext, useContext, useEffect, useState } from 'react';
import api from './api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const raw = localStorage.getItem('ecotrust_user');
    return raw ? JSON.parse(raw) : null;
  });
  const [loading, setLoading] = useState(!!localStorage.getItem('ecotrust_token'));

  useEffect(() => {
    if (!localStorage.getItem('ecotrust_token')) return;
    api.get('/auth/me')
      .then((res) => saveUser(res.data.user))
      .catch(() => logout())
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
