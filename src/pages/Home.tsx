import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLibraryStore } from '@/stores/libraryStore';
import { AddMusicButton } from '@/components/AddMusicButton';
import { EmptyState } from '@/components/EmptyState';
import { HorizontalScroller, PlaylistCard, TrackCard } from '@/components/Cards';
import { TrackActionsMenu } from '@/components/TrackActionsMenu';
import { usePlayerStore } from '@/stores/playerStore';
import { UploadIcon, SearchIcon, SettingsIcon } from '@/components/icons';
import { greetingForNow } from '@/utils/format';
import { useState } from 'react';
import type { Track } from '@/types/models';
import './Home.css';

/** Horizontal, art-forward row of tracks — the same card shape as the
 * Albums/Playlists rows, used for Recently Played / Recently Added /
 * Favorites on Home so every section on this screen reads consistently
 * as "art card you can scroll", rather than mixing full-width rows in
 * with art-card rows. */
function TrackCardScroller({
  tracks,
  onOpenMenu,
}: {
  tracks: Track[];
  onOpenMenu: (t: Track, queueTrackIds: string[]) => void;
}) {
  const currentTrackId = usePlayerStore((s) => s.currentTrackId);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const playQueue = usePlayerStore((s) => s.playQueue);
  const trackIds = tracks.map((t) => t.id);

  return (
    <HorizontalScroller>
      {tracks.map((track, index) => (
        <TrackCard
          key={track.id}
          track={track}
          isActive={track.id === currentTrackId}
          isPlaying={isPlaying}
          onPlay={() => void playQueue(trackIds, index)}
          onOpenMenu={() => onOpenMenu(track, trackIds)}
        />
      ))}
    </HorizontalScroller>
  );
}

export function Home() {
  const navigate = useNavigate();
  const tracks = useLibraryStore((s) => s.tracks);
  const playlists = useLibraryStore((s) => s.playlists);
  const loaded = useLibraryStore((s) => s.loaded);
  const [menuTrack, setMenuTrack] = useState<Track | null>(null);
  const [menuQueueTrackIds, setMenuQueueTrackIds] = useState<string[]>([]);
  const openMenu = (t: Track, queueTrackIds: string[]) => {
    setMenuTrack(t);
    setMenuQueueTrackIds(queueTrackIds);
  };

  const recentlyPlayed = useMemo(
    () =>
      tracks
        .filter((t) => t.lastPlayedAt != null)
        .sort((a, b) => (b.lastPlayedAt ?? 0) - (a.lastPlayedAt ?? 0))
        .slice(0, 8),
    [tracks]
  );
  const recentlyAdded = useMemo(() => [...tracks].sort((a, b) => b.importedAt - a.importedAt).slice(0, 8), [tracks]);
  const favorites = useMemo(() => tracks.filter((t) => t.favorite).slice(0, 8), [tracks]);

  if (loaded && tracks.length === 0) {
    return (
      <div className="page home-empty">
        <button className="home-settings-button home-settings-button--floating" onClick={() => navigate('/settings')} aria-label="Settings">
          <SettingsIcon size={22} />
        </button>
        <EmptyState
          icon={<UploadIcon size={28} />}
          title="Your music lives here"
          description="Import music from your Files app and keep it available offline."
          action={<AddMusicButton />}
        />
      </div>
    );
  }

  return (
    <div className="page">
      <div className="brand-lockup">
        <img className="brand-lockup__mark" src="brand/hipo-mark.png" alt="" />
        <span className="brand-lockup__name font-display">
          Hipo <span>Music</span>
        </span>
      </div>
      <div className="home-header-row">
        <h1 className="page-title font-display">{greetingForNow()}</h1>
        <button className="home-settings-button" onClick={() => navigate('/settings')} aria-label="Settings">
          <SettingsIcon size={22} />
        </button>
      </div>
      <button className="home-search-trigger" onClick={() => navigate('/search')} aria-label="Search music">
        <SearchIcon size={18} className="text-tertiary" />
        <span className="text-tertiary">Search music...</span>
      </button>

      {recentlyPlayed.length > 0 && (
        <section className="section">
          <div className="section-heading">
            <h2 className="section-title font-display">Recently Played</h2>
            <button className="section-link" onClick={() => navigate('/recently-played')}>
              See all
            </button>
          </div>
          <TrackCardScroller tracks={recentlyPlayed} onOpenMenu={openMenu} />
        </section>
      )}

      {recentlyAdded.length > 0 && (
        <section className="section">
          <div className="section-heading">
            <h2 className="section-title font-display">Recently Added</h2>
            <button className="section-link" onClick={() => navigate('/library/songs')}>
              See all
            </button>
          </div>
          <TrackCardScroller tracks={recentlyAdded} onOpenMenu={openMenu} />
        </section>
      )}

      {favorites.length > 0 && (
        <section className="section">
          <div className="section-heading">
            <h2 className="section-title font-display">Favorites</h2>
            <button className="section-link" onClick={() => navigate('/favorites')}>
              See all
            </button>
          </div>
          <TrackCardScroller tracks={favorites} onOpenMenu={openMenu} />
        </section>
      )}

      {playlists.length > 0 && (
        <section className="section">
          <div className="section-heading">
            <h2 className="section-title font-display">Your Playlists</h2>
            <button className="section-link" onClick={() => navigate('/playlists')}>
              See all
            </button>
          </div>
          <HorizontalScroller>
            {playlists.map((p) => (
              <PlaylistCard key={p.id} playlist={p} />
            ))}
          </HorizontalScroller>
        </section>
      )}

      <TrackActionsMenu track={menuTrack} onClose={() => setMenuTrack(null)} queueTrackIds={menuQueueTrackIds} />
    </div>
  );
}
