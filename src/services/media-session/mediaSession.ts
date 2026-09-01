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
 * WebKit/MediaRemote, not from anything a page registers. Registering
 * 'previoustrack'/'nexttrack' is what actually gets real skip-track
 * glyphs and working taps; 'seekbackward'/'seekforward' are only
 * registered as a fallback when those aren't supported at all, never
 * alongside them — having both paradigms claim the same physical button
 * simultaneously is what previously left the buttons rendered (with the
 * real glyph) but stuck in a dead, greyed-out, non-dispatching state. */
export function registerMediaSessionHandlers(handlers: MediaSessionHandlers): void {
  if (!isSupported) return;
  const ms = navigator.mediaSession;

  /** Returns true if the handler was actually accepted, false if this
   * action name threw (unsupported on this browser/version). */
  const safeSet = (action: MediaSessionAction, handler: MediaSessionActionHandler | null): boolean => {
    try {
      ms.setActionHandler(action, handler);
      return true;
    } catch {
      // Some browsers throw for unsupported action names — safe to ignore,
      // and must not prevent the remaining handlers from registering.
      return false;
    }
  };

  safeSet('play', handlers.onPlay);
  safeSet('pause', handlers.onPause);
  const previousTrackSupported = safeSet('previoustrack', handlers.onPreviousTrack);
  const nextTrackSupported = safeSet('nexttrack', handlers.onNextTrack);
  // Only fall back to seekbackward/seekforward when the real track-skip
  // actions genuinely aren't supported by this browser. Registering BOTH
  // pairs for the same physical buttons at once — even pointed at the
  // same handler — is what was actually causing the lock-screen skip
  // buttons to render (with the real skip-track glyph) but never
  // dispatch on tap: iOS ends up with two competing command paradigms
  // claiming the same slot and settles into a dead, greyed-out state
  // rather than picking one. Registering only one paradigm per button
  // (previoustrack/nexttrack when available, seekbackward/seekforward
  // only as a genuine fallback) is what lets it actually respond.
  if (!previousTrackSupported) safeSet('seekbackward', () => handlers.onPreviousTrack());
  if (!nextTrackSupported) safeSet('seekforward', () => handlers.onNextTrack());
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
