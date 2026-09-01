import { useState } from 'react';
import { useModalOpenClass } from '@/hooks/useModalOpenClass';
import { useLibraryStore } from '@/stores/libraryStore';
import { useToast } from './Toast';
import { PlusIcon, PlaylistIcon, CheckIcon } from './icons';
import './ActionSheet.css';
import './AddToPlaylistSheet.css';

interface AddToPlaylistSheetProps {
  open: boolean;
  trackIds: string[];
  onClose: () => void;
}

export function AddToPlaylistSheet({ open, trackIds, onClose }: AddToPlaylistSheetProps) {
  const playlists = useLibraryStore((s) => s.playlists);
  const addTracksToPlaylist = useLibraryStore((s) => s.addTracksToPlaylist);
  const createPlaylist = useLibraryStore((s) => s.createPlaylist);
  const { showToast } = useToast();
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [added, setAdded] = useState<string | null>(null);
  useModalOpenClass(open);

  if (!open) return null;

  const handleAdd = async (playlistId: string, playlistName: string) => {
    await addTracksToPlaylist(playlistId, trackIds);
    setAdded(playlistId);
    showToast(`Added to ${playlistName}`, { variant: 'success' });
    // Brief enough to flash the checkmark without feeling like a stall —
    // this used to be 500ms, which read as the sheet "hanging" after
    // creating or picking a playlist.
    setTimeout(onClose, 180);
  };

  const handleCreate = async () => {
    const name = newName.trim();
    if (!name) return;
    const playlist = await createPlaylist(name);
    await handleAdd(playlist.id, playlist.name);
  };

  return (
    <div className="dialog-scrim action-sheet-scrim" onClick={onClose} role="presentation">
      <div className="action-sheet" role="dialog" aria-label="Add to playlist" onClick={(e) => e.stopPropagation()}>
        <div className="action-sheet__handle" aria-hidden="true" />
        <div className="action-sheet__header">
          <p className="action-sheet__title font-display">Add to Playlist</p>
        </div>

        {creating ? (
          <form
            className="add-to-playlist__new-form"
            onSubmit={(e) => {
              e.preventDefault();
              void handleCreate();
            }}
          >
            <input
              autoFocus
              className="add-to-playlist__input"
              placeholder="Playlist name"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
            />
            <button type="submit" className="add-to-playlist__create-confirm" disabled={!newName.trim()}>
              Create &amp; Add
            </button>
          </form>
        ) : (
          <button className="action-sheet__item add-to-playlist__new" onClick={() => setCreating(true)}>
            <span className="action-sheet__icon">
              <PlusIcon size={18} />
            </span>
            New Playlist
          </button>
        )}

        <div className="action-sheet__items add-to-playlist__list">
          {playlists.length === 0 && !creating && (
            <p className="add-to-playlist__empty text-secondary">No playlists yet.</p>
          )}
          {playlists.map((p) => (
            <button key={p.id} className="action-sheet__item" onClick={() => handleAdd(p.id, p.name)}>
              <span className="action-sheet__icon">
                <PlaylistIcon size={18} />
              </span>
              <span className="add-to-playlist__name">{p.name}</span>
              {added === p.id && <CheckIcon size={16} />}
            </button>
          ))}
        </div>

        <button className="action-sheet__cancel" onClick={onClose}>
          Cancel
        </button>
      </div>
    </div>
  );
}
