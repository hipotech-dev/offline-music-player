import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Track } from '@/types/models';
import { usePlayerStore } from '@/stores/playerStore';
import { useLibraryStore } from '@/stores/libraryStore';
import { useToast } from './Toast';
import { ActionSheet, type ActionSheetItem } from './ActionSheet';
import { AddToPlaylistSheet } from './AddToPlaylistSheet';
import { EditMetadataDialog } from './EditMetadataDialog';
import { ConfirmDialog } from './ConfirmDialog';
<<<<<<< HEAD
import { ShareSheet } from './ShareSheet';
=======
>>>>>>> e742c66095d16b7eb555c11e2231a3de1773584d
import {
  PlayIcon,
  NextIcon,
  QueueIcon,
  PlaylistIcon,
<<<<<<< HEAD
  ShareIcon,
=======
>>>>>>> e742c66095d16b7eb555c11e2231a3de1773584d
  HeartIcon,
  AlbumIcon,
  ArtistIcon,
  EditIcon,
  TrashIcon,
} from './icons';

interface TrackActionsMenuProps {
  track: Track | null;
  onClose: () => void;
  /** Ordered track ids of the list this menu was opened from (Songs tab,
   * an album, a playlist, a Home carousel, etc). When provided, "Play"
   * starts that whole list as the queue positioned at this track, so
   * lock-screen/hardware previous/next and in-app skip controls have
   * somewhere to go. Without it, "Play" falls back to a single-track
   * queue, which is why next/previous used to just replay the same song. */
  queueTrackIds?: string[];
}

export function TrackActionsMenu({ track, onClose, queueTrackIds }: TrackActionsMenuProps) {
  const navigate = useNavigate();
  const playTrackNow = usePlayerStore((s) => s.playTrackNow);
  const playQueue = usePlayerStore((s) => s.playQueue);
  const playNext = usePlayerStore((s) => s.playNext);
  const addToQueue = usePlayerStore((s) => s.addToQueue);
  const toggleFavorite = useLibraryStore((s) => s.toggleFavorite);
  const deleteTrack = useLibraryStore((s) => s.deleteTrack);
  const albums = useLibraryStore((s) => s.albums);
  const artists = useLibraryStore((s) => s.artists);
  const { showToast } = useToast();

  const [addToPlaylistOpen, setAddToPlaylistOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
<<<<<<< HEAD
  const [shareOpen, setShareOpen] = useState(false);
=======
>>>>>>> e742c66095d16b7eb555c11e2231a3de1773584d

  // The ActionSheet's onSelect handlers open a sub-dialog (Edit Song Info,
  // Add to Playlist) *and then* the sheet calls onClose(), which the parent
  // uses to clear its `track` state. If this component unmounted the
  // instant `track` went null (as `if (!track) return null` would do), the
  // sub-dialog we just asked to open would be torn down in the same tick,
  // before it ever had a chance to render — so "Edit Song Info" appeared to
  // do nothing on the first tap. Caching the last non-null track keeps this
  // component (and any sub-dialog it opened) alive after the sheet itself
  // closes; only the ActionSheet's `open` prop tracks the live `track`.
  const [activeTrack, setActiveTrack] = useState<Track | null>(track);
  useEffect(() => {
    if (track) setActiveTrack(track);
  }, [track]);

  if (!activeTrack) return null;

  const album = albums.find((a) => a.trackIds.includes(activeTrack.id));
  const artist = artists.find((a) => a.trackIds.includes(activeTrack.id));

  const playThisTrack = () => {
    const index = queueTrackIds?.indexOf(activeTrack.id) ?? -1;
    if (queueTrackIds && index !== -1) {
      void playQueue(queueTrackIds, index);
    } else {
      void playTrackNow(activeTrack.id);
    }
  };

  const items: ActionSheetItem[] = [
    { key: 'play', label: 'Play', icon: <PlayIcon size={18} />, onSelect: playThisTrack },
    { key: 'play-next', label: 'Play Next', icon: <NextIcon size={18} />, onSelect: () => playNext(activeTrack.id) },
    { key: 'add-queue', label: 'Add to Queue', icon: <QueueIcon size={18} />, onSelect: () => addToQueue(activeTrack.id) },
    {
      key: 'add-playlist',
      label: 'Add to Playlist',
      icon: <PlaylistIcon size={18} />,
      onSelect: () => setAddToPlaylistOpen(true),
    },
    {
      key: 'favorite',
      label: activeTrack.favorite ? 'Remove from Favorites' : 'Add to Favorites',
      icon: <HeartIcon size={18} filled={activeTrack.favorite} />,
      onSelect: () => void toggleFavorite(activeTrack.id),
    },
<<<<<<< HEAD
    { key: 'share', label: 'Share', icon: <ShareIcon size={18} />, onSelect: () => setShareOpen(true) },
=======
>>>>>>> e742c66095d16b7eb555c11e2231a3de1773584d
    ...(album
      ? [
          {
            key: 'view-album',
            label: 'View Album',
            icon: <AlbumIcon size={18} />,
            onSelect: () => navigate(`/album/${encodeURIComponent(album.id)}`),
          },
        ]
      : []),
    ...(artist
      ? [
          {
            key: 'view-artist',
            label: 'View Artist',
            icon: <ArtistIcon size={18} />,
            onSelect: () => navigate(`/artist/${encodeURIComponent(artist.id)}`),
          },
        ]
      : []),
    { key: 'edit', label: 'Edit Song Info', icon: <EditIcon size={18} />, onSelect: () => setEditOpen(true) },
    {
      key: 'remove',
      label: 'Remove from Library',
      icon: <TrashIcon size={18} />,
      destructive: true,
      onSelect: () => setConfirmRemove(true),
    },
  ];

  return (
    <>
      <ActionSheet
        open={track != null}
        title={activeTrack.title}
        subtitle={activeTrack.artist || 'Unknown Artist'}
        items={items}
        onClose={onClose}
      />
      <AddToPlaylistSheet
        open={addToPlaylistOpen}
        trackIds={[activeTrack.id]}
        onClose={() => setAddToPlaylistOpen(false)}
      />
      {editOpen && <EditMetadataDialog track={activeTrack} onClose={() => setEditOpen(false)} />}
<<<<<<< HEAD
      <ShareSheet tracks={shareOpen ? [activeTrack] : null} onClose={() => setShareOpen(false)} />
=======
>>>>>>> e742c66095d16b7eb555c11e2231a3de1773584d
      <ConfirmDialog
        open={confirmRemove}
        title="Remove from library?"
        description="This removes the song and its imported audio from this device. The original file in Files is not affected."
        confirmLabel="Remove"
        destructive
        onConfirm={async () => {
          await deleteTrack(activeTrack.id);
          setConfirmRemove(false);
          showToast('Removed from library', { variant: 'success' });
          onClose();
        }}
        onCancel={() => setConfirmRemove(false)}
      />
    </>
  );
}
