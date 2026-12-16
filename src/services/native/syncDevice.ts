import { isNativeApp } from './hipoNative';
import { scanDeviceMusic, loadDeviceArtwork, type ScanResult } from './deviceLibrary';
import { useLibraryStore } from '@/stores/libraryStore';

let running = false;
let lastRun = 0;

/** Scan the phone, refresh the in-app library, then fill in cover art in
 * the background. Safe to call repeatedly; overlapping calls are ignored. */
export async function syncDeviceLibrary(force = false): Promise<ScanResult | null> {
  if (!isNativeApp || running) return null;
  if (!force && Date.now() - lastRun < 30_000) return null;
  running = true;
  try {
    const result = await scanDeviceMusic();
    lastRun = Date.now();
    if (!result.permissionDenied) {
      await useLibraryStore.getState().refresh();
      void loadDeviceArtwork(() => void useLibraryStore.getState().refresh());
    }
    return result;
  } finally {
    running = false;
  }
}
