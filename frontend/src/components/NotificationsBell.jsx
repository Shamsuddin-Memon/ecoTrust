import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api';

const ICONS = { info: 'ℹ️', success: '✅', warning: '⚠️', fraud: '🚨', approval: '📋', milestone: '🏁' };
const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'unread', label: 'Unread' },
  { key: 'alerts', label: 'Alerts', types: ['fraud', 'warning'] },
  { key: 'approvals', label: 'Approvals', types: ['approval', 'success'] },
  { key: 'milestones', label: 'Milestones', types: ['milestone'] },
];

export default function NotificationsBell() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
  const [filter, setFilter] = useState('all');
  const ref = useRef(null);
  const navigate = useNavigate();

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
    const onRefresh = () => load();
    document.addEventListener('mousedown', onClick);
    window.addEventListener('ecotrust:refresh-notifications', onRefresh);
    return () => {
      clearInterval(t);
      document.removeEventListener('mousedown', onClick);
      window.removeEventListener('ecotrust:refresh-notifications', onRefresh);
    };
  }, []);

  async function openItem(n) {
    if (!n.isRead) {
      await api.put(`/notifications/${n._id}/read`).catch(() => {});
      load();
    }
    if (n.link) { setOpen(false); navigate(n.link); }
  }

  async function markAll() {
    await api.put('/notifications/read-all').catch(() => {});
    load();
  }

  const f = FILTERS.find((x) => x.key === filter);
  const visible = items.filter((n) => filter === 'all' ? true : filter === 'unread' ? !n.isRead : f.types.includes(n.type));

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
          <div className="filters">
            {FILTERS.map((x) => (
              <button key={x.key} className={filter === x.key ? 'active' : ''} onClick={() => setFilter(x.key)}>{x.label}</button>
            ))}
          </div>
          {visible.length === 0 && <div className="notif"><p>No notifications here.</p></div>}
          {visible.map((n) => (
            <div key={n._id} className={`notif ${n.isRead ? '' : 'unread'}`} onClick={() => openItem(n)}>
              <b>{ICONS[n.type] || 'ℹ️'} {n.title}</b>
              <p>{n.message}</p>
              <time>
                {new Date(n.createdAt).toLocaleString()}
                {n.emailed && <span title="An email copy was sent">✉️ emailed</span>}
                {n.link && <span>→ open</span>}
              </time>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
