import { create } from 'zustand';
import { playerEngine, type PlayerSnapshot } from '@/services/audio/player';
import { findPreset, FLAT_BANDS, clampGainDb } from '@/services/audio/equalizer';
import { getTrack, recordPlay, updateTrack } from '@/services/storage/library';
import { getPlaybackState, savePlaybackState, savePlaybackStateDebounced } from '@/services/storage/playbackState';
import { getSettings, updateSettings } from '@/services/storage/settings';
import {
  registerMediaSessionHandlers,
  updateMediaSessionMetadata,
  updateMediaSessionPlaybackState,
  updateMediaSessionPosition,
  clearMediaSessionMetadata,
} from '@/services/media-session/mediaSession';
import { getArtworkFullUrl } from '@/services/storage/artworkStore';
import { useLibraryStore } from './libraryStore';
import type { RepeatMode, Track } from '@/types/models';

interface PlayerStore extends PlayerSnapshot {
  currentTrack: Track | null;
  currentArtworkUrl: string | null;
  sleepTimer: { mode: 'off' | 'duration' | 'endOfTrack'; remainingMs: number | null };
  initialized: boolean;

  init: () => Promise<void>;
  playQueue: (trackIds: string[], startIndex: number) => Promise<void>;
  playTrackNow: (trackId: string) => Promise<void>;
  playNext: (trackId: string) => void;
  addToQueue: (trackId: string) => void;
  removeFromQueue: (position: number) => void;
  reorderQueue: (fromIndex: number, toIndex: number) => void;
  clearQueue: () => void;
  togglePlay: () => void;
  stop: () => void;
  next: () => Promise<void>;
  previous: () => Promise<void>;
  seekTo: (seconds: number) => void;
  toggleFavorite: (trackId: string) => Promise<void>;
  toggleShuffle: () => void;
  cycleRepeatMode: () => void;
  setVolume: (v: number) => void;
  setPlaybackRate: (r: number) => void;
  setSleepTimer: (mode: 'off' | 'duration' | 'endOfTrack', minutes?: number) => void;
  dismissError: () => void;
  setEqualizerEnabled: (enabled: boolean) => void;
  setEqualizerBand: (index: number, gainDb: number) => void;
  applyEqualizerPreset: (presetId: string) => void;
  resetEqualizer: () => void;
  setCrossfadeEnabled: (enabled: boolean) => void;
  setCrossfadeDuration: (seconds: number) => void;
  /** Internal — advances/repeats playback when the audio element fires
   * 'ended'. Exposed on the store (rather than kept module-private) only
   * because it needs `get()`/`set()` from within the same store creator. */
  handleEnded: (trackId: string) => Promise<void>;
  /** Internal — the engine calls this once a crossfade has already started
   * playing the next track on the other deck, so the store can catch up
   * its queue bookkeeping without re-triggering a load. */
  advanceAfterCrossfade: (trackId: string, queueIndex: number, fromTrackId: string | null) => Promise<void>;
}

let sleepTimerHandle: ReturnType<typeof setTimeout> | null = null;
let sleepTimerTickHandle: ReturnType<typeof setInterval> | null = null;

function currentQueueOrderIndex(queue: string[], queueIndex: number, shuffle: boolean, shuffleOrder: number[]): number {
  if (!shuffle) return queueIndex;
  return shuffleOrder.indexOf(queueIndex);
}

export const usePlayerStore = create<PlayerStore>((set, get) => {
  playerEngine.subscribe((snapshot) => {
    set(snapshot);
  });

  playerEngine.onTrackEnded = (trackId) => {
    void get().handleEnded?.(trackId);
  };
  playerEngine.onPlayCountable = (trackId) => {
    void recordPlay(trackId);
  };
  playerEngine.onPositionTick = (trackId, position) => {
    savePlaybackStateDebounced({
      currentTrackId: trackId,
      position,
      queue: get().queue,
      queueIndex: get().queueIndex,
      shuffleOrder: get().shuffleOrder,
      shuffle: get().shuffle,
      repeatMode: get().repeatMode,
      volume: get().volume,
      playbackRate: get().playbackRate,
      updatedAt: Date.now(),
    });
    updateMediaSessionPosition(get().duration, position, get().playbackRate);
  };
  // Crossfade support: the engine owns the audio graph but not queue
  // ordering, so it asks the store what "next" means (same shuffle/repeat
  // rules as the Next button) and, once it's committed to that track,
  // tells the store to catch up its bookkeeping.
  playerEngine.getNextTrackForCrossfade = () => {
    const { queue, queueIndex, shuffle, shuffleOrder, repeatMode } = get();
    if (queue.length === 0) return null;
    let nextIndex: number;
    if (shuffle) {
      const orderPos = currentQueueOrderIndex(queue, queueIndex, shuffle, shuffleOrder);
      const nextOrderPos = orderPos + 1;
      if (nextOrderPos >= shuffleOrder.length) {
        if (repeatMode !== 'all') return null;
        nextIndex = shuffleOrder[0];
      } else {
        nextIndex = shuffleOrder[nextOrderPos];
      }
    } else {
      nextIndex = queueIndex + 1;
      if (nextIndex >= queue.length) {
        if (repeatMode !== 'all') return null;
        nextIndex = 0;
      }
    }
    const trackId = queue[nextIndex];
    if (!trackId) return null;
    return { trackId, queueIndex: nextIndex };
  };
  playerEngine.onCrossfadeAdvance = (trackId, queueIndex, fromTrackId) => {
    void get().advanceAfterCrossfade(trackId, queueIndex, fromTrackId);
  };

  async function loadCurrentTrackMetadata(trackId: string | null) {
    if (!trackId) {
      set({ currentTrack: null, currentArtworkUrl: null });
      return;
    }
    const track = await getTrack(trackId);
    const artworkUrl = track?.artworkId ? (await getArtworkFullUrl(track.artworkId)) ?? null : null;
    set({ currentTrack: track ?? null, currentArtworkUrl: artworkUrl });
    if (track) {
      updateMediaSessionMetadata(track, artworkUrl);
      updateMediaSessionPlaybackState(get().isPlaying ? 'playing' : 'paused');
    }
  }

  registerMediaSessionHandlers({
    onPlay: () => playerEngine.play(),
    onPause: () => playerEngine.pause(),
    onPreviousTrack: () => void get().previous(),
    onNextTrack: () => void get().next(),
    onSeekTo: (seconds) => playerEngine.seekTo(seconds),
    onStop: () => get().stop(),
  });

  return {
    currentTrackId: null,
    isPlaying: false,
    isLoading: false,
    position: 0,
    duration: 0,
    queue: [],
    queueIndex: -1,
    shuffleOrder: [],
    shuffle: false,
    repeatMode: 'off',
    volume: 1,
    muted: false,
    playbackRate: 1,
    error: null,
    currentTrack: null,
    currentArtworkUrl: null,
    sleepTimer: { mode: 'off', remainingMs: null },
    equalizer: { enabled: false, preset: 'flat', bands: FLAT_BANDS },
    crossfade: { enabled: false, durationSeconds: 5 },
    initialized: false,

    init: async () => {
      if (get().initialized) return;
      const [saved, settings] = await Promise.all([getPlaybackState(), getSettings()]);
      playerEngine.restoreState({
        queue: saved.queue,
        queueIndex: saved.queueIndex,
        shuffle: settings.shuffle,
        shuffleOrder: saved.shuffleOrder,
        repeatMode: settings.repeatMode,
        volume: settings.volume,
        playbackRate: settings.playbackSpeed,
      });
      playerEngine.setEqualizerBands(settings.equalizer.bands, settings.equalizer.preset);
      playerEngine.setEqualizerEnabled(settings.equalizer.enabled);
      playerEngine.setCrossfadeEnabled(settings.crossfade.enabled);
      playerEngine.setCrossfadeDuration(settings.crossfade.durationSeconds);
      if (saved.currentTrackId && settings.resumePlayback) {
        await playerEngine.loadTrack(saved.currentTrackId, saved.position, false);
        await loadCurrentTrackMetadata(saved.currentTrackId);
      }
      set({ initialized: true });
    },

    playQueue: async (trackIds, startIndex) => {
      const trackId = trackIds[startIndex];
      if (!trackId) return;
      playerEngine.setQueue(trackIds, startIndex, get().shuffle);
      await playerEngine.loadTrack(trackId, 0, true);
      await loadCurrentTrackMetadata(trackId);
      void savePlaybackState({
        currentTrackId: trackId,
        position: 0,
        queue: trackIds,
        queueIndex: startIndex,
        shuffleOrder: get().shuffleOrder,
        shuffle: get().shuffle,
        repeatMode: get().repeatMode,
        volume: get().volume,
        playbackRate: get().playbackRate,
        updatedAt: Date.now(),
      });
    },

    playTrackNow: async (trackId) => {
      await get().playQueue([trackId], 0);
    },

    playNext: (trackId) => {
      const { queue, queueIndex } = get();
      const next = [...queue];
      next.splice(queueIndex + 1, 0, trackId);
      playerEngine.setQueue(next, queueIndex, get().shuffle);
    },

    addToQueue: (trackId) => {
      const { queue, queueIndex } = get();
      playerEngine.setQueue([...queue, trackId], queueIndex, get().shuffle);
    },

    removeFromQueue: (position) => {
      const { queue, queueIndex } = get();
      const next = queue.filter((_, i) => i !== position);
      const newIndex = position < queueIndex ? queueIndex - 1 : queueIndex;
      playerEngine.setQueue(next, newIndex, get().shuffle);
    },

    reorderQueue: (fromIndex, toIndex) => {
      const { queue, queueIndex } = get();
      const next = [...queue];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      let newIndex = queueIndex;
      if (fromIndex === queueIndex) newIndex = toIndex;
      else if (fromIndex < queueIndex && toIndex >= queueIndex) newIndex -= 1;
      else if (fromIndex > queueIndex && toIndex <= queueIndex) newIndex += 1;
      playerEngine.setQueue(next, newIndex, get().shuffle);
    },

    clearQueue: () => {
      const { currentTrackId, queueIndex } = get();
      if (currentTrackId) {
        playerEngine.setQueue([currentTrackId], 0, false);
      } else {
        playerEngine.setQueue([], -1, false);
      }
      void queueIndex;
    },

    togglePlay: () => playerEngine.togglePlay(),

    // Dismisses the currently playing song from the mini player / lock
    // screen entirely, rather than just pausing it.
    stop: () => {
      playerEngine.stop();
      clearMediaSessionMetadata();
      set({ currentTrack: null, currentArtworkUrl: null });
      void savePlaybackState({
        currentTrackId: null,
        position: 0,
        queue: [],
        queueIndex: -1,
        shuffleOrder: [],
        shuffle: get().shuffle,
        repeatMode: get().repeatMode,
        volume: get().volume,
        playbackRate: get().playbackRate,
        updatedAt: Date.now(),
      });
    },

    next: async () => {
      const { queue, queueIndex, shuffle, shuffleOrder, repeatMode } = get();
      if (queue.length === 0) return;

      if (repeatMode === 'one') {
        await playerEngine.loadTrack(queue[queueIndex], 0, true);
        return;
      }

      let nextIndex: number;
      if (shuffle) {
        const orderPos = currentQueueOrderIndex(queue, queueIndex, shuffle, shuffleOrder);
        const nextOrderPos = orderPos + 1;
        if (nextOrderPos >= shuffleOrder.length) {
          if (repeatMode !== 'all') return;
          nextIndex = shuffleOrder[0];
        } else {
          nextIndex = shuffleOrder[nextOrderPos];
        }
      } else {
        nextIndex = queueIndex + 1;
        if (nextIndex >= queue.length) {
          if (repeatMode !== 'all') return;
          nextIndex = 0;
        }
      }

      playerEngine.setQueue(queue, nextIndex, shuffle);
      await playerEngine.loadTrack(queue[nextIndex], 0, true);
      await loadCurrentTrackMetadata(queue[nextIndex]);
    },

    previous: async () => {
      const { queue, queueIndex, shuffle, shuffleOrder, position } = get();
      if (queue.length === 0) return;

      // Standard music-player behavior: restart the current song if we're
      // more than a few seconds in, otherwise go to the previous track.
      if (position > 3) {
        playerEngine.seekTo(0);
        return;
      }

      let prevIndex: number;
      if (shuffle) {
        const orderPos = currentQueueOrderIndex(queue, queueIndex, shuffle, shuffleOrder);
        prevIndex = shuffleOrder[Math.max(0, orderPos - 1)];
      } else {
        prevIndex = Math.max(0, queueIndex - 1);
      }

      playerEngine.setQueue(queue, prevIndex, shuffle);
      await playerEngine.loadTrack(queue[prevIndex], 0, true);
      await loadCurrentTrackMetadata(queue[prevIndex]);
    },

    seekTo: (seconds) => playerEngine.seekTo(seconds),

    // The player store keeps its own snapshot copy of `currentTrack`
    // (loaded once via loadCurrentTrackMetadata) rather than deriving it
    // live from the library store — so a favorite toggled elsewhere never
    // reached it. That's what made the Now Playing heart button look
    // unresponsive: the tap worked, but the icon was reading a copy that
    // never got the update. Flip the local copy immediately (so the
    // screen you're actually looking at reacts right away) and let the
    // library store's own optimistic update handle persistence + every
    // other screen that reads favorite state.
    toggleFavorite: async (trackId) => {
      const current = get().currentTrack;
      if (current?.id === trackId) {
        set({ currentTrack: { ...current, favorite: !current.favorite } });
      }
      await useLibraryStore.getState().toggleFavorite(trackId);
    },

    toggleShuffle: () => {
      const next = !get().shuffle;
      playerEngine.setShuffle(next);
      void updateSettings({ shuffle: next });
    },

    cycleRepeatMode: () => {
      const order: RepeatMode[] = ['off', 'all', 'one'];
      const next = order[(order.indexOf(get().repeatMode) + 1) % order.length];
      playerEngine.setRepeatMode(next);
      void updateSettings({ repeatMode: next });
    },

    setVolume: (v) => {
      playerEngine.setVolume(v);
      void updateSettings({ volume: v });
    },

    setPlaybackRate: (r) => {
      playerEngine.setPlaybackRate(r);
      void updateSettings({ playbackSpeed: r });
    },

    setSleepTimer: (mode, minutes) => {
      if (sleepTimerHandle) clearTimeout(sleepTimerHandle);
      if (sleepTimerTickHandle) clearInterval(sleepTimerTickHandle);

      if (mode === 'off') {
        set({ sleepTimer: { mode: 'off', remainingMs: null } });
        return;
      }
      if (mode === 'endOfTrack') {
        set({ sleepTimer: { mode: 'endOfTrack', remainingMs: null } });
        return;
      }
      const ms = (minutes ?? 15) * 60 * 1000;
      const endsAt = Date.now() + ms;
      set({ sleepTimer: { mode: 'duration', remainingMs: ms } });
      sleepTimerTickHandle = setInterval(() => {
        const remaining = endsAt - Date.now();
        if (remaining <= 0) {
          if (sleepTimerTickHandle) clearInterval(sleepTimerTickHandle);
        } else {
          set({ sleepTimer: { mode: 'duration', remainingMs: remaining } });
        }
      }, 1000);
      sleepTimerHandle = setTimeout(() => {
        playerEngine.pause();
        set({ sleepTimer: { mode: 'off', remainingMs: null } });
      }, ms);
    },

    dismissError: () => playerEngine.clearError(),

    setEqualizerEnabled: (enabled) => {
      playerEngine.setEqualizerEnabled(enabled);
      void updateSettings({ equalizer: get().equalizer });
    },

    setEqualizerBand: (index, gainDb) => {
      playerEngine.setEqualizerBand(index, clampGainDb(gainDb), 'custom');
      void updateSettings({ equalizer: get().equalizer });
    },

    applyEqualizerPreset: (presetId) => {
      const preset = findPreset(presetId);
      if (!preset) return;
      playerEngine.setEqualizerBands(preset.bands, preset.id);
      void updateSettings({ equalizer: get().equalizer });
    },

    resetEqualizer: () => {
      playerEngine.setEqualizerBands(FLAT_BANDS, 'flat');
      void updateSettings({ equalizer: get().equalizer });
    },

    setCrossfadeEnabled: (enabled) => {
      playerEngine.setCrossfadeEnabled(enabled);
      void updateSettings({ crossfade: get().crossfade });
    },

    setCrossfadeDuration: (seconds) => {
      playerEngine.setCrossfadeDuration(seconds);
      void updateSettings({ crossfade: get().crossfade });
    },

    // Internal — the engine has already started playing the next track (on
    // the other deck) by the time this fires; just catch up the queue
    // bookkeeping and track metadata, mirroring what next() does but
    // without loading audio again.
    advanceAfterCrossfade: async (trackId, queueIndex, fromTrackId) => {
      const { queue, shuffle } = get();
      playerEngine.setQueue(queue, queueIndex, shuffle);
      await loadCurrentTrackMetadata(trackId);
      if (fromTrackId) {
        await updateTrack(fromTrackId, { lastPosition: 0 });
      }
      void savePlaybackState({
        currentTrackId: trackId,
        position: 0,
        queue: get().queue,
        queueIndex: get().queueIndex,
        shuffleOrder: get().shuffleOrder,
        shuffle: get().shuffle,
        repeatMode: get().repeatMode,
        volume: get().volume,
        playbackRate: get().playbackRate,
        updatedAt: Date.now(),
      });
    },

    // Internal — not part of the public interface type, but attached so
    // the engine callback above can reach it via get().
    handleEnded: async (trackId: string) => {
      const { repeatMode, currentTrack } = get();
      if (currentTrack) {
        await updateTrack(trackId, { lastPosition: 0 });
      }
      if (repeatMode === 'one') {
        await playerEngine.loadTrack(trackId, 0, true);
        return;
      }
      const sleep = get().sleepTimer;
      await get().next();
      if (sleep.mode === 'endOfTrack') {
        playerEngine.pause();
        set({ sleepTimer: { mode: 'off', remainingMs: null } });
      }
    },
  };
});
