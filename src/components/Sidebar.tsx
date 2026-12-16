import { NavLink } from 'react-router-dom';
import {
  HomeIcon,
  LibraryIcon,
  AlbumIcon,
  ArtistIcon,
  PlaylistIcon,
  SettingsIcon,
  HeartIcon,
  ClockIcon,
} from './icons';
import './Sidebar.css';

function Item({ to, label, icon: Icon, end }: { to: string; label: string; icon: typeof HomeIcon; end?: boolean }) {
  return (
    <NavLink to={to} end={end} className={({ isActive }) => `sidebar__item ${isActive ? 'sidebar__item--active' : ''}`}>
      <Icon size={19} />
      <span>{label}</span>
    </NavLink>
  );
}

export function Sidebar() {
  return (
    <aside className="sidebar">
      <div className="sidebar__brand font-display">
        <img className="brand-lockup__mark" src="brand/hipo-mark.png" alt="" /> Hipo <span className="brand-accent">Music</span>
      </div>
      <nav className="sidebar__nav">
        <Item to="/" label="Home" icon={HomeIcon} end />
        <div className="sidebar__group-label text-tertiary">Library</div>
        <Item to="/library/songs" label="Songs" icon={LibraryIcon} />
        <Item to="/library/albums" label="Albums" icon={AlbumIcon} />
        <Item to="/library/artists" label="Artists" icon={ArtistIcon} />
        <Item to="/playlists" label="Playlists" icon={PlaylistIcon} />
        <div className="sidebar__group-label text-tertiary">Quick Access</div>
        <Item to="/favorites" label="Favorites" icon={HeartIcon} />
        <Item to="/recently-played" label="Recently Played" icon={ClockIcon} />
      </nav>
      <div className="sidebar__footer">
        <Item to="/settings" label="Settings" icon={SettingsIcon} />
      </div>
    </aside>
  );
}
