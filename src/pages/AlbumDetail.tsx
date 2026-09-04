import { useMemo } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useLibraryStore } from '@/stores/libraryStore';
import { usePlayerStore } from '@/stores/playerStore';
import { AlbumArt } from '@/components/AlbumArt';
import { TrackList } from '@/components/TrackList';
import { ChevronLeftIcon, PlayIcon, ShuffleIcon } from '@/components/icons';
import { pluralize, formatDuration } from '@/utils/format';
import './DetailPage.css';

export function AlbumDetail() {
  const { id = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const albums = useLibraryStore((s) => s.albums);
  const tracks = useLibraryStore((s) => s.tracks);
  const playQueue = usePlayerStore((s) => s.playQueue);

  const album = albums.find((a) => a.id === decodeURIComponent(id));
  const albumTracks = useMemo(() => {
    if (!album) return [];
    const byId = new Map(tracks.map((t) => [t.id, t]));
    return album.trackIds
      .map((tid) => byId.get(tid))
      .filter((t): t is NonNullable<typeof t> => !!t)
      .sort((a, b) => (a.discNumber ?? 0) - (b.discNumber ?? 0) || (a.trackNumber ?? 0) - (b.trackNumber ?? 0));
  }, [album, tracks]);

  if (!album) {
    return (
      <div className="page">
        <button className="back-button" onClick={() => navigate(-1)}>
          <ChevronLeftIcon size={18} /> Back
        </button>
        <p className="text-secondary" style={{ padding: '0 16px' }}>
          This album isn&rsquo;t in your library.
        </p>
      </div>
    );
  }

  const totalDuration = albumTracks.reduce((sum, t) => sum + t.duration, 0);
  const ids = albumTracks.map((t) => t.id);

  return (
    <div className="page detail-page">
      <button className="back-button" onClick={() => navigate(-1)}>
        <ChevronLeftIcon size={18} /> Back
      </button>
      <div className="detail-header">
        <AlbumArt artworkId={album.artworkId} seed={album.name} rounded="lg" className="detail-header__art" />
        <h1 className="detail-header__title font-display">{album.name}</h1>
        <p className="text-secondary">
          {album.artist} {album.year ? `\u00b7 ${album.year}` : ''}
        </p>
        <p className="text-tertiary">
<<<<<<< HEAD
          {pluralize(albumTracks.length, 'song')} · {formatDuration(totalDuration)}
=======
          {pluralize(albumTracks.length, 'song')} \u00b7 {formatDuration(totalDuration)}
>>>>>>> e742c66095d16b7eb555c11e2231a3de1773584d
        </p>
        <div className="detail-header__actions">
          <button className="pill-button" onClick={() => void playQueue(ids, 0)}>
            <PlayIcon size={16} /> Play
          </button>
          <button
            className="pill-button pill-button--secondary"
            onClick={() => void playQueue([...ids].sort(() => Math.random() - 0.5), 0)}
          >
            <ShuffleIcon size={16} /> Shuffle
          </button>
        </div>
      </div>
      <TrackList tracks={albumTracks} showArtist={false} showIndex virtualize={false} />
    </div>
  );
}
