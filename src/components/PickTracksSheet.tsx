import { useMemo, useState } from 'react';
import { useModalOpenClass } from '@/hooks/useModalOpenClass';
import { useLibraryStore } from '@/stores/libraryStore';
import { useToast } from './Toast';
import { TrackRow } from './TrackRow';
import { AddMusicButton } from './AddMusicButton';
import { SearchBar } from './SearchBar';
import { CloseIcon } from './icons';
import { pluralize } from '@/utils/format';
import './ActionSheet.css';
import './PickTracksSheet.css';

interface PickTracksSheetProps {
  open: boolean;
  playlistId: string;
  /** Track ids already in the playlist — shown checked and excluded from
   * the "add" count, so re-adding them is a no-op rather than a duplicate. */
  existingTrackIds: string[];
  onClose: () => void;
}

export function PickTracksSheet({ open, playlistId, existingTrackIds, onClose }: PickTracksSheetProps) {
  const tracks = useLibraryStore((s) => s.tracks);
  const addTracksToPlaylist = useLibraryStore((s) => s.addTracksToPlaylist);
  const { showToast } = useToast();
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [adding, setAdding] = useState(false);

  const existingSet = useMemo(() => new Set(existingTrackIds), [existingTrackIds]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return tracks;
    return tracks.filter(
      (t) => t.title.toLowerCase().includes(q) || (t.artist ?? '').toLowerCase().includes(q)
    );
  }, [tracks, query]);
  useModalOpenClass(open);

  if (!open) return null;

  const toggle = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const newCount = Array.from(selected).filter((id) => !existingSet.has(id)).length;

  const handleClose = () => {
    setQuery('');
    setSelected(new Set());
    onClose();
  };

  const handleAdd = async () => {
    if (selected.size === 0 || adding) return;
    setAdding(true);
    try {
      await addTracksToPlaylist(playlistId, Array.from(selected));
      showToast(`Added ${pluralize(newCount, 'song')}`, { variant: 'success' });
      handleClose();
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="dialog-scrim action-sheet-scrim" onClick={handleClose} role="presentation">
      <div
        className="action-sheet pick-tracks-sheet"
        role="dialog"
        aria-label="Add songs"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="action-sheet__handle" aria-hidden="true" />
        <div className="pick-tracks-sheet__header">
          <div className="pick-tracks-sheet__heading">
            <p className="action-sheet__title font-display">Add Songs</p>
            {selected.size > 0 && (
              <p className="pick-tracks-sheet__count text-secondary">{pluralize(selected.size, 'song')} selected</p>
            )}
          </div>
          <button className="pick-tracks-sheet__close" onClick={handleClose} aria-label="Close">
            <CloseIcon size={18} />
          </button>
        </div>

        <div className="pick-tracks-sheet__search">
          <SearchBar value={query} onChange={setQuery} placeholder="Search your library..." autoFocus />
        </div>

        <div className="pick-tracks-sheet__list scroll-area">
          {tracks.length === 0 ? (
            // Nothing in the library at all yet — before this, a person
            // trying to add songs to a playlist from an empty library had
            // no way out of this sheet except Cancel. Surface the same
            // "Add Music" import-from-Files entry point used elsewhere so
            // they can import songs without leaving the flow.
            <div className="pick-tracks-sheet__empty">
              <p className="text-secondary">Your library is empty.</p>
              <p className="text-tertiary">Import songs from Files, then add them to this playlist.</p>
              <AddMusicButton variant="compact" />
            </div>
          ) : filtered.length === 0 ? (
            <p className="add-to-playlist__empty text-secondary">No songs found.</p>
          ) : (
            filtered.map((track) => (
              <TrackRow
                key={track.id}
                track={track}
                selectionMode
                selected={selected.has(track.id) || existingSet.has(track.id)}
                onToggleSelect={() => (existingSet.has(track.id) ? undefined : toggle(track.id))}
                onPlay={() => {}}
                onToggleFavorite={() => {}}
                onOpenMenu={() => {}}
              />
            ))
          )}
        </div>

        <button
          className="pick-tracks-sheet__confirm"
          onClick={handleAdd}
          disabled={newCount === 0 || adding}
        >
          {adding ? 'Adding\u2026' : newCount > 0 ? `Add ${pluralize(newCount, 'Song')}` : 'Add Songs'}
        </button>
      </div>
    </div>
  );
}
