import { Link } from 'react-router-dom';
import { AlbumArt } from './AlbumArt';
import { ArtistIcon } from './icons';
import { pluralize } from '@/utils/format';
import type { Album, Artist, Playlist } from '@/types/models';
import './Cards.css';

export function AlbumCard({ album }: { album: Album }) {
  return (
    <Link to={`/album/${encodeURIComponent(album.id)}`} className="media-card">
      <AlbumArt artworkId={album.artworkId} seed={album.name} size="lg" rounded="md" className="media-card__art" />
      <span className="media-card__title">{album.name}</span>
      <span className="media-card__subtitle text-secondary">{album.artist}</span>
    </Link>
  );
}

export function ArtistCard({ artist }: { artist: Artist }) {
  return (
    <Link to={`/artist/${encodeURIComponent(artist.id)}`} className="media-card media-card--round">
      <div className="media-card__art media-card__art--artist">
        <ArtistIcon size={40} />
      </div>
      <span className="media-card__title">{artist.name}</span>
      <span className="media-card__subtitle text-secondary">{pluralize(artist.trackIds.length, 'song')}</span>
    </Link>
  );
}

export function PlaylistCard({ playlist }: { playlist: Playlist }) {
  return (
    <Link to={`/playlist/${encodeURIComponent(playlist.id)}`} className="media-card">
      <AlbumArt artworkId={playlist.artworkId} seed={playlist.name} size="lg" rounded="md" className="media-card__art" />
      <span className="media-card__title">{playlist.name}</span>
      <span className="media-card__subtitle text-secondary">{pluralize(playlist.trackIds.length, 'song')}</span>
    </Link>
  );
}

export function HorizontalScroller({ children }: { children: React.ReactNode }) {
  return <div className="horizontal-scroller scroll-area">{children}</div>;
}
