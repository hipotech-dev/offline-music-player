import { useState } from 'react';
import { useModalOpenClass } from '@/hooks/useModalOpenClass';
import { usePlayerStore } from '@/stores/playerStore';
import { useLibraryStore } from '@/stores/libraryStore';
import { AlbumArt } from './AlbumArt';
import { CloseIcon, DragHandleIcon, TrashIcon } from './icons';
import { formatDuration, classNames } from '@/utils/format';
import { EmptyState } from './EmptyState';
import { QueueIcon } from './icons';
import './QueueDrawer.css';

interface QueueDrawerProps {
  open: boolean;
  onClose: () => void;
}

export function QueueDrawer({ open, onClose }: QueueDrawerProps) {
  const queue = usePlayerStore((s) => s.queue);
  const queueIndex = usePlayerStore((s) => s.queueIndex);
  const removeFromQueue = usePlayerStore((s) => s.removeFromQueue);
  const reorderQueue = usePlayerStore((s) => s.reorderQueue);
  const playQueue = usePlayerStore((s) => s.playQueue);
  const tracks = useLibraryStore((s) => s.tracks);
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  useModalOpenClass(open);

  if (!open) return null;

  const trackById = new Map(tracks.map((t) => [t.id, t]));
  const upcoming = queue.map((id, i) => ({ id, track: trackById.get(id), position: i })).filter((x) => x.track);

  return (
    <div className="dialog-scrim action-sheet-scrim queue-drawer-scrim" onClick={onClose} role="presentation">
      <div className="action-sheet queue-drawer" role="dialog" aria-label="Queue" onClick={(e) => e.stopPropagation()}>
        <div className="action-sheet__handle" aria-hidden="true" />
        <div className="queue-drawer__header">
          <p className="action-sheet__title font-display">Playing Next</p>
          <button className="queue-drawer__close" onClick={onClose} aria-label="Close queue">
            <CloseIcon size={20} />
          </button>
        </div>

        {upcoming.length === 0 ? (
          <EmptyState icon={<QueueIcon size={28} />} title="Queue is empty" description="Add songs to see them here." />
        ) : (
          <ul className="queue-drawer__list scroll-area">
            {upcoming.map(({ id, track, position }) => {
              if (!track) return null;
              const isCurrent = position === queueIndex;
              return (
                <li
                  key={`${id}-${position}`}
                  className={classNames('queue-drawer__item', isCurrent && 'queue-drawer__item--current')}
                  draggable
                  onDragStart={() => setDragFrom(position)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (dragFrom != null && dragFrom !== position) reorderQueue(dragFrom, position);
                    setDragFrom(null);
                  }}
                >
                  <span className="queue-drawer__handle text-tertiary">
                    <DragHandleIcon size={18} />
                  </span>
                  <button
                    className="queue-drawer__main"
                    onClick={() => playQueue(queue, position)}
                  >
                    <AlbumArt artworkId={track.artworkId} seed={track.album || track.title} size="xs" />
                    <span className="queue-drawer__text">
                      <span className="queue-drawer__title">{track.title}</span>
                      <span className="queue-drawer__artist text-secondary">{track.artist || 'Unknown Artist'}</span>
                    </span>
                  </button>
                  <span className="queue-drawer__duration font-mono text-tertiary">
                    {formatDuration(track.duration)}
                  </span>
                  <button
                    className="queue-drawer__remove"
                    onClick={() => removeFromQueue(position)}
                    aria-label={`Remove ${track.title} from queue`}
                  >
                    <TrashIcon size={16} />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
