/**
 * How often to poll for a new service worker while the app is open. A
 * fresh `sw.js` is only fetched when the browser checks for one — on its
 * own that only happens on a full page load, so someone who leaves the
 * PWA open for hours/days would never see the update prompt without this.
 */
const UPDATE_CHECK_INTERVAL_MS = 45 * 60 * 1000; // 45 minutes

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

        // Check on an interval while the tab stays open...
        const intervalId = window.setInterval(() => {
          void registration.update();
        }, UPDATE_CHECK_INTERVAL_MS);

        // ...and immediately whenever the tab regains focus, since that's
        // the moment someone is most likely to actually notice the prompt.
        const onVisibilityChange = () => {
          if (document.visibilityState === 'visible') {
            void registration.update();
          }
        };
        document.addEventListener('visibilitychange', onVisibilityChange);

        window.addEventListener('beforeunload', () => {
          window.clearInterval(intervalId);
          document.removeEventListener('visibilitychange', onVisibilityChange);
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
