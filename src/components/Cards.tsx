import { Link } from 'react-router-dom';
import { AlbumArt } from './AlbumArt';
import { ArtistIcon } from './icons';
import { PlayingIndicator } from './TrackRow';
import { useLongPress } from '@/hooks/useLongPress';
import { pluralize, classNames } from '@/utils/format';
import type { Album, Artist, Playlist, Track } from '@/types/models';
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

/** Horizontal, art-forward card for a single track — used on Home's
 * Recently Played / Recently Added rows, matching the same visual
 * language as AlbumCard/PlaylistCard rather than a full-width row.
 * A tap plays it; a long-press opens the same track menu the row list
 * uses elsewhere, so nothing about actions (favorite, add to playlist,
 * remove, edit info) is lost by moving to a card layout. */
export function TrackCard({
  track,
  isActive,
  isPlaying,
  onPlay,
  onOpenMenu,
}: {
  track: Track;
  isActive?: boolean;
  isPlaying?: boolean;
  onPlay: () => void;
  onOpenMenu?: () => void;
}) {
  const longPress = useLongPress({
    onLongPress: () => onOpenMenu?.(),
    onClick: onPlay,
  });

  return (
    <button
      type="button"
      className="media-card media-card--track"
      aria-label={`Play ${track.title}`}
      {...longPress}
    >
      <span className="media-card__art-wrap">
        <AlbumArt
          artworkId={track.artworkId}
          seed={track.album || track.title}
          size="lg"
          rounded="md"
          className="media-card__art"
        />
        {isActive && isPlaying && (
          <span className="media-card__now-playing" aria-hidden="true">
            <PlayingIndicator />
          </span>
        )}
      </span>
      <span className={classNames('media-card__title', isActive && 'media-card__title--active')}>
        {track.title}
      </span>
      <span className="media-card__subtitle text-secondary">{track.artist || 'Unknown Artist'}</span>
    </button>
  );
}
