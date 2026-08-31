import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLibraryStore } from '@/stores/libraryStore';
import { EmptyState } from '@/components/EmptyState';
import { PlaylistCard } from '@/components/Cards';
import { PlaylistIcon, PlusIcon } from '@/components/icons';
import './Playlists.css';

export function Playlists() {
  const navigate = useNavigate();
  const playlists = useLibraryStore((s) => s.playlists);
  const createPlaylist = useLibraryStore((s) => s.createPlaylist);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');

  const handleCreate = async () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const playlist = await createPlaylist(trimmed);
    setCreating(false);
    setName('');
    navigate(`/playlist/${encodeURIComponent(playlist.id)}`);
  };

  return (
    <div className="page">
      <div className="page-header" style={{ padding: '12px 0' }}>
        <h1 className="page-title font-display" style={{ padding: 0 }}>
          Playlists
        </h1>
        <button className="playlists__new-button" onClick={() => setCreating(true)} aria-label="Create playlist">
          <PlusIcon size={20} />
        </button>
      </div>

      {creating && (
        <form
          className="playlists__new-form"
          onSubmit={(e) => {
            e.preventDefault();
            void handleCreate();
          }}
        >
          <input
            autoFocus
            className="playlists__new-input"
            placeholder="Playlist name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => {
              if (!name.trim()) setCreating(false);
            }}
          />
          <button type="submit" className="playlists__new-confirm" disabled={!name.trim()}>
            Create
          </button>
        </form>
      )}

      {playlists.length === 0 && !creating ? (
        <EmptyState
          icon={<PlaylistIcon size={28} />}
          title="Create your first playlist"
          description="Group songs together to play them in order, anytime."
          action={
            <button className="pill-button" onClick={() => setCreating(true)}>
              New Playlist
            </button>
          }
        />
      ) : (
        <div className="media-grid">
          {playlists.map((p) => (
            <PlaylistCard key={p.id} playlist={p} />
          ))}
        </div>
      )}
    </div>
  );
}
