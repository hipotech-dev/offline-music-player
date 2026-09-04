import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { Sidebar } from '@/components/Sidebar';
import { BottomNavigation } from '@/components/BottomNavigation';
import { MiniPlayer } from '@/components/MiniPlayer';
import { NowPlaying } from '@/components/NowPlaying';
import { useViewportHeight } from '@/hooks/useViewportHeight';
import './AppShell.css';

export function AppShell() {
  const [nowPlayingOpen, setNowPlayingOpen] = useState(false);
  useViewportHeight();

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="app-shell__main">
        <div className="app-shell__content scroll-area">
          <Outlet />
        </div>
        {/* Mini player + nav are grouped in one dock so they always share
         * the same horizontal inset, the same gap, and a single safe-area
         * bottom pad — never two independently-drifting bottom-fixed bars. */}
        <div className="app-shell__dock">
          <MiniPlayer onOpen={() => setNowPlayingOpen(true)} />
          <BottomNavigation />
        </div>
      </div>
      <NowPlaying open={nowPlayingOpen} onClose={() => setNowPlayingOpen(false)} />
    </div>
  );
}
