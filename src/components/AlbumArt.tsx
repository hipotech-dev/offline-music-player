import { useArtworkUrl } from '@/hooks/useArtworkUrl';
import { gradientForSeed, initialForSeed } from '@/utils/placeholderArt';
import { classNames } from '@/utils/format';
import './AlbumArt.css';

interface AlbumArtProps {
  artworkId: string | null | undefined;
  seed: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  rounded?: 'sm' | 'md' | 'lg';
  className?: string;
  quality?: 'thumbnail' | 'full';
}

export function AlbumArt({
  artworkId,
  seed,
  size = 'md',
  rounded = 'md',
  className,
  quality = 'thumbnail',
}: AlbumArtProps) {
  const url = useArtworkUrl(artworkId, quality);
  const [c1, c2] = gradientForSeed(seed);

  return (
    <div
      className={classNames('album-art', `album-art--${size}`, `album-art--radius-${rounded}`, className)}
      style={!url ? { background: `linear-gradient(145deg, ${c1}, ${c2})` } : undefined}
    >
      {url ? (
        <img src={url} alt="" loading="lazy" />
      ) : (
        <span className="album-art__initial" aria-hidden="true">
          {initialForSeed(seed)}
        </span>
      )}
    </div>
  );
}
