import { useMemo } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useLibraryStore } from '@/stores/libraryStore';
import { TrackList } from '@/components/TrackList';
import { ChevronLeftIcon } from '@/components/icons';
import './DetailPage.css';

export function GenreDetail() {
  const { genre = '' } = useParams<{ genre: string }>();
  const navigate = useNavigate();
  const tracks = useLibraryStore((s) => s.tracks);
  const decodedGenre = decodeURIComponent(genre);

  const genreTracks = useMemo(
    () => tracks.filter((t) => (t.genre || 'Unknown Genre') === decodedGenre),
    [tracks, decodedGenre]
  );

  return (
    <div className="page detail-page">
      <button className="back-button" onClick={() => navigate(-1)}>
        <ChevronLeftIcon size={18} /> Back
      </button>
      <h1 className="page-title font-display">{decodedGenre}</h1>
      <TrackList tracks={genreTracks} showArtist showAlbum virtualize={false} />
    </div>
  );
}
