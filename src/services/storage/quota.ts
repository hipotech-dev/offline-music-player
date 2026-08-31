export interface StorageEstimateInfo {
  usageBytes: number | null;
  quotaBytes: number | null;
  supported: boolean;
  persisted: boolean | null;
}

/** Best-effort storage usage reporting. Not all browsers implement the
 * Storage API estimate() call (notably older Safari), so callers must
 * handle `supported: false` gracefully rather than assuming a number. */
export async function getStorageEstimate(): Promise<StorageEstimateInfo> {
  if (!('storage' in navigator) || !navigator.storage.estimate) {
    return { usageBytes: null, quotaBytes: null, supported: false, persisted: null };
  }
  try {
    const estimate = await navigator.storage.estimate();
    let persisted: boolean | null = null;
    if (navigator.storage.persisted) {
      persisted = await navigator.storage.persisted();
    }
    return {
      usageBytes: estimate.usage ?? null,
      quotaBytes: estimate.quota ?? null,
      supported: true,
      persisted,
    };
  } catch {
    return { usageBytes: null, quotaBytes: null, supported: false, persisted: null };
  }
}

/** Requests persistent storage so the browser is less likely to evict the
 * library under disk pressure. iOS Safari does not guarantee this will
 * succeed (or that it means what it means on desktop) — we ask, but we
 * never tell the user their music is "permanently safe" as a result. */
export async function requestPersistentStorage(): Promise<boolean> {
  if (!('storage' in navigator) || !navigator.storage.persist) return false;
  try {
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

export function isStorageLow(estimate: StorageEstimateInfo, thresholdRatio = 0.9): boolean {
  if (!estimate.supported || estimate.usageBytes == null || estimate.quotaBytes == null) {
    return false;
  }
  if (estimate.quotaBytes === 0) return false;
  return estimate.usageBytes / estimate.quotaBytes >= thresholdRatio;
}

export function formatBytes(bytes: number | null): string {
  if (bytes == null) return 'Unknown';
  if (bytes === 0) return '0 MB';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const exp = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / Math.pow(1024, exp);
  return `${value.toFixed(exp === 0 ? 0 : 1)} ${units[exp]}`;
}
