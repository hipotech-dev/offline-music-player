import type { Track } from '@/types/models';

export interface MediaSessionHandlers {
  onPlay: () => void;
  onPause: () => void;
  onPreviousTrack: () => void;
  onNextTrack: () => void;
  onSeekBackward: (offsetSeconds: number) => void;
  onSeekForward: (offsetSeconds: number) => void;
  onSeekTo: (seconds: number) => void;
}

const isSupported = typeof navigator !== 'undefined' && 'mediaSession' in navigator;

/** Wires the Media Session API so lock-screen / control-center / hardware
 * media keys work where the platform supports it. iOS Safari's support has
 * historically been partial and version-dependent (particularly for
 * background tabs), so this degrades silently rather than promising
 * behavior WebKit doesn't guarantee. */
export function registerMediaSessionHandlers(handlers: MediaSessionHandlers): void {
  if (!isSupported) return;
  const ms = navigator.mediaSession;
  try {
    ms.setActionHandler('play', handlers.onPlay);
    ms.setActionHandler('pause', handlers.onPause);
    ms.setActionHandler('previoustrack', handlers.onPreviousTrack);
    ms.setActionHandler('nexttrack', handlers.onNextTrack);
    ms.setActionHandler('seekbackward', (details) => handlers.onSeekBackward(details.seekOffset ?? 10));
    ms.setActionHandler('seekforward', (details) => handlers.onSeekForward(details.seekOffset ?? 10));
    ms.setActionHandler('seekto', (details) => {
      if (details.seekTime != null) handlers.onSeekTo(details.seekTime);
    });
  } catch {
    // Some browsers throw for unsupported action names — safe to ignore.
  }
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
