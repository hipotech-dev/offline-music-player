import { useMemo } from 'react';
import { useLibraryStore } from '@/stores/libraryStore';
import { TrackList } from '@/components/TrackList';
import { EmptyState } from '@/components/EmptyState';
import { ClockIcon } from '@/components/icons';

export function RecentlyPlayed() {
  const tracks = useLibraryStore((s) => s.tracks);
  const recent = useMemo(
    () =>
      tracks
        .filter((t) => t.lastPlayedAt != null)
        .sort((a, b) => (b.lastPlayedAt ?? 0) - (a.lastPlayedAt ?? 0)),
    [tracks]
  );

  return (
    <div className="page">
      <h1 className="page-title font-display">Recently Played</h1>
      <TrackList
        tracks={recent}
        showArtist
        showAlbum
        virtualize={false}
        emptyState={
          <EmptyState
            icon={<ClockIcon size={28} />}
            title="Nothing played yet"
            description="Songs you play will show up here."
          />
        }
      />
    </div>
  );
}
