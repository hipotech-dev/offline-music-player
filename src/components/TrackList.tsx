import { useState } from 'react';
import { VirtualList } from './VirtualList';
import { TrackRow } from './TrackRow';
import { TrackActionsMenu } from './TrackActionsMenu';
import { AddToPlaylistSheet } from './AddToPlaylistSheet';
import { ConfirmDialog } from './ConfirmDialog';
import { SelectionToolbar } from './SelectionToolbar';
<<<<<<< HEAD
import { ShareSheet } from './ShareSheet';
=======
>>>>>>> e742c66095d16b7eb555c11e2231a3de1773584d
import { useToast } from './Toast';
import { usePlayerStore } from '@/stores/playerStore';
import { useLibraryStore } from '@/stores/libraryStore';
import type { Track } from '@/types/models';
import { pluralize } from '@/utils/format';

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
  /** Allow long-press-to-select and bulk actions on this list. On by
   * default — pass false for lists where it doesn't make sense (e.g. a
   * playlist's own reorderable track list, which has its own drag UI). */
  selectable?: boolean;
}

export function TrackList({
  tracks,
  showArtist = true,
  showAlbum = false,
  showIndex = false,
  virtualize = true,
  rowHeight = 64,
  emptyState,
  selectable = true,
}: TrackListProps) {
  const currentTrackId = usePlayerStore((s) => s.currentTrackId);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const playQueue = usePlayerStore((s) => s.playQueue);
  const toggleFavorite = useLibraryStore((s) => s.toggleFavorite);
  const deleteTracks = useLibraryStore((s) => s.deleteTracks);
  const { showToast } = useToast();

  const [menuTrack, setMenuTrack] = useState<Track | null>(null);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkAddOpen, setBulkAddOpen] = useState(false);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
<<<<<<< HEAD
  const [shareTracks, setShareTracks] = useState<Track[] | null>(null);
=======
>>>>>>> e742c66095d16b7eb555c11e2231a3de1773584d

  if (tracks.length === 0 && emptyState) return <>{emptyState}</>;

  const enterSelectionMode = (trackId: string) => {
    setSelectionMode(true);
    setSelectedIds(new Set([trackId]));
  };

  const toggleSelected = (trackId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(trackId)) next.delete(trackId);
      else next.add(trackId);
      if (next.size === 0) setSelectionMode(false);
      return next;
    });
  };

  const exitSelectionMode = () => {
    setSelectionMode(false);
    setSelectedIds(new Set());
  };

  const allSelected = selectedIds.size === tracks.length && tracks.length > 0;
  const selectedTrackIds = Array.from(selectedIds);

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
      selectionMode={selectable && selectionMode}
      selected={selectedIds.has(track.id)}
      onToggleSelect={() => toggleSelected(track.id)}
      onLongPress={selectable ? () => enterSelectionMode(track.id) : undefined}
    />
  );

  const toolbar = selectionMode ? (
    <SelectionToolbar
      selectedCount={selectedIds.size}
      totalCount={tracks.length}
      allSelected={allSelected}
      onSelectAll={() => setSelectedIds(allSelected ? new Set() : new Set(tracks.map((t) => t.id)))}
      onCancel={exitSelectionMode}
      onAddToPlaylist={() => setBulkAddOpen(true)}
<<<<<<< HEAD
      onShare={() => setShareTracks(tracks.filter((t) => selectedIds.has(t.id)))}
=======
>>>>>>> e742c66095d16b7eb555c11e2231a3de1773584d
      onDelete={() => setConfirmBulkDelete(true)}
    />
  ) : null;

  return (
    <>
      {virtualize ? (
        <VirtualList
          items={tracks}
          itemHeight={rowHeight}
          getKey={(t) => t.id}
          renderItem={renderRow}
          className="scroll-area"
          header={toolbar}
        />
      ) : (
        <div>
          {toolbar}
          {tracks.map((track, index) => (
            <div key={track.id}>{renderRow(track, index)}</div>
          ))}
        </div>
      )}
      <TrackActionsMenu
        track={menuTrack}
        onClose={() => setMenuTrack(null)}
        queueTrackIds={tracks.map((t) => t.id)}
      />
      <AddToPlaylistSheet
        open={bulkAddOpen}
        trackIds={selectedTrackIds}
        onClose={() => {
          setBulkAddOpen(false);
          exitSelectionMode();
        }}
      />
<<<<<<< HEAD
      <ShareSheet
        tracks={shareTracks}
        onClose={() => {
          setShareTracks(null);
          exitSelectionMode();
        }}
      />
=======
>>>>>>> e742c66095d16b7eb555c11e2231a3de1773584d
      <ConfirmDialog
        open={confirmBulkDelete}
        title={`Remove ${pluralize(selectedIds.size, 'song')} from library?`}
        description="This removes the songs and their imported audio from this device. The original files in Files are not affected."
        confirmLabel="Remove"
        destructive
        onConfirm={async () => {
          await deleteTracks(selectedTrackIds);
          setConfirmBulkDelete(false);
          showToast(`Removed ${pluralize(selectedTrackIds.length, 'song')} from library`, { variant: 'success' });
          exitSelectionMode();
        }}
        onCancel={() => setConfirmBulkDelete(false)}
      />
    </>
  );
}
