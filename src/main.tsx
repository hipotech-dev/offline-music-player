import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import { App } from './app/App';
import { ToastProvider, useToast } from './components/Toast';
import { ImportProvider } from './features/import/ImportProvider';
import { useLibraryStore } from './stores/libraryStore';
import { useSettingsStore } from './stores/settingsStore';
import { usePlayerStore } from './stores/playerStore';
import { registerServiceWorker, applyServiceWorkerUpdate } from './services/pwa/registerServiceWorker';
import { requestPersistentStorage } from './services/storage/quota';
import { exportLibraryBackup, downloadBackupFile } from './services/backup/backup';
import './styles/global.css';

/** How long to go without a backup before nudging again. Deliberately
 * generous — this is a safety net, not a nag. */
const BACKUP_REMINDER_INTERVAL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

function Bootstrap() {
  const { showToast } = useToast();
  const refreshLibrary = useLibraryStore((s) => s.refresh);
  const loadSettings = useSettingsStore((s) => s.load);
  const initPlayer = usePlayerStore((s) => s.init);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    void (async () => {
      await Promise.all([refreshLibrary(), loadSettings()]);
      await initPlayer();
      setReady(true);
      // Best-effort — never blocks first paint, and iOS may decline anyway.
      const persisted = await requestPersistentStorage();

      // One-shot backup nudge, evaluated once per app launch after the
      // library/settings have actually loaded (not their defaults). Library
      // Backup (Settings > Export) only covers playlists/favorites/history
      // — not the audio itself — but that's exactly the data that's gone
      // for good if local storage ever gets cleared and there's nothing to
      // restore from. Playing it safe with `getState()` here rather than
      // subscribing via hooks, since this only needs to run once and
      // shouldn't force Bootstrap to re-render as the library changes.
      const { tracks } = useLibraryStore.getState();
      const { settings } = useSettingsStore.getState();
      if (tracks.length > 0) {
        const neverBackedUp = settings.lastBackupExportedAt == null;
        const backupIsStale =
          settings.lastBackupExportedAt != null &&
          Date.now() - settings.lastBackupExportedAt > BACKUP_REMINDER_INTERVAL_MS;

        if (neverBackedUp || backupIsStale) {
          const message =
            !persisted && neverBackedUp
              ? "This browser hasn't guaranteed persistent storage for your library \u2014 back up your playlists and favorites now, just in case."
              : "It's been a while since you backed up your playlists and favorites.";
          showToast(message, {
            variant: 'default',
            actionLabel: 'Back Up Now',
            persistent: true,
            onAction: async () => {
              const backup = await exportLibraryBackup();
              downloadBackupFile(backup);
              await useSettingsStore.getState().update({ lastBackupExportedAt: Date.now() });
              showToast('Backup downloaded', { variant: 'success' });
            },
          });
        }
      }
    })();

    registerServiceWorker(() => {
      // Persistent: this is a low-urgency, non-destructive prompt, but
      // auto-hiding it after a few seconds means someone who glances away
      // loses the one chance to apply the update without interrupting
      // playback later. It stays until they tap Refresh or dismiss it.
      showToast('A new version is available.', {
        variant: 'default',
        actionLabel: 'Refresh',
        onAction: applyServiceWorkerUpdate,
        persistent: true,
      });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!ready) return null; // brief, unstyled-flash-free blank frame while IndexedDB opens
  return <App />;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HashRouter>
      <ToastProvider>
        <ImportProvider>
          <Bootstrap />
        </ImportProvider>
      </ToastProvider>
    </HashRouter>
  </StrictMode>
);
