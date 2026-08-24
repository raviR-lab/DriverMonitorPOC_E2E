import { NavLink } from 'react-router-dom';

const NAV_ITEMS = [
  { to: '/', label: 'Overview', end: true, icon: '◈' },
  { to: '/regions', label: 'Regions', icon: '◐' },
  { to: '/routes', label: 'Routes', icon: '⬡' },
  { to: '/vehicles', label: 'Vehicles', icon: '⬢' },
  { to: '/alerts', label: 'Alerts', icon: '⬣' },
  { to: '/reports', label: 'Reports', icon: '▭' },
];

// Inline SVG icons for premium look (monochrome, stroke-based)
const Icons = {
  Overview: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><rect x="3" y="3" width="7" height="7" rx="1.4" /><rect x="14" y="3" width="7" height="7" rx="1.4" /><rect x="3" y="14" width="7" height="7" rx="1.4" /><rect x="14" y="14" width="7" height="7" rx="1.4" /></svg>
  ),
  Regions: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M12 21s7-5.2 7-11a7 7 0 10-14 0c0 5.8 7 11 7 11z" /><circle cx="12" cy="10" r="2.7" /></svg>
  ),
  Routes: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M3 12h8l2-7 3 14 2-7H21" strokeLinecap="round" strokeLinejoin="round" /></svg>
  ),
  Vehicles: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M5 17H3a2 2 0 01-2-2V9a2 2 0 012-2h11l4 4v4a2 2 0 01-2 2h-2" /><circle cx="7" cy="17" r="1.7" /><circle cx="16" cy="17" r="1.7" /><path d="M9 12H3" /></svg>
  ),
  Alerts: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M10.3 3.3L3.6 17a1.6 1.6 0 001.4 2.4h14a1.6 1.6 0 001.4-2.4L13.7 3.3a1.6 1.6 0 00-2.8 0z" /><path d="M12 9v5" strokeLinecap="round" /><circle cx="12" cy="17.2" r="0.9" fill="currentColor" stroke="none" /></svg>
  ),
  Reports: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M14 2H7a2 2 0 00-2 2v16a2 2 0 002 2h10a2 2 0 002-2V8z" /><path d="M14 2v6h6" /><path d="M9 14h6M9 18h6M9 10h2" strokeLinecap="round" /></svg>
  ),
};

export default function Sidebar() {
  return (
    <aside className="sidebar">
      <div className="sidebar__brand">
        <div className="sidebar__brand-mark">
          <span className="sidebar__brand-icon">◆</span>
        </div>
        <div className="sidebar__brand-text">
          <span className="sidebar__brand-title">Fleet Command</span>
          <span className="sidebar__brand-sub">Driver Monitoring • POC</span>
        </div>
      </div>

      <div className="sidebar__section-label">Navigation</div>

      <nav className="sidebar__nav">
        {NAV_ITEMS.map((item) => {
          const Icon = Icons[item.label];
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => `sidebar__link${isActive ? ' sidebar__link--active' : ''}`}
            >
              <span className="sidebar__link-icon"><Icon /></span>
              <span className="sidebar__link-label">{item.label}</span>
              <span className="sidebar__link-chevron">›</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="sidebar__footer">
        <div className="sidebar__footer-card">
          <div className="sidebar__footer-dot" />
          <div>
            <div className="sidebar__footer-title">Edge AI • Local</div>
            <div className="sidebar__footer-sub">On-vehicle detection</div>
          </div>
        </div>
        <div className="sidebar__footer-meta">v0.3 • Premium</div>
      </div>
    </aside>
  );
}
