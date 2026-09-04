import { useEffect, useRef, useState } from 'react';
import { usePlayerStore } from '@/stores/playerStore';
import { AlbumArt } from './AlbumArt';
import { QueueDrawer } from './QueueDrawer';
import { SleepTimerSheet } from './SleepTimerSheet';
import { EqualizerSheet } from './EqualizerSheet';
import { ActionSheet } from './ActionSheet';
import { AddToPlaylistSheet } from './AddToPlaylistSheet';
<<<<<<< HEAD
import { ShareSheet } from './ShareSheet';
=======
>>>>>>> e742c66095d16b7eb555c11e2231a3de1773584d
import {
  ChevronDownIcon,
  EqualizerIcon,
  HeartIcon,
  NextIcon,
  PauseIcon,
  PlayIcon,
  PreviousIcon,
<<<<<<< HEAD
  PlaylistIcon,
  QueueIcon,
  RepeatIcon,
  RepeatOneIcon,
  ShareIcon,
=======
  QueueIcon,
  RepeatIcon,
  RepeatOneIcon,
>>>>>>> e742c66095d16b7eb555c11e2231a3de1773584d
  ShuffleIcon,
  SpeedIcon,
  TimerIcon,
  MoreIcon,
} from './icons';
import { formatDuration, classNames } from '@/utils/format';
import { useArtworkUrl } from '@/hooks/useArtworkUrl';
import { sampleAmbientColor } from '@/utils/ambientColor';
import { gradientForSeed } from '@/utils/placeholderArt';
import './NowPlaying.css';

interface NowPlayingProps {
  open: boolean;
  onClose: () => void;
}

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];

export function NowPlaying({ open, onClose }: NowPlayingProps) {
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const isLoading = usePlayerStore((s) => s.isLoading);
  const position = usePlayerStore((s) => s.position);
  const duration = usePlayerStore((s) => s.duration);
  const shuffle = usePlayerStore((s) => s.shuffle);
  const repeatMode = usePlayerStore((s) => s.repeatMode);
  const playbackRate = usePlayerStore((s) => s.playbackRate);
  const error = usePlayerStore((s) => s.error);
  const togglePlay = usePlayerStore((s) => s.togglePlay);
  const next = usePlayerStore((s) => s.next);
  const previous = usePlayerStore((s) => s.previous);
  const seekTo = usePlayerStore((s) => s.seekTo);
  const toggleFavorite = usePlayerStore((s) => s.toggleFavorite);
  const toggleShuffle = usePlayerStore((s) => s.toggleShuffle);
  const cycleRepeatMode = usePlayerStore((s) => s.cycleRepeatMode);
  const setPlaybackRate = usePlayerStore((s) => s.setPlaybackRate);
  const dismissError = usePlayerStore((s) => s.dismissError);

  const [queueOpen, setQueueOpen] = useState(false);
  const [sleepOpen, setSleepOpen] = useState(false);
  const [speedOpen, setSpeedOpen] = useState(false);
  const [eqOpen, setEqOpen] = useState(false);
  const [addToPlaylistOpen, setAddToPlaylistOpen] = useState(false);
<<<<<<< HEAD
  const [moreOpen, setMoreOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
=======
>>>>>>> e742c66095d16b7eb555c11e2231a3de1773584d
  const [scrubValue, setScrubValue] = useState<number | null>(null);
  const [ambientColor, setAmbientColor] = useState<string | null>(null);

  const touchStartY = useRef<number | null>(null);
  const artworkUrl = useArtworkUrl(currentTrack?.artworkId, 'full');

  useEffect(() => {
    let cancelled = false;
    if (artworkUrl) {
      sampleAmbientColor(artworkUrl).then((color) => {
        if (!cancelled) setAmbientColor(color);
      });
    } else {
      setAmbientColor(null);
    }
    return () => {
      cancelled = true;
    };
  }, [artworkUrl]);

  if (!open || !currentTrack) return null;

  const displayPosition = scrubValue ?? position;
  const fallbackGradient = gradientForSeed(currentTrack.album || currentTrack.title);
  const glow = ambientColor ?? fallbackGradient[0];

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartY.current = e.touches[0].clientY;
  };
  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartY.current == null) return;
    const delta = e.changedTouches[0].clientY - touchStartY.current;
    if (delta > 80) onClose();
    touchStartY.current = null;
  };

  return (
    <div className="now-playing" style={{ ['--glow-color' as string]: glow }}>
      <div className="now-playing__backdrop" aria-hidden="true" />
      <div className="now-playing__scrollable scroll-area">
        {/* Swipe-to-dismiss only starts from the header/handle — not the
         * whole scrollable sheet. It used to be attached to the entire
         * container, which meant it was quietly racing every drag gesture
         * inside Now Playing for the same touch: dragging the seek bar,
         * scrubbing, or even tapping Previous/Next with a little natural
         * finger drift could get partially "claimed" by this listener,
         * which is what made those controls feel like they sometimes
         * didn't respond. Scoping it to the drag handle at the top
         * (the same area every native player uses for this gesture)
         * removes that contention entirely. */}
        <header
          className="now-playing__header"
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        >
          <button className="now-playing__collapse" onClick={onClose} aria-label="Close Now Playing">
            <ChevronDownIcon size={24} />
          </button>
          <p className="now-playing__eyebrow text-secondary">Playing from Library</p>
          <button
            className="now-playing__collapse"
<<<<<<< HEAD
            onClick={() => setMoreOpen(true)}
=======
            onClick={() => setAddToPlaylistOpen(true)}
>>>>>>> e742c66095d16b7eb555c11e2231a3de1773584d
            aria-label="More options"
          >
            <MoreIcon size={20} />
          </button>
        </header>

        <div
          className="now-playing__handle"
          aria-hidden="true"
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        />

        <div className="now-playing__art-wrap">
          <AlbumArt
            artworkId={currentTrack.artworkId}
            seed={currentTrack.album || currentTrack.title}
            size="xl"
            rounded="lg"
            quality="full"
            className="now-playing__art"
          />
        </div>

        {error && error.trackId === currentTrack.id && (
          <div className="now-playing__error" role="alert">
            <span>{error.message}</span>
            <button onClick={dismissError}>Dismiss</button>
          </div>
        )}

        <div className="now-playing__meta">
          <div className="now-playing__titles">
            <h1 className="now-playing__title font-display">{currentTrack.title}</h1>
            <p className="now-playing__artist text-secondary">{currentTrack.artist || 'Unknown Artist'}</p>
          </div>
          <button
            className={classNames('now-playing__favorite', currentTrack.favorite && 'now-playing__favorite--active')}
            onClick={() => toggleFavorite(currentTrack.id)}
            aria-label={currentTrack.favorite ? 'Remove from Favorites' : 'Add to Favorites'}
            aria-pressed={currentTrack.favorite}
          >
            <HeartIcon size={24} filled={currentTrack.favorite} />
          </button>
        </div>

        <div className="now-playing__progress">
          <input
            type="range"
            className="now-playing__scrubber"
            min={0}
            max={Math.max(duration, 1)}
            step={0.1}
            value={displayPosition}
            style={{ ['--progress' as string]: duration > 0 ? displayPosition / duration : 0 }}
            onChange={(e) => setScrubValue(Number(e.target.value))}
            onMouseUp={(e) => {
              seekTo(Number((e.target as HTMLInputElement).value));
              setScrubValue(null);
            }}
            onTouchEnd={(e) => {
              seekTo(Number((e.target as HTMLInputElement).value));
              setScrubValue(null);
            }}
            aria-label="Seek"
          />
          <div className="now-playing__times font-mono text-tertiary">
            <span>{formatDuration(displayPosition)}</span>
            <span>{formatDuration(duration)}</span>
          </div>
        </div>

        <div className="now-playing__transport">
          <button
            className={classNames('now-playing__toggle', shuffle && 'now-playing__toggle--active')}
            onClick={toggleShuffle}
            aria-label="Shuffle"
            aria-pressed={shuffle}
          >
            <ShuffleIcon size={20} />
          </button>
          <button className="now-playing__transport-button" onClick={() => void previous()} aria-label="Previous">
            <PreviousIcon size={30} />
          </button>
          <button
            className="now-playing__play"
            onClick={togglePlay}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            disabled={isLoading}
          >
            {isPlaying ? <PauseIcon size={30} /> : <PlayIcon size={30} />}
          </button>
          <button className="now-playing__transport-button" onClick={() => void next()} aria-label="Next">
            <NextIcon size={30} />
          </button>
          <button
            className={classNames('now-playing__toggle', repeatMode !== 'off' && 'now-playing__toggle--active')}
            onClick={cycleRepeatMode}
            aria-label={`Repeat: ${repeatMode}`}
          >
            {repeatMode === 'one' ? <RepeatOneIcon size={20} /> : <RepeatIcon size={20} />}
          </button>
        </div>

        <div className="now-playing__extras">
          <button className="now-playing__extra-button" onClick={() => setSpeedOpen(true)}>
            <SpeedIcon size={18} />
            <span>{playbackRate}x</span>
          </button>
          <button className="now-playing__extra-button" onClick={() => setSleepOpen(true)}>
            <TimerIcon size={18} />
            <span>Sleep</span>
          </button>
          <button className="now-playing__extra-button" onClick={() => setEqOpen(true)}>
            <EqualizerIcon size={18} />
            <span>EQ</span>
          </button>
          <button className="now-playing__extra-button" onClick={() => setQueueOpen(true)}>
            <QueueIcon size={18} />
            <span>Queue</span>
          </button>
        </div>
      </div>

      <QueueDrawer open={queueOpen} onClose={() => setQueueOpen(false)} />
      <SleepTimerSheet open={sleepOpen} onClose={() => setSleepOpen(false)} />
      <EqualizerSheet open={eqOpen} onClose={() => setEqOpen(false)} />
      <AddToPlaylistSheet
        open={addToPlaylistOpen}
        trackIds={[currentTrack.id]}
        onClose={() => setAddToPlaylistOpen(false)}
      />
<<<<<<< HEAD
      <ShareSheet tracks={shareOpen ? [currentTrack] : null} onClose={() => setShareOpen(false)} />
      <ActionSheet
        open={moreOpen}
        title={currentTrack.title}
        subtitle={currentTrack.artist || 'Unknown Artist'}
        items={[
          { key: 'share', label: 'Share', icon: <ShareIcon size={18} />, onSelect: () => setShareOpen(true) },
          {
            key: 'add-playlist',
            label: 'Add to Playlist',
            icon: <PlaylistIcon size={18} />,
            onSelect: () => setAddToPlaylistOpen(true),
          },
        ]}
        onClose={() => setMoreOpen(false)}
      />
=======
>>>>>>> e742c66095d16b7eb555c11e2231a3de1773584d
      <ActionSheet
        open={speedOpen}
        title="Playback Speed"
        items={SPEEDS.map((speed) => ({
          key: String(speed),
          label: `${speed}x${speed === 1 ? ' (Normal)' : ''}`,
          onSelect: () => setPlaybackRate(speed),
        }))}
        onClose={() => setSpeedOpen(false)}
      />
    </div>
  );
}
