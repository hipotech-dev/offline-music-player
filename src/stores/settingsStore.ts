import { create } from 'zustand';
import { getSettings, updateSettings, DEFAULT_SETTINGS } from '@/services/storage/settings';
import type { AppSettings } from '@/types/models';

interface SettingsStore {
  settings: AppSettings;
  loaded: boolean;
  load: () => Promise<void>;
  update: (patch: Partial<AppSettings>) => Promise<void>;
}

export const useSettingsStore = create<SettingsStore>((set, get) => ({
  settings: DEFAULT_SETTINGS,
  loaded: false,
  load: async () => {
    const settings = await getSettings();
    set({ settings, loaded: true });
  },
  update: async (patch) => {
    const next = await updateSettings(patch);
    set({ settings: next });
  },
}));
