import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { Sidebar } from '@/components/Sidebar';
import { BottomNavigation } from '@/components/BottomNavigation';
import { MiniPlayer } from '@/components/MiniPlayer';
import { NowPlaying } from '@/components/NowPlaying';
import './AppShell.css';

export function AppShell() {
  const [nowPlayingOpen, setNowPlayingOpen] = useState(false);

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="app-shell__main">
        <div className="app-shell__content scroll-area">
          <Outlet />
        </div>
        <MiniPlayer onOpen={() => setNowPlayingOpen(true)} />
        <BottomNavigation />
      </div>
      <NowPlaying open={nowPlayingOpen} onClose={() => setNowPlayingOpen(false)} />
    </div>
  );
}
