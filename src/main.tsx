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
import './styles/global.css';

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
      void requestPersistentStorage();
    })();

    registerServiceWorker(() => {
      showToast('An update is ready.', {
        variant: 'default',
        actionLabel: 'Refresh',
        onAction: applyServiceWorkerUpdate,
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
