/**
 * Registers the app's service worker and surfaces update availability so
 * the UI can prompt the person to refresh rather than silently swapping
 * code out from under them. Registration failures (unsupported browser,
 * blocked by privacy settings) are non-fatal — the app still works, it
 * just won't be installable/offline-capable.
 */
export function registerServiceWorker(onUpdateAvailable: () => void): void {
  if (!('serviceWorker' in navigator)) return;

  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('./sw.js', { type: 'module' })
      .then((registration) => {
        registration.addEventListener('updatefound', () => {
          const installing = registration.installing;
          if (!installing) return;
          installing.addEventListener('statechange', () => {
            if (installing.state === 'installed' && navigator.serviceWorker.controller) {
              onUpdateAvailable();
            }
          });
        });
      })
      .catch(() => {
        // Offline-first still degrades gracefully without a service worker
        // on the very first load; subsequent loads will retry registration.
      });
  });
}

export function applyServiceWorkerUpdate(): void {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.getRegistration().then((registration) => {
    registration?.waiting?.postMessage({ type: 'SKIP_WAITING' });
    window.location.reload();
  });
}
