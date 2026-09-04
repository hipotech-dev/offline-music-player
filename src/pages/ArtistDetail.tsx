import { useMemo } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useLibraryStore } from '@/stores/libraryStore';
import { usePlayerStore } from '@/stores/playerStore';
import { ArtistIcon, ChevronLeftIcon, PlayIcon, ShuffleIcon } from '@/components/icons';
import { TrackList } from '@/components/TrackList';
import { HorizontalScroller, AlbumCard } from '@/components/Cards';
import { pluralize } from '@/utils/format';
import './DetailPage.css';

export function ArtistDetail() {
  const { id = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const artists = useLibraryStore((s) => s.artists);
  const albums = useLibraryStore((s) => s.albums);
  const tracks = useLibraryStore((s) => s.tracks);
  const playQueue = usePlayerStore((s) => s.playQueue);

  const artist = artists.find((a) => a.id === decodeURIComponent(id));
  const artistTracks = useMemo(() => {
    if (!artist) return [];
    const byId = new Map(tracks.map((t) => [t.id, t]));
    return artist.trackIds.map((tid) => byId.get(tid)).filter((t): t is NonNullable<typeof t> => !!t);
  }, [artist, tracks]);
  const artistAlbums = useMemo(
    () => (artist ? albums.filter((a) => artist.albumIds.includes(a.id)) : []),
    [artist, albums]
  );

  if (!artist) {
    return (
      <div className="page">
        <button className="back-button" onClick={() => navigate(-1)}>
          <ChevronLeftIcon size={18} /> Back
        </button>
      </div>
    );
  }

  const ids = artistTracks.map((t) => t.id);

  return (
    <div className="page detail-page">
      <button className="back-button" onClick={() => navigate(-1)}>
        <ChevronLeftIcon size={18} /> Back
      </button>
      <div className="detail-header">
        <div className="detail-header__art detail-header__art--round">
          <ArtistIcon size={64} />
        </div>
        <h1 className="detail-header__title font-display">{artist.name}</h1>
        <p className="text-tertiary">
<<<<<<< HEAD
          {pluralize(artistAlbums.length, 'album')} · {pluralize(artistTracks.length, 'song')}
=======
          {pluralize(artistAlbums.length, 'album')} \u00b7 {pluralize(artistTracks.length, 'song')}
>>>>>>> e742c66095d16b7eb555c11e2231a3de1773584d
        </p>
        <div className="detail-header__actions">
          <button className="pill-button" onClick={() => void playQueue(ids, 0)}>
            <PlayIcon size={16} /> Play All
          </button>
          <button
            className="pill-button pill-button--secondary"
            onClick={() => void playQueue([...ids].sort(() => Math.random() - 0.5), 0)}
          >
            <ShuffleIcon size={16} /> Shuffle
          </button>
        </div>
      </div>

      {artistAlbums.length > 0 && (
        <section className="section">
          <div className="section-heading">
            <h2 className="section-title font-display">Albums</h2>
          </div>
          <HorizontalScroller>
            {artistAlbums.map((a) => (
              <AlbumCard key={a.id} album={a} />
            ))}
          </HorizontalScroller>
        </section>
      )}

      <div className="section-heading">
        <h2 className="section-title font-display">Songs</h2>
      </div>
      <TrackList tracks={artistTracks} showArtist={false} showAlbum virtualize={false} />
    </div>
  );
}
