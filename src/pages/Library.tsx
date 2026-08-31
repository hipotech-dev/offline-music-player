import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useLibraryStore } from '@/stores/libraryStore';
import { SegmentedTabs } from '@/components/SegmentedTabs';
import { TrackList } from '@/components/TrackList';
import { EmptyState } from '@/components/EmptyState';
import { AddMusicButton } from '@/components/AddMusicButton';
import { Cards } from '@/components/CardsGrid';
import { sortTracks } from '@/features/library/sortTracks';
import type { SortKey, SortDirection } from '@/types/models';
import { UploadIcon } from '@/components/icons';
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

  const sortedTracks = useMemo(() => sortTracks(tracks, sortPreference), [tracks, sortPreference]);

  const genres = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of tracks) {
      const genre = t.genre || 'Unknown Genre';
      map.set(genre, (map.get(genre) ?? 0) + 1);
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [tracks]);

  if (loaded && tracks.length === 0) {
    return (
      <div className="page">
        <h1 className="page-title font-display">Library</h1>
        <EmptyState
          icon={<UploadIcon size={28} />}
          title="Your library is empty"
          description="Import music from Files to get started."
          action={<AddMusicButton />}
        />
      </div>
    );
  }

  return (
    <div className="page library-page">
      <div className="library-page__header-row">
        <h1 className="page-title font-display">Library</h1>
        <AddMusicButton variant="icon" />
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
            <span className="text-secondary">{tracks.length} songs</span>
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
          <TrackList tracks={sortedTracks} showArtist showAlbum />
        </div>
      )}

      {tab === 'albums' && (
        <div className="library-page__tab-content">
          <Cards.Albums albums={albums} />
        </div>
      )}
      {tab === 'artists' && (
        <div className="library-page__tab-content">
          <Cards.Artists artists={artists} />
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
