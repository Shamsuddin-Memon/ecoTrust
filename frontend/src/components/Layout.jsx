import { Outlet, NavLink, Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth';
import NotificationsBell from './NotificationsBell';
import OfflineSync from './OfflineSync';

const ROLE_LABEL = { ngo: 'NGO Partner', donor: 'Donor', admin: 'Administrator' };

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <Link to="/" className="brand"><span className="leaf">🌳</span> EcoTrust</Link>
          <nav className="nav-links">
            <NavLink to="/" end>Dashboard</NavLink>
            {user.role === 'ngo' && <NavLink to="/my-projects">My Projects</NavLink>}
            {user.role === 'ngo' && <NavLink to="/start-project">Start Project</NavLink>}
            {user.role === 'donor' && <NavLink to="/donations">My Donations</NavLink>}
            {user.role === 'admin' && <NavLink to="/admin">Admin Panel</NavLink>}
            <NavLink to="/analytics">Analytics</NavLink>
          </nav>
          <OfflineSync />
          <NotificationsBell />
          <Link to="/profile" className="user-chip" title="My account">
            <div className="avatar">{user.name?.[0]?.toUpperCase() || '?'}</div>
            <div className="who">
              <b>{user.name}</b>
              <span>{ROLE_LABEL[user.role] || user.role}</span>
            </div>
          </Link>
          <button className="btn neutral small" onClick={() => { logout(); navigate('/login'); }}>
            Sign Out
          </button>
        </div>
      </header>
      <main className="container">
        <Outlet />
      </main>
    </>
  );
}
