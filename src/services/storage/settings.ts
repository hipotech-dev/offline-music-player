import { getDB } from './db';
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
};

export async function getSettings(): Promise<AppSettings> {
  const db = await getDB();
  const stored = await db.get('settings', SETTINGS_KEY);
  return { ...DEFAULT_SETTINGS, ...stored };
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
