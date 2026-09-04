import { useMemo, useState } from 'react';
import { useLibraryStore } from '@/stores/libraryStore';
import { SearchBar } from '@/components/SearchBar';
import { TrackList } from '@/components/TrackList';
import { PlaylistCard } from '@/components/Cards';
import { EmptyState } from '@/components/EmptyState';
import { SearchIcon } from '@/components/icons';
import { searchLibrary } from '@/features/search/search';
import './Search.css';

export function Search() {
  const [query, setQuery] = useState('');
  const tracks = useLibraryStore((s) => s.tracks);
  const playlists = useLibraryStore((s) => s.playlists);

  const results = useMemo(() => searchLibrary(query, tracks, playlists), [query, tracks, playlists]);
  const hasQuery = query.trim().length > 0;
  const hasResults = results.tracks.length > 0 || results.playlists.length > 0;

  return (
    <div className="page search-page">
      <h1 className="page-title font-display">Search</h1>
      <div className="search-page__bar">
        <SearchBar value={query} onChange={setQuery} autoFocus />
      </div>

      {!hasQuery && (
        <EmptyState icon={<SearchIcon size={28} />} title="Search your library" description="Find songs, artists, albums, and playlists." />
      )}

      {hasQuery && !hasResults && (
        <EmptyState icon={<SearchIcon size={28} />} title="Nothing found" description={`No results for "${query}"`} />
      )}

      {hasQuery && results.playlists.length > 0 && (
        <section className="section search-page__playlists-section">
          <div className="section-heading">
            <h2 className="section-title font-display">Playlists</h2>
          </div>
          <div className="search-page__playlists">
            {results.playlists.map((p) => (
              <PlaylistCard key={p.id} playlist={p} />
            ))}
          </div>
        </section>
      )}

      {hasQuery && results.tracks.length > 0 && (
        <section className="section search-page__tracks">
          <div className="section-heading">
            <h2 className="section-title font-display">Songs</h2>
          </div>
          <TrackList tracks={results.tracks} showArtist showAlbum />
        </section>
      )}
    </div>
  );
}
