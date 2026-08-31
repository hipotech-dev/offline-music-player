import { AlbumCard, ArtistCard } from './Cards';
import { EmptyState } from './EmptyState';
import { AlbumIcon, ArtistIcon } from './icons';
import type { Album, Artist } from '@/types/models';

function Albums({ albums }: { albums: Album[] }) {
  if (albums.length === 0) {
    return <EmptyState icon={<AlbumIcon size={28} />} title="No albums yet" description="Albums appear here once you import music." />;
  }
  return (
    <div className="media-grid">
      {albums.map((a) => (
        <AlbumCard key={a.id} album={a} />
      ))}
    </div>
  );
}

function Artists({ artists }: { artists: Artist[] }) {
  if (artists.length === 0) {
    return (
      <EmptyState icon={<ArtistIcon size={28} />} title="No artists yet" description="Artists appear here once you import music." />
    );
  }
  return (
    <div className="media-grid">
      {artists.map((a) => (
        <ArtistCard key={a.id} artist={a} />
      ))}
    </div>
  );
}

export const Cards = { Albums, Artists };
