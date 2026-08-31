import { AlbumArt } from './AlbumArt';
import { HeartIcon, MoreIcon, PauseIcon, PlayIcon, CheckIcon } from './icons';
import { useLongPress } from '@/hooks/useLongPress';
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
  /** Multi-select ("long-press to select") support — all optional so
   * existing callers that don't need selection keep working unchanged. */
  selectionMode?: boolean;
  selected?: boolean;
  onToggleSelect?: () => void;
  onLongPress?: () => void;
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
  selectionMode = false,
  selected = false,
  onToggleSelect,
  onLongPress,
}: TrackRowProps) {
  // A single click handler lives on the row itself (via useLongPress, which
  // also owns the press-and-hold timing) so a tap on the art, the title, or
  // the whole row all resolve to one action — clicks on the favorite/menu
  // buttons stop propagation so they don't also trigger it.
  const longPress = useLongPress({
    onLongPress: () => onLongPress?.(),
    onClick: () => (selectionMode ? onToggleSelect?.() : onPlay()),
  });

  return (
    <div
      className={classNames(
        'track-row',
        isActive && !selectionMode && 'track-row--active',
        selected && 'track-row--selected'
      )}
      role="button"
      tabIndex={0}
      aria-label={
        selectionMode ? (selected ? `Deselect ${track.title}` : `Select ${track.title}`) : `Play ${track.title}`
      }
      {...longPress}
    >
      {dragHandle}
      {selectionMode ? (
        <span className="track-row__play-area" aria-hidden="true">
          <span className={classNames('track-row__checkbox', selected && 'track-row__checkbox--checked')}>
            {selected && <CheckIcon size={13} />}
          </span>
        </span>
      ) : (
        <span className="track-row__play-area" aria-hidden="true">
          {index != null ? (
            <span className="track-row__index font-mono text-tertiary">
              {isActive && isPlaying ? <PlayingIndicator /> : index + 1}
            </span>
          ) : (
            <AlbumArt artworkId={track.artworkId} seed={track.album || track.title} size="sm" />
          )}
        </span>
      )}
      <span className="track-row__main">
        <span className={classNames('track-row__title', isActive && !selectionMode && 'track-row__title--active')}>
          {track.title}
        </span>
        {(showArtist || showAlbum) && (
          <span className="track-row__subtitle text-secondary">
            {showArtist && track.artist ? track.artist : showArtist ? 'Unknown Artist' : ''}
            {showArtist && showAlbum && track.album ? ' \u2014 ' : ''}
            {showAlbum ? track.album : ''}
          </span>
        )}
      </span>
      {!selectionMode && (
        <>
          <button
            className={classNames('track-row__favorite', track.favorite && 'track-row__favorite--active')}
            onClick={(e) => {
              e.stopPropagation();
              onToggleFavorite();
            }}
            aria-label={track.favorite ? 'Remove from Favorites' : 'Add to Favorites'}
            aria-pressed={track.favorite}
          >
            <HeartIcon size={18} filled={track.favorite} />
          </button>
          <span className="track-row__duration font-mono text-tertiary">{formatDuration(track.duration)}</span>
          <button
            className="track-row__menu"
            onClick={(e) => {
              e.stopPropagation();
              onOpenMenu();
            }}
            aria-label={`More options for ${track.title}`}
          >
            <MoreIcon size={18} />
          </button>
        </>
      )}
    </div>
  );
}

export function PlayingIndicator() {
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
