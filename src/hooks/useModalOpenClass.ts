import { useEffect } from 'react';

/**
 * Every dialog/sheet in the app (ActionSheet, EditMetadataDialog,
 * ConfirmDialog, QueueDrawer, EqualizerSheet, PickTracksSheet,
 * AddToPlaylistSheet) is a `position: fixed` overlay layered above the
 * mini player + bottom nav dock purely via z-index. That's normally
 * enough, but the dock uses `backdrop-filter` inside its own `position:
 * fixed` ancestor, and some mobile browsers (iOS Safari in particular)
 * promote that combination to an independent compositing layer that can
 * ignore z-index ordering against *other* fixed layers — so the dock can
 * visually paint on top of an open dialog and swallow taps meant for it
 * (e.g. the Save button in Edit Song Info).
 *
 * Rather than continuing to fight that with z-index alone, this hook
 * marks <body> with a class while any dialog is open, and
 * `.app-shell__dock` hides itself in response (see AppShell.css). No
 * dock in the DOM means nothing for it to wrongly paint over. A module
 * -level counter (not per-component state) handles more than one dialog
 * being mounted at once — the class only comes off once the last one
 * closes — and the effect cleanup guarantees it comes back off even if a
 * dialog unmounts mid-animation or via a parent re-render rather than
 * its own close button.
 */
let openModalCount = 0;

export function useModalOpenClass(active: boolean): void {
  useEffect(() => {
    if (!active) return;

    openModalCount += 1;
    document.body.classList.add('modal-open');

    return () => {
      openModalCount = Math.max(0, openModalCount - 1);
      if (openModalCount === 0) {
        document.body.classList.remove('modal-open');
      }
    };
  }, [active]);
}
