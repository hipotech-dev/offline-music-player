import { useRef } from 'react';

interface LongPressOptions {
  onLongPress: () => void;
  onClick?: () => void;
  delay?: number;
  /** When true, a normal click/tap is suppressed entirely (used once the
   * list is already in selection mode, where every tap should toggle
   * selection rather than fire the row's default action). */
  disableClick?: boolean;
}

/** Recognizes a press-and-hold gesture across mouse and touch without
 * fighting the browser's native long-press context menu / text selection,
 * and still lets a plain tap through as a normal click. */
export function useLongPress({ onLongPress, onClick, delay = 500, disableClick = false }: LongPressOptions) {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const firedRef = useRef(false);
  const startPos = useRef<{ x: number; y: number } | null>(null);

  const clear = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const start = (x: number, y: number) => {
    firedRef.current = false;
    startPos.current = { x, y };
    clear();
    timerRef.current = setTimeout(() => {
      firedRef.current = true;
      onLongPress();
    }, delay);
  };

  const move = (x: number, y: number) => {
    if (!startPos.current) return;
    const dx = Math.abs(x - startPos.current.x);
    const dy = Math.abs(y - startPos.current.y);
    // Scrolling or dragging should cancel a pending long-press.
    if (dx > 10 || dy > 10) clear();
  };

  const end = () => {
    clear();
  };

  return {
    onPointerDown: (e: React.PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      start(e.clientX, e.clientY);
    },
    onPointerMove: (e: React.PointerEvent) => move(e.clientX, e.clientY),
    onPointerUp: end,
    onPointerLeave: end,
    onPointerCancel: end,
    onContextMenu: (e: React.MouseEvent) => {
      // Prevent the native long-press context menu / callout on mobile so
      // it doesn't fight our own long-press-triggered selection mode.
      e.preventDefault();
    },
    onClick: (e: React.MouseEvent) => {
      if (disableClick) {
        e.preventDefault();
        return;
      }
      if (firedRef.current) {
        // The hold already fired — swallow the trailing click so it
        // doesn't also trigger the row's normal action.
        e.preventDefault();
        e.stopPropagation();
        firedRef.current = false;
        return;
      }
      onClick?.();
    },
  };
}
