import { NavLink } from 'react-router-dom';
import { HomeIcon, LibraryIcon, PlaylistIcon, SettingsIcon } from './icons';
import './BottomNavigation.css';

const ITEMS = [
  { to: '/', label: 'Home', icon: HomeIcon, end: true },
  { to: '/library', label: 'Library', icon: LibraryIcon, end: false },
  { to: '/playlists', label: 'Playlists', icon: PlaylistIcon, end: false },
  { to: '/settings', label: 'Settings', icon: SettingsIcon, end: false },
];

export function BottomNavigation() {
  return (
    <nav className="bottom-nav" aria-label="Main navigation">
      <div className="bottom-nav__pill">
        {ITEMS.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) => `bottom-nav__item ${isActive ? 'bottom-nav__item--active' : ''}`}
          >
            <span className="bottom-nav__item-content">
              <Icon size={22} />
              <span>{label}</span>
            </span>
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
