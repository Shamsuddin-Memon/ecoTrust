import axios from 'axios';

const api = axios.create({ baseURL: '/api' });

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('ecotrust_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (err) => {
    // Only force a logout redirect when an actual session existed (expired
    // token). A 401 from login/register/Google is a form error the page
    // should display itself, so leave those alone.
    if (err.response?.status === 401 && localStorage.getItem('ecotrust_token')) {
      localStorage.removeItem('ecotrust_token');
      localStorage.removeItem('ecotrust_user');
      if (!window.location.pathname.startsWith('/login')) window.location.href = '/login';
    }
    return Promise.reject(err);
  }
);

export function errMsg(err, fallback = 'Something went wrong') {
  return err?.response?.data?.message || err?.message || fallback;
}

// Ask the notification bell to refresh immediately (after an action that
// generates a notification, instead of waiting for the poll interval).
export function refreshNotifications() {
  window.dispatchEvent(new Event('ecotrust:refresh-notifications'));
}

export default api;
