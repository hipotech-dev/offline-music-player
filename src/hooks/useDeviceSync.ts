import { useCallback, useState } from 'react';
import { useToast } from '@/components/Toast';
import { isNativeApp } from '@/services/native/hipoNative';
import { HipoNative } from '@/services/native/hipoNative';
import { syncDeviceLibrary, describeScan } from '@/services/native/syncDevice';

/** "Sync" button logic: scan the phone for new songs and tell the person what happened. */
export function useDeviceSync() {
  const { showToast } = useToast();
  const [syncing, setSyncing] = useState(false);
  const [report, setReport] = useState('');

  const sync = useCallback(async () => {
    if (!isNativeApp || syncing) return;
    setSyncing(true);
    try {
      const r = await syncDeviceLibrary(true);
      if (!r) {
        showToast('A scan is already running. Try again in a moment.', { variant: 'default' });
        return;
      }
      setReport(describeScan(r));
      if (r.permissionDenied) {
        showToast('Music access is off. Turn on "Music and audio" for Hipo Music.', {
          variant: 'error',
          actionLabel: 'Open settings',
          persistent: true,
          onAction: () => void HipoNative.openAppSettings(),
        });
      } else if (r.error) {
        showToast(`Scan failed: ${r.error}`, { variant: 'error' });
      } else if (r.total === 0) {
        showToast('No songs found on this phone yet.', { variant: 'default' });
      } else {
        showToast(`${r.total} songs found \u00b7 ${r.added} new, ${r.removed} removed (Android reports ${r.stats?.rawRows ?? '?'} audio files)`, { variant: 'success' });
      }
    } finally {
      setSyncing(false);
    }
  }, [showToast, syncing]);

  return { sync, syncing, report, available: isNativeApp };
}
