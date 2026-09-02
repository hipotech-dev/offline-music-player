import { getDB } from './db';
import { FLAT_BANDS } from '@/services/audio/equalizer';
import type { AppSettings } from '@/types/models';

const SETTINGS_KEY = 'app';

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'system',
  playbackSpeed: 1,
  volume: 1,
  shuffle: false,
  repeatMode: 'off',
  resumePlayback: true,
  sortPreference: { key: 'dateAdded', direction: 'desc' },
  duplicateHandling: 'ask',
  selectedLibraryView: 'songs',
  playCountThresholdSeconds: 30,
  playCountThresholdRatio: 0.5,
  equalizer: { enabled: false, preset: 'flat', bands: FLAT_BANDS },
  crossfade: { enabled: false, durationSeconds: 5 },
  lastBackupExportedAt: null,
};

export async function getSettings(): Promise<AppSettings> {
  const db = await getDB();
  const stored = await db.get('settings', SETTINGS_KEY);
  return {
    ...DEFAULT_SETTINGS,
    ...stored,
    // Merge nested objects too, so a settings record saved before this
    // feature existed (missing `equalizer`/`crossfade` entirely) doesn't
    // just fall back to the defaults wholesale once it does have them.
    equalizer: { ...DEFAULT_SETTINGS.equalizer, ...stored?.equalizer },
    crossfade: { ...DEFAULT_SETTINGS.crossfade, ...stored?.crossfade },
  };
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  const db = await getDB();
  await db.put('settings', settings, SETTINGS_KEY);
}

export async function updateSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
  const current = await getSettings();
  const next = { ...current, ...patch };
  await saveSettings(next);
  return next;
}
