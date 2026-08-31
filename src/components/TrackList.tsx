import { useState } from 'react';
import { VirtualList } from './VirtualList';
import { TrackRow } from './TrackRow';
import { TrackActionsMenu } from './TrackActionsMenu';
import { usePlayerStore } from '@/stores/playerStore';
import { useLibraryStore } from '@/stores/libraryStore';
import type { Track } from '@/types/models';

interface TrackListProps {
  tracks: Track[];
  showArtist?: boolean;
  showAlbum?: boolean;
  showIndex?: boolean;
  /** When true, virtualizes with a fixed row height — use for potentially
   * long lists (Songs, big playlists). Short, known-small lists (an album's
   * tracks) can skip this and render normally. */
  virtualize?: boolean;
  rowHeight?: number;
  emptyState?: React.ReactNode;
}

export function TrackList({
  tracks,
  showArtist = true,
  showAlbum = false,
  showIndex = false,
  virtualize = true,
  rowHeight = 64,
  emptyState,
}: TrackListProps) {
  const currentTrackId = usePlayerStore((s) => s.currentTrackId);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const playQueue = usePlayerStore((s) => s.playQueue);
  const toggleFavorite = useLibraryStore((s) => s.toggleFavorite);
  const [menuTrack, setMenuTrack] = useState<Track | null>(null);

  if (tracks.length === 0 && emptyState) return <>{emptyState}</>;

  const renderRow = (track: Track, index: number) => (
    <TrackRow
      track={track}
      showArtist={showArtist}
      showAlbum={showAlbum}
      index={showIndex ? index : undefined}
      isActive={track.id === currentTrackId}
      isPlaying={isPlaying}
      onPlay={() => void playQueue(tracks.map((t) => t.id), index)}
      onToggleFavorite={() => void toggleFavorite(track.id)}
      onOpenMenu={() => setMenuTrack(track)}
    />
  );

  return (
    <>
      {virtualize ? (
        <VirtualList
          items={tracks}
          itemHeight={rowHeight}
          getKey={(t) => t.id}
          renderItem={renderRow}
          className="scroll-area"
        />
      ) : (
        <div>
          {tracks.map((track, index) => (
            <div key={track.id}>{renderRow(track, index)}</div>
          ))}
        </div>
      )}
      <TrackActionsMenu track={menuTrack} onClose={() => setMenuTrack(null)} />
    </>
  );
}
