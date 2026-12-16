import { App } from '@capacitor/app';
import { HipoNative, isNativeApp } from './hipoNative';
import { usePlayerStore } from '@/stores/playerStore';
import { playerEngine } from '@/services/audio/player';

async function blobUrlToBase64(url: string): Promise<string | null> {
  try {
    const blob = await (await fetch(url)).blob();
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const result = reader.result as string;
        resolve(result.includes(',') ? result.split(',')[1] : null);
      };
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

/** Connects the player to Android's native media session so the lock
 * screen / notification shade show real controls, and wires the hardware
 * back button. Does nothing outside the installed Android app. */
export function startNativeIntegration(): void {
  if (!isNativeApp) return;

  // ---- lock screen / notification controls ----
  let lastTrackId: string | null = null;
  let lastPlaying = false;
  let lastPosition = 0;
  let sending = false;

  const push = async (withArtwork: boolean) => {
    if (sending) return;
    sending = true;
    try {
      const s = usePlayerStore.getState();
      const track = s.currentTrack;
      if (!track) {
        await HipoNative.stopSession();
        return;
      }
      const artwork = withArtwork && s.currentArtworkUrl ? await blobUrlToBase64(s.currentArtworkUrl) : null;
      await HipoNative.updateSession({
        title: track.title,
        artist: track.artist,
        album: track.album,
        artwork,
        keepArtwork: !withArtwork,
        durationMs: Math.round((s.duration || track.duration || 0) * 1000),
        positionMs: Math.round((s.position || 0) * 1000),
        playing: s.isPlaying,
        speed: s.playbackRate || 1,
      });
    } catch {
      /* best effort — playback must never depend on the notification */
    } finally {
      sending = false;
    }
  };

  usePlayerStore.subscribe((s) => {
    const trackChanged = s.currentTrack?.id !== lastTrackId;
    const playingChanged = s.isPlaying !== lastPlaying;
    // a jump in position that isn't normal playback progress == a seek
    const sought = Math.abs(s.position - lastPosition) > 2.5;
    lastPosition = s.position;
    if (trackChanged || playingChanged || (sought && s.currentTrack)) {
      const artworkReady = !!s.currentArtworkUrl || !s.currentTrack?.artworkId;
      if (trackChanged && !artworkReady) return; // wait: artwork URL arrives in the next store update
      lastTrackId = s.currentTrack?.id ?? null;
      lastPlaying = s.isPlaying;
      void push(trackChanged);
    }
  });

  // artwork can resolve after the track change; refresh once when it lands
  let lastArtworkUrl: string | null = null;
  usePlayerStore.subscribe((s) => {
    if (s.currentArtworkUrl && s.currentArtworkUrl !== lastArtworkUrl) {
      lastArtworkUrl = s.currentArtworkUrl;
      lastTrackId = s.currentTrack?.id ?? lastTrackId;
      void push(true);
    }
  });

  void HipoNative.addListener('mediaAction', ({ action, positionMs }) => {
    const store = usePlayerStore.getState();
    switch (action) {
      case 'play':
        playerEngine.play();
        break;
      case 'pause':
        playerEngine.pause();
        break;
      case 'next':
        void store.next();
        break;
      case 'previous':
        void store.previous();
        break;
      case 'seek':
        if (positionMs >= 0) playerEngine.seekTo(positionMs / 1000);
        break;
      case 'stop':
        store.stop();
        break;
    }
  });

  // ---- hardware back button: go back, otherwise send the app to background ----
  void App.addListener('backButton', ({ canGoBack }) => {
    if (canGoBack || window.history.length > 1 && window.location.hash !== '' && window.location.hash !== '#/') {
      window.history.back();
    } else {
      void App.minimizeApp();
    }
  });
}
