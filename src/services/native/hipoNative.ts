import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';

export interface DeviceAudioItem {
  id: number;
  uri: string;
  title: string | null;
  artist: string | null;
  album: string | null;
  albumId: number;
  durationMs: number;
  size: number;
  mimeType: string | null;
  fileName: string | null;
  track: number;
  year: number;
  dateAdded: number; // epoch seconds
  dateModified: number; // epoch seconds
}

export interface ScanStats {
  androidSdk: number;
  rawRows: number;
  kept: number;
  skippedShort: number;
  skippedSystemSounds: number;
  skippedRecordingFolders: number;
}

export type MediaAction = 'play' | 'pause' | 'next' | 'previous' | 'stop' | 'seek';

export interface HipoNativePlugin {
  ensurePermissions(): Promise<{ audio: boolean; notifications: boolean }>;
  scanAudio(): Promise<{ tracks: DeviceAudioItem[]; stats: ScanStats }>;
  checkPermissions(): Promise<{ audio: boolean; notifications: boolean; androidSdk: number }>;
  openAppSettings(): Promise<void>;
  getArtwork(options: { uri: string }): Promise<{ data: string | null }>;
  updateSession(options: {
    title: string;
    artist: string;
    album: string;
    artwork?: string | null;
    keepArtwork?: boolean;
    durationMs: number;
    positionMs: number;
    playing: boolean;
    speed: number;
  }): Promise<void>;
  stopSession(): Promise<void>;
  addListener(
    event: 'mediaAction',
    handler: (data: { action: MediaAction; positionMs: number }) => void
  ): Promise<PluginListenerHandle>;
}

/** True only inside the installed Android app (never in a browser/PWA). */
export const isNativeApp = Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';

export const HipoNative = registerPlugin<HipoNativePlugin>('HipoNative');
