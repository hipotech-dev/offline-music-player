import { usePlayerStore } from '@/stores/playerStore';
import { AlbumArt } from './AlbumArt';
import { MiniPlayIcon } from './TrackRow';
import { NextIcon, CloseIcon } from './icons';
import './MiniPlayer.css';

interface MiniPlayerProps {
  onOpen: () => void;
}

export function MiniPlayer({ onOpen }: MiniPlayerProps) {
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const position = usePlayerStore((s) => s.position);
  const duration = usePlayerStore((s) => s.duration);
  const togglePlay = usePlayerStore((s) => s.togglePlay);
  const next = usePlayerStore((s) => s.next);
  const stop = usePlayerStore((s) => s.stop);

  if (!currentTrack) return null;

  const progress = duration > 0 ? Math.min(1, position / duration) : 0;

  return (
    <div className="mini-player">
      {/* Matches .bottom-nav__pill one-for-one: same max-width, radius,
       * background/blur, border and shadow, so the two read as one
       * consistent floating-pill family rather than a flat bar sitting
       * on top of a rounded one. */}
      <div className="mini-player__pill">
        <div className="mini-player__progress" style={{ transform: `scaleX(${progress})` }} aria-hidden="true" />
        <button className="mini-player__tap-area" onClick={onOpen} aria-label="Open Now Playing">
          <AlbumArt artworkId={currentTrack.artworkId} seed={currentTrack.album || currentTrack.title} size="sm" />
          <div className="mini-player__info">
            <span className="mini-player__title">{currentTrack.title}</span>
            <span className="mini-player__artist text-secondary">{currentTrack.artist || 'Unknown Artist'}</span>
          </div>
        </button>
        <div className="mini-player__controls">
          <button
            className="mini-player__button"
            onClick={(e) => {
              e.stopPropagation();
              togglePlay();
            }}
            aria-label={isPlaying ? 'Pause' : 'Play'}
          >
            <MiniPlayIcon playing={isPlaying} />
          </button>
          <button
            className="mini-player__button"
            onClick={(e) => {
              e.stopPropagation();
              void next();
            }}
            aria-label="Next"
          >
            <NextIcon size={18} />
          </button>
          <button
            className="mini-player__button mini-player__button--close"
            onClick={(e) => {
              e.stopPropagation();
              stop();
            }}
            aria-label="Stop and remove from player"
          >
            <CloseIcon size={15} />
          </button>
        </div>
      </div>
    </div>
  );
}
