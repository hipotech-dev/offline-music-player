import { getDB } from './db';
import type { PlaybackState } from '@/types/models';

const PLAYBACK_KEY = 'current';

export const DEFAULT_PLAYBACK_STATE: PlaybackState = {
  currentTrackId: null,
  position: 0,
  queue: [],
  queueIndex: -1,
  shuffleOrder: [],
  shuffle: false,
  repeatMode: 'off',
  volume: 1,
  playbackRate: 1,
  updatedAt: Date.now(),
};

export async function getPlaybackState(): Promise<PlaybackState> {
  const db = await getDB();
  const stored = await db.get('playback', PLAYBACK_KEY);
  return stored ?? DEFAULT_PLAYBACK_STATE;
}

let saveTimer: ReturnType<typeof setTimeout> | null = null;

/** Debounced save so we're not hitting IndexedDB on every timeupdate tick
 * (see PLAYBACK_SAVE_INTERVAL_MS in the player service for the cadence). */
export async function savePlaybackState(state: PlaybackState): Promise<void> {
  const db = await getDB();
  await db.put('playback', { ...state, updatedAt: Date.now() }, PLAYBACK_KEY);
}

export function savePlaybackStateDebounced(state: PlaybackState, delayMs = 1500): void {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    void savePlaybackState(state);
  }, delayMs);
}
