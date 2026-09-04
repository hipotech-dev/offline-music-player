import { useEffect, useRef, useState, type ReactNode, type UIEvent } from 'react';

interface VirtualListProps<T> {
  items: T[];
  itemHeight: number;
  overscan?: number;
  renderItem: (item: T, index: number) => ReactNode;
  getKey: (item: T, index: number) => string;
  className?: string;
  /** Rendered above the scrolling items, doesn't scroll away — for section
   * headers/toolbars that should stay outside the virtualized window. */
  header?: ReactNode;
}

/**
 * A deliberately simple windowed list: only rows within the visible
 * viewport (+ overscan) are mounted. This is what keeps a 5,000-song
 * "Songs" list smooth — the DOM never holds more than a few dozen rows
 * regardless of library size.
 */
export function VirtualList<T>({
  items,
  itemHeight,
  overscan = 6,
  renderItem,
  getKey,
  className,
  header,
}: VirtualListProps<T>) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(0);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const measure = () => setViewportHeight(el.clientHeight);
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    measure();

    // Same resume-from-background gap as useViewportHeight: iOS WebKit can
    // leave a ResizeObserver silent after a backgrounded PWA is resumed,
    // even if the container's real height changed while it was away. That
    // leaves `viewportHeight` stuck at a stale value, which under-renders
    // the list (only as many rows as the old, smaller height allowed) with
    // blank space below where the rest of the viewport actually is. Force
    // a re-measure on the events that bracket a resume.
    const onVisible = () => {
      if (document.visibilityState === 'visible') measure();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('pageshow', measure);
    window.addEventListener('focus', measure);

    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('pageshow', measure);
      window.removeEventListener('focus', measure);
    };
  }, []);

  const handleScroll = (e: UIEvent<HTMLDivElement>) => {
    setScrollTop(e.currentTarget.scrollTop);
  };

  const totalHeight = items.length * itemHeight;
  const startIndex = Math.max(0, Math.floor(scrollTop / itemHeight) - overscan);
  const visibleCount = Math.ceil(viewportHeight / itemHeight) + overscan * 2;
  const endIndex = Math.min(items.length, startIndex + visibleCount);
  const visibleItems = items.slice(startIndex, endIndex);

  return (
    <div
      ref={containerRef}
      className={className}
      onScroll={handleScroll}
      role="list"
      style={{ flex: 1, minHeight: 0, overflowY: 'auto' }}
    >
      {header}
      <div style={{ height: totalHeight, position: 'relative' }}>
        {visibleItems.map((item, i) => {
          const index = startIndex + i;
          return (
            <div
              key={getKey(item, index)}
              role="listitem"
              style={{
                position: 'absolute',
                top: index * itemHeight,
                left: 0,
                right: 0,
                height: itemHeight,
              }}
            >
              {renderItem(item, index)}
            </div>
          );
        })}
      </div>
    </div>
  );
}
