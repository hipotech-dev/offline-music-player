import { useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useLibraryStore } from '@/stores/libraryStore';
import { SegmentedTabs } from '@/components/SegmentedTabs';
import { TrackList } from '@/components/TrackList';
import { EmptyState } from '@/components/EmptyState';
import { AddMusicButton } from '@/components/AddMusicButton';
import { Cards } from '@/components/CardsGrid';
import { sortTracks } from '@/features/library/sortTracks';
import type { SortKey, SortDirection } from '@/types/models';
import { UploadIcon, RefreshIcon, SearchIcon } from '@/components/icons';
import { SearchBar } from '@/components/SearchBar';
import { searchLibrary } from '@/features/search/search';
import { useDeviceSync } from '@/hooks/useDeviceSync';
import './Library.css';

type LibraryTab = 'songs' | 'albums' | 'artists' | 'genres';

const SORT_OPTIONS: { key: SortKey; label: string }[] = [
  { key: 'dateAdded', label: 'Date Added' },
  { key: 'title', label: 'Title' },
  { key: 'artist', label: 'Artist' },
  { key: 'album', label: 'Album' },
  { key: 'lastPlayedAt', label: 'Recently Played' },
  { key: 'playCount', label: 'Play Count' },
  { key: 'duration', label: 'Duration' },
];

export function Library() {
  const navigate = useNavigate();
  const { tab = 'songs' } = useParams<{ tab: LibraryTab }>();
  const tracks = useLibraryStore((s) => s.tracks);
  const albums = useLibraryStore((s) => s.albums);
  const artists = useLibraryStore((s) => s.artists);
  const loaded = useLibraryStore((s) => s.loaded);
  const sortPreference = useLibraryStore((s) => s.sortPreference);
  const setSortPreference = useLibraryStore((s) => s.setSortPreference);
  const [sortMenuOpen, setSortMenuOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [searchParams] = useSearchParams();
  const deviceSync = useDeviceSync();
  const q = query.trim().toLowerCase();

  const sortedTracks = useMemo(() => sortTracks(tracks, sortPreference), [tracks, sortPreference]);

  const visibleTracks = useMemo(
    () => (q ? searchLibrary(query, sortedTracks, []).tracks : sortedTracks),
    [q, query, sortedTracks]
  );
  const visibleAlbums = useMemo(
    () => (q ? albums.filter((a) => `${a.name} ${a.artist}`.toLowerCase().includes(q)) : albums),
    [q, albums]
  );
  const visibleArtists = useMemo(
    () => (q ? artists.filter((a) => a.name.toLowerCase().includes(q)) : artists),
    [q, artists]
  );

  const genres = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of tracks) {
      const genre = t.genre || 'Unknown Genre';
      map.set(genre, (map.get(genre) ?? 0) + 1);
    }
    return Array.from(map.entries())
      .filter(([g]) => !q || g.toLowerCase().includes(q))
      .sort((a, b) => a[0].localeCompare(b[0]));
  }, [tracks, q]);

  if (loaded && tracks.length === 0) {
    return (
      <div className="page">
        <h1 className="page-title font-display">Library</h1>
        <EmptyState
          icon={<UploadIcon size={28} />}
          title="Your library is empty"
          description={
            deviceSync.available
              ? 'Scan this phone for songs, or import files by hand.'
              : 'Import music from Files to get started.'
          }
          action={
            <div className="library-page__empty-actions">
              {deviceSync.available && (
                <button className="pill-button" onClick={() => void deviceSync.sync()} disabled={deviceSync.syncing}>
                  <RefreshIcon size={16} /> {deviceSync.syncing ? 'Scanning\u2026' : 'Scan phone for music'}
                </button>
              )}
              <AddMusicButton />
            </div>
          }
        />
      </div>
    );
  }

  return (
    <div className="page library-page">
      <div className="library-page__header-row">
        <h1 className="page-title font-display">Library</h1>
        <div className="library-page__header-actions">
          {deviceSync.available && (
            <button
              className={`library-page__sync-button${deviceSync.syncing ? ' library-page__sync-button--spinning' : ''}`}
              onClick={() => void deviceSync.sync()}
              disabled={deviceSync.syncing}
              aria-label="Scan phone for new songs"
            >
              <RefreshIcon size={20} />
            </button>
          )}
          <AddMusicButton variant="icon" />
        </div>
      </div>
      <div className="library-page__search">
        <SearchBar
          value={query}
          onChange={setQuery}
          placeholder="Search songs, artists, albums..."
          autoFocus={searchParams.get('focus') === 'search'}
        />
      </div>
      <SegmentedTabs
        value={tab as LibraryTab}
        onChange={(v) => navigate(`/library/${v}`)}
        options={[
          { value: 'songs', label: 'Songs' },
          { value: 'albums', label: 'Albums' },
          { value: 'artists', label: 'Artists' },
          { value: 'genres', label: 'Genres' },
        ]}
      />

      {tab === 'songs' && (
        <div className="library-page__songs">
          <div className="library-page__sort-row">
            <span className="text-secondary">{q ? `${visibleTracks.length} of ${tracks.length} songs` : `${tracks.length} songs`}</span>
            <button className="library-page__sort-button" onClick={() => setSortMenuOpen((v) => !v)}>
              Sort: {SORT_OPTIONS.find((o) => o.key === sortPreference.key)?.label}
            </button>
          </div>
          {sortMenuOpen && (
            <div className="library-page__sort-menu">
              {SORT_OPTIONS.map((opt) => (
                <button
                  key={opt.key}
                  className="library-page__sort-option"
                  onClick={() => {
                    const direction: SortDirection =
                      opt.key === sortPreference.key && sortPreference.direction === 'desc' ? 'asc' : 'desc';
                    void setSortPreference({ key: opt.key, direction });
                    setSortMenuOpen(false);
                  }}
                >
                  {opt.label}
                  {opt.key === sortPreference.key ? (sortPreference.direction === 'desc' ? ' \u2193' : ' \u2191') : ''}
                </button>
              ))}
            </div>
          )}
          {q && visibleTracks.length === 0 ? (
            <EmptyState icon={<SearchIcon size={28} />} title="Nothing found" description={`No songs match "${query}"`} />
          ) : (
            <TrackList tracks={visibleTracks} showArtist showAlbum />
          )}
        </div>
      )}

      {tab === 'albums' && (
        <div className="library-page__tab-content">
          <Cards.Albums albums={visibleAlbums} />
        </div>
      )}
      {tab === 'artists' && (
        <div className="library-page__tab-content">
          <Cards.Artists artists={visibleArtists} />
        </div>
      )}

      {tab === 'genres' && (
        <div className="library-page__tab-content">
          <ul className="library-page__genre-list">
            {genres.map(([genre, count]) => (
              <li key={genre}>
                <button
                  className="library-page__genre-item"
                  onClick={() => navigate(`/genre/${encodeURIComponent(genre)}`)}
                >
                  <span>{genre}</span>
                  <span className="text-tertiary">{count}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
