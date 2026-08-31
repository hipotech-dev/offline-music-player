import { NavLink } from 'react-router-dom';
import { HomeIcon, LibraryIcon, PlaylistIcon, SearchIcon } from './icons';
import './BottomNavigation.css';

const ITEMS = [
  { to: '/', label: 'Home', icon: HomeIcon, end: true },
  { to: '/library', label: 'Library', icon: LibraryIcon, end: false },
  { to: '/playlists', label: 'Playlists', icon: PlaylistIcon, end: false },
  { to: '/search', label: 'Search', icon: SearchIcon, end: false },
];

export function BottomNavigation() {
  return (
    <nav className="bottom-nav" aria-label="Main navigation">
      {ITEMS.map(({ to, label, icon: Icon, end }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          className={({ isActive }) => `bottom-nav__item ${isActive ? 'bottom-nav__item--active' : ''}`}
        >
          <Icon size={23} />
          <span>{label}</span>
        </NavLink>
      ))}
    </nav>
  );
}
