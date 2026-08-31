import type { Track } from '@/types/models';

export interface MediaSessionHandlers {
  onPlay: () => void;
  onPause: () => void;
  onPreviousTrack: () => void;
  onNextTrack: () => void;
  onSeekTo: (seconds: number) => void;
  onStop?: () => void;
}

const isSupported = typeof navigator !== 'undefined' && 'mediaSession' in navigator;

/** Wires the Media Session API so lock-screen / control-center / hardware
 * media keys work where the platform supports it. iOS Safari's support has
 * historically been partial and version-dependent (particularly for
 * background tabs), so this degrades silently rather than promising
 * behavior WebKit doesn't guarantee.
 *
 * Each action is registered in its own try/catch: some browsers throw for
 * action names they don't recognize (e.g. 'stop' on older WebKit), and a
 * single throw used to abort the whole function — silently skipping every
 * handler after the one that failed, including 'previoustrack' and
 * 'nexttrack'. That's why the skip/back buttons could go missing from the
 * lock screen entirely on some devices even though the code "registered"
 * them.
 *
 * iOS's Now Playing widget renders a fixed "10s skip" pair of buttons for
 * web audio and there is no known way from web content to force it to draw
 * real Previous/Next glyphs instead — that rendering choice happens inside
 * WebKit/MediaRemote, not from anything a page registers. What a page *can*
 * control is what those buttons actually do when tapped: 'seekbackward'
 * and 'seekforward' are deliberately wired to the same track-navigation
 * handlers as 'previoustrack'/'nexttrack' (rather than to a real 10-second
 * seek) so that whichever action iOS decides to dispatch for a given
 * button, the result is always "go to the previous/next song" — matching
 * what a music app's lock-screen controls should do, even though the icon
 * itself stays the platform's generic skip glyph. */
export function registerMediaSessionHandlers(handlers: MediaSessionHandlers): void {
  if (!isSupported) return;
  const ms = navigator.mediaSession;

  const safeSet = (action: MediaSessionAction, handler: MediaSessionActionHandler | null) => {
    try {
      ms.setActionHandler(action, handler);
    } catch {
      // Some browsers throw for unsupported action names — safe to ignore,
      // and must not prevent the remaining handlers from registering.
    }
  };

  safeSet('play', handlers.onPlay);
  safeSet('pause', handlers.onPause);
  safeSet('previoustrack', handlers.onPreviousTrack);
  safeSet('nexttrack', handlers.onNextTrack);
  // See note above: bound to track navigation, not a timed seek.
  safeSet('seekbackward', () => handlers.onPreviousTrack());
  safeSet('seekforward', () => handlers.onNextTrack());
  safeSet('seekto', (details) => {
    if (details.seekTime != null) handlers.onSeekTo(details.seekTime);
  });
  if (handlers.onStop) safeSet('stop', handlers.onStop);
}

export function updateMediaSessionMetadata(track: Track, artworkUrl: string | null): void {
  if (!isSupported || typeof MediaMetadata === 'undefined') return;
  navigator.mediaSession.metadata = new MediaMetadata({
    title: track.title,
    artist: track.artist,
    album: track.album,
    // Fall back to the app icon when a track has no embedded artwork, so
    // the lock screen / control center always shows something instead of
    // a blank tile.
    artwork: artworkUrl
      ? [{ src: artworkUrl, sizes: '512x512', type: 'image/webp' }]
      : [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
        ],
  });
}

export function clearMediaSessionMetadata(): void {
  if (!isSupported) return;
  navigator.mediaSession.metadata = null;
  navigator.mediaSession.playbackState = 'none';
}

export function updateMediaSessionPlaybackState(state: 'playing' | 'paused' | 'none'): void {
  if (!isSupported) return;
  navigator.mediaSession.playbackState = state;
}

export function updateMediaSessionPosition(duration: number, position: number, playbackRate: number): void {
  if (!isSupported || !navigator.mediaSession.setPositionState) return;
  try {
    if (duration > 0 && Number.isFinite(duration)) {
      navigator.mediaSession.setPositionState({ duration, position: Math.min(position, duration), playbackRate });
    }
  } catch {
    // Safari can throw if called with stale/invalid values during a track switch.
  }
}
