import type { RepeatMode } from '@/types/models';
import { getAudioObjectUrl } from '@/services/storage/audioBlobStore';
import { generateShuffleOrder } from './shuffle';

export interface PlayerSnapshot {
  currentTrackId: string | null;
  isPlaying: boolean;
  isLoading: boolean;
  position: number;
  duration: number;
  queue: string[];
  queueIndex: number; // index into `queue`
  shuffleOrder: number[];
  shuffle: boolean;
  repeatMode: RepeatMode;
  volume: number;
  muted: boolean;
  playbackRate: number;
  error: { trackId: string; message: string } | null;
}

type Listener = (snapshot: PlayerSnapshot) => void;

const PLAY_THRESHOLD_MIN_SECONDS = 30;
const PLAY_THRESHOLD_MIN_RATIO = 0.5;

/**
 * Owns the single <audio> element used for playback and the in-memory queue
 * state. Kept separate from React so playback can't hiccup on a re-render,
 * and so there is exactly one audio element for the whole app (required for
 * iOS background audio + Media Session to behave consistently).
 */
export class PlayerEngine {
  private audio: HTMLAudioElement;
  private listeners = new Set<Listener>();
  private currentObjectUrl: string | null = null;
  private playCounted = false;
  private loadToken = 0;

  private state: PlayerSnapshot = {
    currentTrackId: null,
    isPlaying: false,
    isLoading: false,
    position: 0,
    duration: 0,
    queue: [],
    queueIndex: -1,
    shuffleOrder: [],
    shuffle: false,
    repeatMode: 'off',
    volume: 1,
    muted: false,
    playbackRate: 1,
    error: null,
  };

  onTrackEnded: ((trackId: string) => void) | null = null;
  onPlayCountable: ((trackId: string) => void) | null = null;
  onPositionTick: ((trackId: string, position: number) => void) | null = null;

  constructor() {
    this.audio = new Audio();
    this.audio.preload = 'auto';
    // iOS Safari's Now Playing widget (lock screen / control center) only
    // reliably keeps the Media Session — and its previous/next/play/pause
    // buttons — alive for an <audio> element that's actually attached to
    // the document. An element created with `new Audio()` but never
    // inserted into the DOM works for in-app playback, but iOS can drop or
    // never show the lock-screen transport controls for it, especially
    // once the tab is backgrounded. Keep it in the DOM (invisible) so the
    // OS treats it as a real, persistent playback session.
    this.audio.setAttribute('playsinline', 'true');
    this.audio.style.display = 'none';
    if (typeof document !== 'undefined' && document.body) {
      document.body.appendChild(this.audio);
    }
    this.bindAudioEvents();
  }

  private bindAudioEvents(): void {
    this.audio.addEventListener('play', () => this.patch({ isPlaying: true }));
    this.audio.addEventListener('pause', () => this.patch({ isPlaying: false }));
    this.audio.addEventListener('waiting', () => this.patch({ isLoading: true }));
    this.audio.addEventListener('canplay', () => this.patch({ isLoading: false }));
    this.audio.addEventListener('durationchange', () => {
      this.patch({ duration: Number.isFinite(this.audio.duration) ? this.audio.duration : 0 });
    });
    this.audio.addEventListener('timeupdate', () => {
      this.patch({ position: this.audio.currentTime });
      this.maybeCountPlay();
      if (this.state.currentTrackId) {
        this.onPositionTick?.(this.state.currentTrackId, this.audio.currentTime);
      }
    });
    this.audio.addEventListener('ended', () => {
      const id = this.state.currentTrackId;
      if (id) this.onTrackEnded?.(id);
    });
    this.audio.addEventListener('error', () => {
      const id = this.state.currentTrackId;
      const mediaError = this.audio.error;
      const message = describeMediaError(mediaError);
      this.patch({ error: id ? { trackId: id, message } : null, isLoading: false, isPlaying: false });
    });
  }

  private maybeCountPlay(): void {
    if (this.playCounted || !this.state.currentTrackId) return;
    const { currentTime, duration } = this.audio;
    const ratio = duration > 0 ? currentTime / duration : 0;
    if (currentTime >= PLAY_THRESHOLD_MIN_SECONDS || ratio >= PLAY_THRESHOLD_MIN_RATIO) {
      this.playCounted = true;
      this.onPlayCountable?.(this.state.currentTrackId);
    }
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => this.listeners.delete(listener);
  }

  getSnapshot(): PlayerSnapshot {
    return this.state;
  }

  private patch(partial: Partial<PlayerSnapshot>): void {
    this.state = { ...this.state, ...partial };
    for (const listener of this.listeners) listener(this.state);
  }

  /** Loads and (optionally) plays a track's audio without touching the
   * queue — queue navigation is handled by the store, which knows about
   * track ordering; this class only ever plays "the current track". */
  async loadTrack(trackId: string, startPosition = 0, autoplay = true): Promise<void> {
    const token = ++this.loadToken;
    this.playCounted = false;
    this.patch({ isLoading: true, error: null, currentTrackId: trackId, position: startPosition });

    const url = await getAudioObjectUrl(trackId);
    if (token !== this.loadToken) return; // a newer load superseded this one

    if (this.currentObjectUrl) URL.revokeObjectURL(this.currentObjectUrl);
    this.currentObjectUrl = url ?? null;

    if (!url) {
      this.patch({
        isLoading: false,
        error: { trackId, message: "Couldn't find this song's audio file." },
      });
      return;
    }

    this.audio.src = url;
    this.audio.currentTime = startPosition;
    this.audio.playbackRate = this.state.playbackRate;
    this.audio.volume = this.state.muted ? 0 : this.state.volume;

    if (autoplay) {
      try {
        await this.audio.play();
      } catch {
        // Autoplay can be blocked (e.g. no prior user gesture) — leave
        // paused rather than throwing; the UI will show a Play button.
      }
    }
  }

  play(): Promise<void> {
    return this.audio.play().catch(() => undefined);
  }

  pause(): void {
    this.audio.pause();
  }

  togglePlay(): void {
    if (this.audio.paused) void this.play();
    else this.pause();
  }

  seekTo(seconds: number): void {
    const clamped = Math.max(0, Math.min(seconds, this.state.duration || seconds));
    this.audio.currentTime = clamped;
    this.patch({ position: clamped });
  }

  seekBy(deltaSeconds: number): void {
    this.seekTo(this.audio.currentTime + deltaSeconds);
  }

  setVolume(volume: number): void {
    const clamped = Math.max(0, Math.min(1, volume));
    this.audio.volume = this.state.muted ? 0 : clamped;
    this.patch({ volume: clamped });
  }

  setMuted(muted: boolean): void {
    this.audio.volume = muted ? 0 : this.state.volume;
    this.patch({ muted });
  }

  setPlaybackRate(rate: number): void {
    this.audio.playbackRate = rate;
    this.patch({ playbackRate: rate });
  }

  setRepeatMode(mode: RepeatMode): void {
    this.patch({ repeatMode: mode });
  }

  setQueue(queue: string[], queueIndex: number, shuffle: boolean): void {
    const shuffleOrder = shuffle
      ? generateShuffleOrder(queue.length, queueIndex >= 0 ? queueIndex : undefined)
      : [];
    this.patch({ queue, queueIndex, shuffle, shuffleOrder });
  }

  setShuffle(shuffle: boolean): void {
    const shuffleOrder = shuffle
      ? generateShuffleOrder(this.state.queue.length, this.state.queueIndex)
      : [];
    this.patch({ shuffle, shuffleOrder });
  }

  restoreState(partial: Partial<PlayerSnapshot>): void {
    this.patch(partial);
  }

  clearError(): void {
    this.patch({ error: null });
  }

  destroy(): void {
    this.audio.pause();
    if (this.currentObjectUrl) URL.revokeObjectURL(this.currentObjectUrl);
    this.listeners.clear();
  }

  /** Stops playback entirely and clears the current track, so the mini
   * player (and lock-screen controls) disappear rather than just pausing. */
  stop(): void {
    this.loadToken++; // invalidate any in-flight loadTrack()
    this.audio.pause();
    this.audio.removeAttribute('src');
    this.audio.load();
    if (this.currentObjectUrl) {
      URL.revokeObjectURL(this.currentObjectUrl);
      this.currentObjectUrl = null;
    }
    this.patch({
      currentTrackId: null,
      isPlaying: false,
      isLoading: false,
      position: 0,
      duration: 0,
      queue: [],
      queueIndex: -1,
      shuffleOrder: [],
      error: null,
    });
  }
}

function describeMediaError(error: MediaError | null): string {
  if (!error) return "Couldn't play this song.";
  switch (error.code) {
    case MediaError.MEDIA_ERR_ABORTED:
      return 'Playback was interrupted.';
    case MediaError.MEDIA_ERR_NETWORK:
      return "Couldn't load this song.";
    case MediaError.MEDIA_ERR_DECODE:
      return 'This file appears to be corrupted.';
    case MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED:
      return "This song's format isn't supported by your browser.";
    default:
      return "Couldn't play this song.";
  }
}

export const playerEngine = new PlayerEngine();
