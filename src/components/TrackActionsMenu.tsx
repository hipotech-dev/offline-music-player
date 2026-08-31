import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Track } from '@/types/models';
import { usePlayerStore } from '@/stores/playerStore';
import { useLibraryStore } from '@/stores/libraryStore';
import { useToast } from './Toast';
import { ActionSheet, type ActionSheetItem } from './ActionSheet';
import { AddToPlaylistSheet } from './AddToPlaylistSheet';
import { EditMetadataDialog } from './EditMetadataDialog';
import { ConfirmDialog } from './ConfirmDialog';
import {
  PlayIcon,
  NextIcon,
  QueueIcon,
  PlaylistIcon,
  HeartIcon,
  AlbumIcon,
  ArtistIcon,
  EditIcon,
  TrashIcon,
} from './icons';

interface TrackActionsMenuProps {
  track: Track | null;
  onClose: () => void;
}

export function TrackActionsMenu({ track, onClose }: TrackActionsMenuProps) {
  const navigate = useNavigate();
  const playTrackNow = usePlayerStore((s) => s.playTrackNow);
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

  if (!track) return null;

  const album = albums.find((a) => a.trackIds.includes(track.id));
  const artist = artists.find((a) => a.trackIds.includes(track.id));

  const items: ActionSheetItem[] = [
    { key: 'play', label: 'Play', icon: <PlayIcon size={18} />, onSelect: () => void playTrackNow(track.id) },
    { key: 'play-next', label: 'Play Next', icon: <NextIcon size={18} />, onSelect: () => playNext(track.id) },
    { key: 'add-queue', label: 'Add to Queue', icon: <QueueIcon size={18} />, onSelect: () => addToQueue(track.id) },
    {
      key: 'add-playlist',
      label: 'Add to Playlist',
      icon: <PlaylistIcon size={18} />,
      onSelect: () => setAddToPlaylistOpen(true),
    },
    {
      key: 'favorite',
      label: track.favorite ? 'Remove from Favorites' : 'Add to Favorites',
      icon: <HeartIcon size={18} filled={track.favorite} />,
      onSelect: () => void toggleFavorite(track.id),
    },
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
      <ActionSheet open title={track.title} subtitle={track.artist || 'Unknown Artist'} items={items} onClose={onClose} />
      <AddToPlaylistSheet open={addToPlaylistOpen} trackIds={[track.id]} onClose={() => setAddToPlaylistOpen(false)} />
      {editOpen && <EditMetadataDialog track={track} onClose={() => setEditOpen(false)} />}
      <ConfirmDialog
        open={confirmRemove}
        title="Remove from library?"
        description="This removes the song and its imported audio from this device. The original file in Files is not affected."
        confirmLabel="Remove"
        destructive
        onConfirm={async () => {
          await deleteTrack(track.id);
          setConfirmRemove(false);
          showToast('Removed from library', { variant: 'success' });
          onClose();
        }}
        onCancel={() => setConfirmRemove(false)}
      />
    </>
  );
}
