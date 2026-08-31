import { AlbumArt } from './AlbumArt';
import { HeartIcon, MoreIcon, PauseIcon, PlayIcon } from './icons';
import { formatDuration, classNames } from '@/utils/format';
import type { Track } from '@/types/models';
import './TrackRow.css';

interface TrackRowProps {
  track: Track;
  showArtist?: boolean;
  showAlbum?: boolean;
  index?: number;
  isActive?: boolean;
  isPlaying?: boolean;
  onPlay: () => void;
  onToggleFavorite: () => void;
  onOpenMenu: () => void;
  dragHandle?: React.ReactNode;
}

export function TrackRow({
  track,
  showArtist = true,
  showAlbum = false,
  index,
  isActive,
  isPlaying,
  onPlay,
  onToggleFavorite,
  onOpenMenu,
  dragHandle,
}: TrackRowProps) {
  return (
    <div className={classNames('track-row', isActive && 'track-row--active')}>
      {dragHandle}
      <button className="track-row__play-area" onClick={onPlay} aria-label={`Play ${track.title}`}>
        {index != null ? (
          <span className="track-row__index font-mono text-tertiary">
            {isActive && isPlaying ? <PlayingIndicator /> : index + 1}
          </span>
        ) : (
          <AlbumArt artworkId={track.artworkId} seed={track.album || track.title} size="sm" />
        )}
      </button>
      <button className="track-row__main" onClick={onPlay}>
        <span className={classNames('track-row__title', isActive && 'track-row__title--active')}>
          {track.title}
        </span>
        {(showArtist || showAlbum) && (
          <span className="track-row__subtitle text-secondary">
            {showArtist && track.artist ? track.artist : showArtist ? 'Unknown Artist' : ''}
            {showArtist && showAlbum && track.album ? ' \u2014 ' : ''}
            {showAlbum ? track.album : ''}
          </span>
        )}
      </button>
      <button
        className={classNames('track-row__favorite', track.favorite && 'track-row__favorite--active')}
        onClick={onToggleFavorite}
        aria-label={track.favorite ? 'Remove from Favorites' : 'Add to Favorites'}
        aria-pressed={track.favorite}
      >
        <HeartIcon size={18} filled={track.favorite} />
      </button>
      <span className="track-row__duration font-mono text-tertiary">{formatDuration(track.duration)}</span>
      <button className="track-row__menu" onClick={onOpenMenu} aria-label={`More options for ${track.title}`}>
        <MoreIcon size={18} />
      </button>
    </div>
  );
}

function PlayingIndicator() {
  return (
    <span className="playing-indicator" aria-hidden="true">
      <span />
      <span />
      <span />
    </span>
  );
}

export function MiniPlayIcon({ playing }: { playing: boolean }) {
  return playing ? <PauseIcon size={16} /> : <PlayIcon size={16} />;
}
