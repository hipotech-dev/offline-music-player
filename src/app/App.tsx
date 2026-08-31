import { Routes, Route, Navigate } from 'react-router-dom';
import { AppShell } from './AppShell';
import { Home } from '@/pages/Home';
import { Library } from '@/pages/Library';
import { AlbumDetail } from '@/pages/AlbumDetail';
import { ArtistDetail } from '@/pages/ArtistDetail';
import { GenreDetail } from '@/pages/GenreDetail';
import { Playlists } from '@/pages/Playlists';
import { PlaylistDetail } from '@/pages/PlaylistDetail';
import { Search } from '@/pages/Search';
import { Favorites } from '@/pages/Favorites';
import { RecentlyPlayed } from '@/pages/RecentlyPlayed';
import { Settings } from '@/pages/Settings';

export function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route path="/" element={<Home />} />
        <Route path="/library" element={<Navigate to="/library/songs" replace />} />
        <Route path="/library/:tab" element={<Library />} />
        <Route path="/album/:id" element={<AlbumDetail />} />
        <Route path="/artist/:id" element={<ArtistDetail />} />
        <Route path="/genre/:genre" element={<GenreDetail />} />
        <Route path="/playlists" element={<Playlists />} />
        <Route path="/playlist/:id" element={<PlaylistDetail />} />
        <Route path="/search" element={<Search />} />
        <Route path="/favorites" element={<Favorites />} />
        <Route path="/recently-played" element={<RecentlyPlayed />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
