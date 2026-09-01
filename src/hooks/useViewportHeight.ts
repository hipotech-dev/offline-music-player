import { useEffect } from 'react';

/**
 * Keeps a `--app-height` CSS custom property in sync with the browser's
 * true, currently-visible viewport height.
 *
 * Why this exists: `position: fixed; inset: 0` pins the app shell to the
 * *layout* viewport. On mobile browsers (iOS Safari especially, but also
 * installed PWAs with a dynamic bottom bar) the layout viewport doesn't
 * always shrink to match what's actually visible — the shell believes it
 * has more vertical room than the screen really shows. The visible result
 * is a strip of bare page background left uncovered below the app's own
 * bottom-docked UI (mini player + nav), because everything above it was
 * laid out against the wrong height. `100dvh` alone doesn't reliably fix
 * this either, since support/refresh timing varies across mobile browser
 * chrome states.
 *
 * The fix: read the real height directly from `window.visualViewport`
 * (falling back to `window.innerHeight`) and push it onto the root
 * element. `.app-shell` then sizes itself from `var(--app-height)`
 * instead of trusting `inset: 0` alone, so its bottom edge always lands
 * exactly at the real bottom of the visible screen.
 */
export function useViewportHeight() {
  useEffect(() => {
    const root = document.documentElement;

    const setHeight = () => {
      const height = window.visualViewport?.height ?? window.innerHeight;
      root.style.setProperty('--app-height', `${height}px`);
    };

    setHeight();

    window.visualViewport?.addEventListener('resize', setHeight);
    window.visualViewport?.addEventListener('scroll', setHeight);
    window.addEventListener('resize', setHeight);
    window.addEventListener('orientationchange', setHeight);

    return () => {
      window.visualViewport?.removeEventListener('resize', setHeight);
      window.visualViewport?.removeEventListener('scroll', setHeight);
      window.removeEventListener('resize', setHeight);
      window.removeEventListener('orientationchange', setHeight);
    };
  }, []);
}
