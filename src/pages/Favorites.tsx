import { useMemo } from 'react';
import { useLibraryStore } from '@/stores/libraryStore';
import { TrackList } from '@/components/TrackList';
import { EmptyState } from '@/components/EmptyState';
import { HeartIcon } from '@/components/icons';

export function Favorites() {
  const tracks = useLibraryStore((s) => s.tracks);
  const favorites = useMemo(
    () => tracks.filter((t) => t.favorite).sort((a, b) => b.importedAt - a.importedAt),
    [tracks]
  );

  return (
    <div className="page">
      <h1 className="page-title font-display">Favorites</h1>
      <TrackList
        tracks={favorites}
        showArtist
        showAlbum
        virtualize={false}
        emptyState={
          <EmptyState
            icon={<HeartIcon size={28} />}
            title="No favorites yet"
            description="Songs you favorite will appear here."
          />
        }
      />
    </div>
  );
}
