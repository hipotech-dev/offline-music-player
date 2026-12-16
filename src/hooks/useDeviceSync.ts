import { useCallback, useState } from 'react';
import { useToast } from '@/components/Toast';
import { isNativeApp } from '@/services/native/hipoNative';
import { syncDeviceLibrary } from '@/services/native/syncDevice';

/** "Sync" button logic: scan the phone for new songs and tell the person what happened. */
export function useDeviceSync() {
  const { showToast } = useToast();
  const [syncing, setSyncing] = useState(false);

  const sync = useCallback(async () => {
    if (!isNativeApp || syncing) return;
    setSyncing(true);
    try {
      const r = await syncDeviceLibrary(true);
      if (!r) return;
      if (r.permissionDenied) {
        showToast('Music access was not allowed. Enable it in Android Settings > Apps > Hipo Music > Permissions.', { variant: 'error' });
      } else if (r.error) {
        showToast(`Scan failed: ${r.error}`, { variant: 'error' });
      } else if (r.total === 0) {
        showToast('No songs found on this phone yet.', { variant: 'default' });
      } else {
        showToast(`${r.total} songs on this phone \u00b7 ${r.added} new, ${r.removed} removed`, { variant: 'success' });
      }
    } finally {
      setSyncing(false);
    }
  }, [showToast, syncing]);

  return { sync, syncing, available: isNativeApp };
}
