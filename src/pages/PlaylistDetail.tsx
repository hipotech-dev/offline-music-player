import { useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useLibraryStore } from '@/stores/libraryStore';
import { usePlayerStore } from '@/stores/playerStore';
import { AlbumArt } from '@/components/AlbumArt';
import { TrackRow } from '@/components/TrackRow';
import { TrackActionsMenu } from '@/components/TrackActionsMenu';
import { PickTracksSheet } from '@/components/PickTracksSheet';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { EmptyState } from '@/components/EmptyState';
import { useToast } from '@/components/Toast';
import { CameraIcon, ChevronLeftIcon, EditIcon, PlayIcon, PlaylistIcon, PlusIcon, ShuffleIcon, TrashIcon } from '@/components/icons';
import { pluralize, formatDuration } from '@/utils/format';
import type { Track } from '@/types/models';
import './DetailPage.css';

export function PlaylistDetail() {
  const { id = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const playlists = useLibraryStore((s) => s.playlists);
  const tracks = useLibraryStore((s) => s.tracks);
  const removeTrackFromPlaylist = useLibraryStore((s) => s.removeTrackFromPlaylist);
  const reorderPlaylist = useLibraryStore((s) => s.reorderPlaylist);
  const renamePlaylist = useLibraryStore((s) => s.renamePlaylist);
  const setPlaylistArtwork = useLibraryStore((s) => s.setPlaylistArtwork);
  const deletePlaylist = useLibraryStore((s) => s.deletePlaylist);
  const playQueue = usePlayerStore((s) => s.playQueue);
  const currentTrackId = usePlayerStore((s) => s.currentTrackId);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const toggleFavorite = useLibraryStore((s) => s.toggleFavorite);
  const { showToast } = useToast();

  const [renaming, setRenaming] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [menuTrack, setMenuTrack] = useState<Track | null>(null);
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [addSongsOpen, setAddSongsOpen] = useState(false);
  const [savingArtwork, setSavingArtwork] = useState(false);
  const artworkInputRef = useRef<HTMLInputElement>(null);

  const playlist = playlists.find((p) => p.id === decodeURIComponent(id));
  const playlistTracks = useMemo(() => {
    if (!playlist) return [];
    const byId = new Map(tracks.map((t) => [t.id, t]));
    return playlist.trackIds.map((tid) => byId.get(tid)).filter((t): t is Track => !!t);
  }, [playlist, tracks]);

  if (!playlist) {
    return (
      <div className="page">
        <button className="back-button" onClick={() => navigate(-1)}>
          <ChevronLeftIcon size={18} /> Back
        </button>
      </div>
    );
  }

  const ids = playlistTracks.map((t) => t.id);
  const totalDuration = playlistTracks.reduce((sum, t) => sum + t.duration, 0);

  const handlePickArtwork = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setSavingArtwork(true);
    try {
      await setPlaylistArtwork(playlist.id, file);
    } catch {
      showToast("Couldn't update the cover. Try again.", { variant: 'error' });
    } finally {
      setSavingArtwork(false);
    }
  };

  return (
    <div className="page detail-page">
      <button className="back-button" onClick={() => navigate(-1)}>
        <ChevronLeftIcon size={18} /> Back
      </button>
      <div className="detail-header">
        {/* Every playlist can get a custom cover — tap the art to pick an
         * image from the device, same picker pattern as editing a track's
         * embedded artwork. Falls back to the generated gradient+initial
         * placeholder (via AlbumArt) until one is set. */}
        <button
          type="button"
          className="detail-header__art-button"
          onClick={() => artworkInputRef.current?.click()}
          disabled={savingArtwork}
          aria-label={playlist.artworkId ? 'Change playlist cover' : 'Add playlist cover'}
        >
          <AlbumArt artworkId={playlist.artworkId} seed={playlist.name} rounded="lg" className="detail-header__art" />
          <span className="detail-header__art-badge" aria-hidden="true">
            <CameraIcon size={16} />
          </span>
        </button>
        <input
          ref={artworkInputRef}
          type="file"
          accept="image/*"
          className="visually-hidden"
          onChange={handlePickArtwork}
        />
        {renaming ? (
          <input
            autoFocus
            className="detail-header__rename-input"
            value={nameDraft}
            onChange={(e) => setNameDraft(e.target.value)}
            onBlur={async () => {
              if (nameDraft.trim()) await renamePlaylist(playlist.id, nameDraft.trim());
              setRenaming(false);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
            }}
          />
        ) : (
          <h1 className="detail-header__title font-display">{playlist.name}</h1>
        )}
        <p className="text-tertiary">
<<<<<<< HEAD
          {pluralize(playlistTracks.length, 'song')} · {formatDuration(totalDuration)}
=======
          {pluralize(playlistTracks.length, 'song')} \u00b7 {formatDuration(totalDuration)}
>>>>>>> e742c66095d16b7eb555c11e2231a3de1773584d
        </p>
        <div className="detail-header__actions">
          <button className="pill-button" onClick={() => void playQueue(ids, 0)} disabled={ids.length === 0}>
            <PlayIcon size={16} /> Play
          </button>
          <button
            className="pill-button pill-button--secondary"
            onClick={() => void playQueue([...ids].sort(() => Math.random() - 0.5), 0)}
            disabled={ids.length === 0}
          >
            <ShuffleIcon size={16} /> Shuffle
          </button>
          <button
            className="pill-button pill-button--secondary"
            onClick={() => setAddSongsOpen(true)}
          >
            <PlusIcon size={16} /> Add Songs
          </button>
          <button
            className="pill-button pill-button--secondary"
            onClick={() => {
              setNameDraft(playlist.name);
              setRenaming(true);
            }}
          >
            <EditIcon size={16} /> Rename
          </button>
          <button className="pill-button pill-button--secondary" onClick={() => setConfirmDelete(true)}>
            <TrashIcon size={16} /> Delete
          </button>
        </div>
      </div>

      {playlistTracks.length === 0 ? (
        <EmptyState
          icon={<PlaylistIcon size={28} />}
          title="No songs yet"
          description="Add songs to this playlist from your library."
          action={
            <button className="pill-button" onClick={() => setAddSongsOpen(true)}>
              <PlusIcon size={16} /> Add Songs
            </button>
          }
        />
      ) : (
        <ul>
          {playlistTracks.map((track, index) => (
            <li
              key={`${track.id}-${index}`}
              draggable
              onDragStart={() => setDragFrom(index)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                if (dragFrom != null && dragFrom !== index) {
                  const next = [...ids];
                  const [moved] = next.splice(dragFrom, 1);
                  next.splice(index, 0, moved);
                  void reorderPlaylist(playlist.id, next);
                }
                setDragFrom(null);
              }}
            >
              <TrackRow
                track={track}
                showArtist
                isActive={track.id === currentTrackId}
                isPlaying={isPlaying}
                onPlay={() => void playQueue(ids, index)}
                onToggleFavorite={() => void toggleFavorite(track.id)}
                onOpenMenu={() => setMenuTrack(track)}
              />
            </li>
          ))}
        </ul>
      )}

      <TrackActionsMenu track={menuTrack} onClose={() => setMenuTrack(null)} queueTrackIds={ids} />

      <PickTracksSheet
        open={addSongsOpen}
        playlistId={playlist.id}
        existingTrackIds={ids}
        onClose={() => setAddSongsOpen(false)}
      />

      <ConfirmDialog
        open={confirmDelete}
        title={`Delete "${playlist.name}"?`}
        description="The songs stay in your library — only the playlist is removed."
        confirmLabel="Delete"
        destructive
        onConfirm={async () => {
          await deletePlaylist(playlist.id);
          showToast('Playlist deleted', { variant: 'success' });
          navigate('/playlists');
        }}
        onCancel={() => setConfirmDelete(false)}
      />
    </div>
  );
}
