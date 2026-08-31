import { useEffect, useState } from 'react';
import { getArtworkThumbnailUrl, getArtworkFullUrl } from '@/services/storage/artworkStore';

// Object URLs are cached per artworkId for the lifetime of the tab. This
// trades a small amount of memory for avoiding repeated IndexedDB reads +
// URL churn while scrolling long lists — revoking on every unmount would
// otherwise break images that are still visible in another row/component
// referencing the same artwork.
const thumbnailCache = new Map<string, string>();
const fullCache = new Map<string, string>();

export function useArtworkUrl(artworkId: string | null | undefined, size: 'thumbnail' | 'full' = 'thumbnail'): string | null {
  const cache = size === 'thumbnail' ? thumbnailCache : fullCache;
  const [url, setUrl] = useState<string | null>(() => (artworkId ? cache.get(artworkId) ?? null : null));

  useEffect(() => {
    let cancelled = false;
    if (!artworkId) {
      setUrl(null);
      return;
    }
    const cached = cache.get(artworkId);
    if (cached) {
      setUrl(cached);
      return;
    }
    const loader = size === 'thumbnail' ? getArtworkThumbnailUrl : getArtworkFullUrl;
    loader(artworkId).then((result) => {
      if (cancelled) return;
      if (result) {
        cache.set(artworkId, result);
        setUrl(result);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [artworkId, size]);

  return url;
}
