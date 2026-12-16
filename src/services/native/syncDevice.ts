import { isNativeApp } from './hipoNative';
import { scanDeviceMusic, loadDeviceArtwork, type ScanResult } from './deviceLibrary';
import { useLibraryStore } from '@/stores/libraryStore';

/** Human-readable summary of the last scan, shown in Settings so problems can be diagnosed. */
export function describeScan(r: ScanResult | null): string {
  if (!r) return '';
  if (r.permissionDenied) return 'Music permission: NOT granted';
  if (r.error) return `Scan error: ${r.error}`;
  const st = r.stats;
  if (!st) return `${r.total} songs`;
  return [
    `Android ${st.androidSdk} \u00b7 permission granted`,
    `Android's library has ${st.rawRows} audio files`,
    `Added to Hipo Music: ${st.kept}` +
      (st.skippedShort + st.skippedSystemSounds + st.skippedRecordingFolders > 0
        ? ` (skipped ${st.skippedShort} under 30s, ${st.skippedSystemSounds} ringtones/alarms, ${st.skippedRecordingFolders} recordings)`
        : ''),
  ].join('\n');
}

let running = false;
let lastRun = 0;
let lastResult: ScanResult | null = null;

export function getLastScan(): ScanResult | null {
  return lastResult;
}

/** Scan the phone, refresh the in-app library, then fill in cover art in
 * the background. Safe to call repeatedly; overlapping calls are ignored. */
export async function syncDeviceLibrary(force = false): Promise<ScanResult | null> {
  if (!isNativeApp || running) return null;
  if (!force && Date.now() - lastRun < 30_000) return null;
  running = true;
  try {
    const result = await scanDeviceMusic();
    lastRun = Date.now();
    lastResult = result;
    if (!result.permissionDenied) {
      await useLibraryStore.getState().refresh();
      void loadDeviceArtwork(() => void useLibraryStore.getState().refresh());
    }
    return result;
  } finally {
    running = false;
  }
}
