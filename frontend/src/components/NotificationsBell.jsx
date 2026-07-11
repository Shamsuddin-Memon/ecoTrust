import { useEffect, useRef, useState } from 'react';
import api from '../api';

const ICONS = { info: 'ℹ️', success: '✅', warning: '⚠️', fraud: '🚨', approval: '📋' };

export default function NotificationsBell() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
  const ref = useRef(null);

  async function load() {
    try {
      const res = await api.get('/notifications');
      setItems(res.data.notifications);
      setUnread(res.data.unread);
    } catch { /* ignore */ }
  }

  useEffect(() => {
    load();
    const t = setInterval(load, 15000); // light polling for near-real-time alerts
    const onClick = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    // instant refresh after an action that generates a notification (donate, upload, etc.)
    const onRefresh = () => load();
    document.addEventListener('mousedown', onClick);
    window.addEventListener('ecotrust:refresh-notifications', onRefresh);
    return () => {
      clearInterval(t);
      document.removeEventListener('mousedown', onClick);
      window.removeEventListener('ecotrust:refresh-notifications', onRefresh);
    };
  }, []);

  async function markRead(n) {
    if (!n.isRead) {
      await api.put(`/notifications/${n._id}/read`).catch(() => {});
      load();
    }
  }

  async function markAll() {
    await api.put('/notifications/read-all').catch(() => {});
    load();
  }

  return (
    <div className="bell-wrap" ref={ref}>
      <button className="bell-btn" onClick={() => setOpen(!open)} aria-label="Notifications">
        🔔
        {unread > 0 && <span className="bell-dot">{unread > 99 ? '99+' : unread}</span>}
      </button>
      {open && (
        <div className="dropdown">
          <div className="head">
            Notifications
            <button onClick={markAll}>Mark all as read</button>
          </div>
          {items.length === 0 && <div className="notif"><p>No notifications yet.</p></div>}
          {items.map((n) => (
            <div key={n._id} className={`notif ${n.isRead ? '' : 'unread'}`} onClick={() => markRead(n)}>
              <b>{ICONS[n.type] || 'ℹ️'} {n.title}</b>
              <p>{n.message}</p>
              <time>{new Date(n.createdAt).toLocaleString()}</time>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
