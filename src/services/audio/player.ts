import type { RepeatMode } from '@/types/models';
import { getAudioObjectUrl } from '@/services/storage/audioBlobStore';
import { getTrack } from '@/services/storage/library';
import { generateShuffleOrder } from './shuffle';
import { EQ_BANDS, FLAT_BANDS } from './equalizer';

export interface EqualizerState {
  enabled: boolean;
  preset: string;
  /** dB gain per band, same order as EQ_BANDS. */
  bands: number[];
}

export interface CrossfadeState {
  enabled: boolean;
  durationSeconds: number;
}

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
  equalizer: EqualizerState;
  crossfade: CrossfadeState;
}

type Listener = (snapshot: PlayerSnapshot) => void;

const PLAY_THRESHOLD_MIN_SECONDS = 30;
const PLAY_THRESHOLD_MIN_RATIO = 0.5;
const GAIN_RAMP_SECONDS = 0.05;

/** One of the two parallel playback chains. Two decks exist purely so a
 * second track can start playing (on the inactive deck) while the first is
 * still audible (on the active deck), which is what makes crossfading
 * possible — a single <audio> element can only ever play one src. */
interface Deck {
  audio: HTMLAudioElement;
  /** Null until this deck has been routed through the Web Audio graph
   * (see `connectDeckToGraph`) — plain playback never touches these. */
  source: MediaElementAudioSourceNode | null;
  gain: GainNode | null;
  objectUrl: string | null;
}

/**
 * Owns playback for the whole app: two <audio> elements ("decks"), plus the
 * in-memory queue state. Kept separate from React so playback can't hiccup
 * on a re-render, and so there is exactly one pair of audio elements for
 * the whole app (required for iOS background audio + Media Session to
 * behave consistently).
 *
 * By default a deck just plays its <audio> element directly — no Web Audio
 * involved. The Web Audio graph (AudioContext, EQ filter chain, deck gain
 * -> master gain -> speakers) only gets built the first time the equalizer
 * or crossfade is switched on (see `ensureAudioGraph`), because plain
 * <audio> playback is what mobile browsers actually keep alive when the
 * app is backgrounded; once an element is routed through an AudioContext,
 * background playback depends on that context staying resumed, which
 * Android/Chrome in particular can be aggressive about suspending. Building
 * it lazily also keeps this class safe to import in non-browser
 * environments (tests) where AudioContext doesn't exist at all.
 */
export class PlayerEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private eqFilters: BiquadFilterNode[] = [];
  private decks: [Deck, Deck] | null = null;
  private activeDeckIndex: 0 | 1 = 0;
  private resumeWatchdog: ReturnType<typeof setInterval> | null = null;

  private listeners = new Set<Listener>();
  private playCounted = false;
  private loadToken = 0;

  private crossfadeEnabled = false;
  private crossfadeDurationSeconds = 5;
  private crossfading = false;
  private crossfadeCleanupTimer: ReturnType<typeof setTimeout> | null = null;
  /** Drives the plain <audio>.volume-based crossfade blend (used whenever
   * the deck isn't already Web-Audio-connected — see `startCrossfade`).
   * setInterval-based, not requestAnimationFrame, so it keeps ticking
   * while the document is hidden. */
  private volumeFadeHandle: ReturnType<typeof setInterval> | null = null;

  /** Guards the document/window listeners in `installBackgroundResumeHandling`
   * so they're attached exactly once for the engine's whole lifetime, even
   * though the AudioContext itself gets torn down and rebuilt every time
   * `recoverAudioGraph` runs. */
  private resumeHandlersInstalled = false;

  /** Caps how often `recoverAudioGraph` is allowed to tear down and
   * rebuild the graph automatically (from the watchdog, visibilitychange,
   * focus, or a stale-context statechange — none of which are a genuine
   * user gesture some browsers require before honoring resume()). Without
   * this, a context that can never actually reach 'running' outside a
   * real tap gets rebuilt every ~2s for as long as playback is nominally
   * on, and each rebuild audibly re-splices the still-playing <audio>
   * element into a new graph. Resets to 0 whenever a context genuinely
   * reaches 'running' (see `ensureAudioGraph`), so a later, real
   * suspension (screen actually locked, etc.) still gets its own fresh
   * attempts. Once exhausted, the reliable fallback is a real user tap
   * (e.g. the lock-screen Play button), which already resumes correctly
   * via `play()`. */
  private recoveryAttempts = 0;
  private lastRecoveryAttempt = 0;
  private static readonly RECOVERY_COOLDOWN_MS = 4000;
  private static readonly MAX_AUTO_RECOVERY_ATTEMPTS = 3;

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
    equalizer: { enabled: false, preset: 'flat', bands: FLAT_BANDS },
    crossfade: { enabled: false, durationSeconds: 5 },
  };

  onTrackEnded: ((trackId: string) => void) | null = null;
  onPlayCountable: ((trackId: string) => void) | null = null;
  onPositionTick: ((trackId: string, position: number) => void) | null = null;
  /** Asks the store which track (and queue index) would play next, using
   * the same shuffle/repeat rules as the "Next" button — without this the
   * engine has no idea what "next" means, since queue navigation logic
   * lives in the store, not here. Returns null if nothing should follow
   * (end of queue with repeat off, empty queue, etc). */
  getNextTrackForCrossfade: (() => { trackId: string; queueIndex: number } | null) | null = null;
  /** Fired once a crossfade has committed to the next track (audio is
   * already playing on the other deck) so the store can update its queue
   * bookkeeping and track metadata without re-triggering a load. */
  onCrossfadeAdvance: ((trackId: string, queueIndex: number, fromTrackId: string | null) => void) | null = null;

  private get activeDeck(): Deck {
    this.ensureDecks();
    return this.decks![this.activeDeckIndex];
  }

  private get inactiveDeck(): Deck {
    this.ensureDecks();
    return this.decks![this.activeDeckIndex === 0 ? 1 : 0];
  }

  /** Builds the two <audio> decks, once, WITHOUT touching Web Audio. This
   * is deliberately the cheap, always-safe path: plain <audio> elements
   * playing directly to the OS are what Android/Chrome and iOS/Safari
   * actually keep alive in the background (via the Media Session api),
   * so ordinary playback (no equalizer, no crossfade — the vast majority
   * of listening) never goes anywhere near an AudioContext at all. */
  private ensureDecks(): void {
    if (this.decks) return;
    if (typeof document === 'undefined') return;
    this.configureAudioSession();
    this.decks = [this.buildDeckElement(), this.buildDeckElement()];
  }

  /** Declares this page as a background-audio-playback app via WebKit's
   * AudioSession API (`navigator.audioSession`, Safari/iOS 16.4+; no-op
   * everywhere else — feature-detected). Without this, Safari's default
   * session type does not reliably keep an AudioContext's audio-rendering
   * thread alive once the app is backgrounded — plain <audio> elements
   * still get native OS media-playback treatment either way (which is why
   * ordinary playback and crossfade-only mode, which never permanently
   * routes a deck through Web Audio, already survive backgrounding), but
   * anything routed through Web Audio (the equalizer, always; crossfade,
   * only mid-transition) is held to WebKit's stricter Web-Audio
   * background policy unless the page opts in here. This has to be set
   * before/soon after the first deck exists, not gated behind the
   * equalizer being switched on, since flipping the session type after
   * the context is already suspended in the background can't retroactively
   * fix that session. Idempotent and safe to call repeatedly. */
  private static audioSessionConfigured = false;
  private configureAudioSession(): void {
    if (PlayerEngine.audioSessionConfigured) return;
    if (typeof navigator === 'undefined') return;
    const audioSession = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
    if (!audioSession) return; // Unsupported (non-WebKit, or older Safari) — nothing to do.
    try {
      audioSession.type = 'playback';
      PlayerEngine.audioSessionConfigured = true;
    } catch {
      // Some WebKit versions can throw for values/timing they don't like —
      // safe to ignore; playback still works, just without this hint.
    }
  }

  /** Builds the AudioContext + EQ/gain graph and routes both decks through
   * it, once. Only called when the equalizer or crossfade is actually
   * switched on (see `setEqualizerEnabled` / `setCrossfadeEnabled`) —
   * both features fundamentally require Web Audio (per-band filters,
   * blending two decks), and that comes at a real cost: mobile browsers
   * (Android Chrome in particular) can suspend an AudioContext as soon as
   * the app is backgrounded, in a way plain <audio> playback is not
   * subject to. Keeping the graph opt-in means that cost is only paid by
   * people who use those features, instead of by every listener. Safe to
   * call repeatedly — no-ops once built. */
  private ensureAudioGraph(): void {
    if (this.ctx) return;
    if (typeof window === 'undefined') return;
    const AudioContextCtor =
      window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextCtor) return;

    this.ensureDecks();

    const ctx = new AudioContextCtor();
    this.ctx = ctx;
    // Some browsers (notably installed PWAs and some Android WebViews)
    // can leave a freshly-created context in the 'suspended' state even
    // when construction happens synchronously inside a real user gesture
    // (e.g. tapping the crossfade/equalizer toggle). Without this, the
    // background watchdog below sees "suspended + isPlaying" as true from
    // the very start and repeatedly tears the graph down and rebuilds it
    // (see recoverAudioGraph) — reconnecting the still-playing <audio>
    // element to a new graph every couple of seconds, which is what
    // produces a recurring warble/glitch instead of a one-time recovery.
    // On success this also resets the recovery-attempt counter below.
    void ctx
      .resume()
      .then(() => {
        if (ctx === this.ctx) this.recoveryAttempts = 0;
      })
      .catch(() => {});

    const masterGain = ctx.createGain();
    masterGain.gain.value = this.state.muted ? 0 : this.state.volume;
    masterGain.connect(ctx.destination);
    this.masterGain = masterGain;

    this.eqFilters = EQ_BANDS.map((band) => {
      const filter = ctx.createBiquadFilter();
      filter.type = band.type;
      filter.frequency.value = band.frequency;
      if (band.type === 'peaking') filter.Q.value = band.q ?? 1;
      filter.gain.value = 0;
      return filter;
    });
    for (let i = 0; i < this.eqFilters.length - 1; i++) {
      this.eqFilters[i].connect(this.eqFilters[i + 1]);
    }
    const lastFilter = this.eqFilters[this.eqFilters.length - 1];
    lastFilter?.connect(masterGain);

    // Deliberately NOT connecting either deck here. `createMediaElementSource`
    // capture is permanent (a Web Audio API constraint, not a choice) — once
    // a deck is routed through this graph, its output depends on the
    // AudioContext staying resumed for good, with no way back to the plain,
    // background-reliable <audio> path. Building the graph (this method) is
    // cheap and side-effect-free for decks, so callers connect only the
    // deck(s) they actually need right now: `setEqualizerEnabled` connects
    // both immediately (EQ has to filter continuously), while crossfade
    // connects a deck only at the moment a transition actually begins (see
    // `startCrossfade`) — see that method's comment for why this is the fix
    // for crossfade silencing background playback.

    // Re-apply whatever equalizer state was set before the graph existed
    // (e.g. restored from settings at app init, before any track played).
    this.applyBandGains(this.state.equalizer.enabled ? this.state.equalizer.bands : FLAT_BANDS);

    // Recover (not just resume) if the browser suspends this exact
    // context — see `recoverAudioGraph` for why a plain resume() isn't
    // enough. Bound to this specific ctx instance and guarded against
    // firing after a newer context has replaced it, so a stale listener
    // from a since-closed context can't double-recover.
    ctx.addEventListener('statechange', () => {
      if (ctx !== this.ctx) return;
      if (ctx.state === 'suspended' && this.state.isPlaying) this.recoverAudioGraph();
    });

    this.installBackgroundResumeHandling();
  }

  /** A suspended AudioContext that gets `resume()`d after sitting idle in
   * the background for a while doesn't reliably come back clean on mobile:
   * Chrome in particular can leave the media-element decode pipeline out
   * of sync with the context's clock, which is what produces the "stuck
   * buffering" feeling and the audible pitch/speed glitch right after
   * returning to the app — the context reports "running" again but the
   * audio graph feeding it is catching up rather than playing normally.
   *
   * Tearing the context down and building a fresh one — reusing the same
   * <audio> elements, which keep their `currentTime` the whole time this
   * happens — is the reliable recovery: the new context starts with a
   * clean pipeline instead of one that has to recover from a stall. This
   * is only reachable once a graph exists at all (equalizer/crossfade on);
   * plain playback never has a context to lose in the first place. */
  private recoverAudioGraph(): void {
    if (!this.ctx || !this.decks) return;
    // If neither deck is actually routed through this context (e.g.
    // crossfade is enabled but no transition has happened yet this
    // session), there's nothing for a suspended context to be blocking —
    // both decks are still playing natively. Skip the rebuild (and the
    // `play()` retry below) entirely rather than doing pointless work,
    // or worse, disturbing a deck that was never at risk.
    if (!this.decks.some((deck) => deck.source)) return;

    const now = Date.now();
    if (now - this.lastRecoveryAttempt < PlayerEngine.RECOVERY_COOLDOWN_MS) return;
    if (this.recoveryAttempts >= PlayerEngine.MAX_AUTO_RECOVERY_ATTEMPTS) return;
    this.lastRecoveryAttempt = now;
    this.recoveryAttempts += 1;

    const wasPlaying = this.state.isPlaying;
    this.cancelCrossfade();

    const staleCtx = this.ctx;
    this.ctx = null;
    this.masterGain = null;
    this.eqFilters = [];
    for (const deck of this.decks) {
      deck.source = null;
      deck.gain = null;
    }
    void staleCtx.close().catch(() => {});

    this.ensureAudioGraph();
    // Only the equalizer needs a deck reconnected proactively here — it
    // filters continuously, not just at a transition. Any in-flight
    // crossfade was just aborted by `cancelCrossfade()` above, and a
    // crossfade that hasn't started yet will connect the deck(s) it needs
    // itself, right when it actually begins (see `startCrossfade`).
    if (this.state.equalizer.enabled) {
      for (const deck of this.decks) this.connectDeckToGraph(deck);
    }
    if (wasPlaying) void this.play();
  }

  /** Routing playback through a Web Audio graph (required for the
   * equalizer and crossfade — a single <audio> element has no per-band
   * filters and can't blend two tracks) has a real cost on mobile: the OS
   * can suspend the AudioContext the moment the screen locks or the app
   * is backgrounded, which goes silent even though the underlying
   * <audio> element's own `paused`/`currentTime` keep advancing as if
   * nothing happened.
   *
   * This can't guarantee true uninterrupted lock-screen audio — that's
   * ultimately a platform policy no page-level JS can override — but
   * reacting on every signal available (the context's own state change,
   * coming back into view, regaining focus, and a periodic poll as a
   * fallback) and *rebuilding* rather than merely resuming (see
   * `recoverAudioGraph`) gives playback the best realistic chance of
   * picking back up cleanly instead of staying silently stuck.
   *
   * Installed exactly once for the engine's lifetime (guarded by
   * `resumeHandlersInstalled`) — the AudioContext itself gets replaced on
   * every recovery, but these document/window listeners shouldn't be. */
  private installBackgroundResumeHandling(): void {
    if (this.resumeHandlersInstalled) return;
    if (typeof document === 'undefined') return;
    this.resumeHandlersInstalled = true;

    const recoverIfNeeded = () => {
      if (this.ctx && this.ctx.state === 'suspended' && this.state.isPlaying) {
        this.recoverAudioGraph();
      }
    };

    document.addEventListener('visibilitychange', recoverIfNeeded);
    // Covers the bfcache-restore case (Safari can serve the page back from
    // its back-forward cache without a fresh visibilitychange firing).
    window.addEventListener('pageshow', recoverIfNeeded);
    window.addEventListener('focus', recoverIfNeeded);

    // Belt-and-suspenders: some WebKit versions suspend the context a beat
    // after the visibilitychange event fires, so a single reactive check
    // can lose the race. Polling is cheap (a no-op when the context is
    // already running) and means playback self-heals within ~2s even if
    // every event-driven check missed.
    this.resumeWatchdog = setInterval(recoverIfNeeded, 2000);
  }

  private buildDeckElement(): Deck {
    const audio = new Audio();
    audio.preload = 'auto';
    // Same reasoning as before: keep the element in the DOM (invisible) so
    // iOS treats it as a real, persistent playback session for lock-screen
    // controls, rather than something it can drop once backgrounded.
    audio.setAttribute('playsinline', 'true');
    audio.style.display = 'none';
    this.applyPreservesPitch(audio);
    if (typeof document !== 'undefined' && document.body) {
      document.body.appendChild(audio);
    }
    // Plain-mode volume: no Web Audio graph exists yet, so the element's
    // own `volume` is the only knob. `applyMasterGain` keeps this in sync
    // going forward; this just seeds the correct starting value.
    audio.volume = this.state.muted ? 0 : this.state.volume;

    const deck: Deck = { audio, source: null, gain: null, objectUrl: null };
    this.bindDeckEvents(deck);
    return deck;
  }

  /** Explicit, not left to the browser default: playback speed is a
   * "speed" control (0.5x-2x), not a DJ-style pitch-bend, so changing it
   * should never make the track sound like it's playing at the wrong
   * pitch. Most engines default this to true, but not consistently across
   * WebKit versions — and, importantly, calling `<audio>.load()` resets a
   * media element back to its initial state, which can silently drop this
   * back to the browser default. Every `.load()` call in this file is
   * followed by a call to this, for exactly that reason — without it, the
   * pitch-preservation setting made at deck creation only lasts until the
   * first crossfade or stop() quietly reset it, which is what was
   * actually causing the audible pitch shift. */
  private applyPreservesPitch(audio: HTMLAudioElement): void {
    (audio as HTMLAudioElement & { preservesPitch?: boolean }).preservesPitch = true;
    (audio as HTMLAudioElement & { mozPreservesPitch?: boolean }).mozPreservesPitch = true;
    (audio as HTMLAudioElement & { webkitPreservesPitch?: boolean }).webkitPreservesPitch = true;
  }

  /** Wires a deck's <audio> element into the Web Audio graph (EQ filters +
   * master gain), if it isn't already. Once a media element has been
   * captured by `createMediaElementSource` it can never go back to playing
   * directly — that's a Web Audio API constraint, not a choice here — so
   * from this point on this deck's output depends on the AudioContext
   * staying alive. That's the trade a listener makes by turning on the
   * equalizer or crossfade, not something plain playback ever pays. */
  private connectDeckToGraph(deck: Deck): void {
    if (deck.source) return;
    const source = this.ctx!.createMediaElementSource(deck.audio);
    const gain = this.ctx!.createGain();
    gain.gain.value = 1;
    source.connect(gain);
    const firstFilter = this.eqFilters[0];
    if (firstFilter) gain.connect(firstFilter);
    else gain.connect(this.masterGain!);
    deck.source = source;
    deck.gain = gain;
    // Volume moves to the graph now — the element itself should pass
    // everything through at full scale.
    deck.audio.volume = 1;
  }

  private deckIndex(deck: Deck): 0 | 1 {
    return this.decks![0] === deck ? 0 : 1;
  }

  private bindDeckEvents(deck: Deck): void {
    const isActive = () => this.decks !== null && this.decks[this.activeDeckIndex] === deck;

    deck.audio.addEventListener('play', () => {
      if (isActive()) this.patch({ isPlaying: true });
    });
    deck.audio.addEventListener('pause', () => {
      if (isActive()) this.patch({ isPlaying: false });
    });
    deck.audio.addEventListener('waiting', () => {
      if (isActive()) this.patch({ isLoading: true });
    });
    deck.audio.addEventListener('canplay', () => {
      if (isActive()) this.patch({ isLoading: false });
    });
    deck.audio.addEventListener('durationchange', () => {
      if (isActive()) this.patch({ duration: Number.isFinite(deck.audio.duration) ? deck.audio.duration : 0 });
    });
    deck.audio.addEventListener('timeupdate', () => {
      if (!isActive()) return;
      this.patch({ position: deck.audio.currentTime });
      this.maybeCountPlay(deck);
      if (this.state.currentTrackId) {
        this.onPositionTick?.(this.state.currentTrackId, deck.audio.currentTime);
      }
      this.maybeStartCrossfade(deck);
    });
    deck.audio.addEventListener('ended', () => {
      // A crossfade already in flight handles its own transition; a stray
      // 'ended' from the deck that's fading out (which may fire right
      // around when the swap happens) shouldn't also trigger the normal
      // end-of-track path.
      if (this.crossfading) return;
      if (!isActive()) return;
      const id = this.state.currentTrackId;
      if (id) this.onTrackEnded?.(id);
    });
    deck.audio.addEventListener('error', () => {
      if (!isActive()) return;
      const id = this.state.currentTrackId;
      const message = describeMediaError(deck.audio.error);
      this.patch({ error: id ? { trackId: id, message } : null, isLoading: false, isPlaying: false });
    });
  }

  private maybeCountPlay(deck: Deck): void {
    if (this.playCounted || !this.state.currentTrackId) return;
    const { currentTime, duration } = deck.audio;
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
   * track ordering; this class only ever plays "the current track". Always
   * loads onto the currently active deck and cancels any crossfade in
   * progress, since a direct load (tap a song, hit next/previous) should
   * take over immediately rather than blend. */
  async loadTrack(trackId: string, startPosition = 0, autoplay = true): Promise<void> {
    this.ensureDecks();
    this.cancelCrossfade();

    const token = ++this.loadToken;
    this.playCounted = false;
    this.patch({ isLoading: true, error: null, currentTrackId: trackId, position: startPosition });

    // Look up the track's canonical MIME type so we can correct a stored
    // Blob whose own `.type` came back blank (see getAudioObjectUrl) —
    // without this, valid audio can fail to play with a false "format not
    // supported" error purely because of a missing Content-Type.
    const track = await getTrack(trackId);
    if (token !== this.loadToken) return;
    const url = await getAudioObjectUrl(trackId, track?.mimeType);
    if (token !== this.loadToken) return; // a newer load superseded this one

    const deck = this.activeDeck;
    if (deck.objectUrl) URL.revokeObjectURL(deck.objectUrl);
    deck.objectUrl = url ?? null;

    if (!url) {
      this.patch({
        isLoading: false,
        error: { trackId, message: "Couldn't find this song's audio file." },
      });
      return;
    }

    deck.audio.src = url;
    deck.audio.currentTime = startPosition;
    deck.audio.playbackRate = this.state.playbackRate;
    if (this.ctx && deck.gain) {
      deck.gain.gain.cancelScheduledValues(this.ctx.currentTime);
      deck.gain.gain.setValueAtTime(1, this.ctx.currentTime);
    }
    this.applyMasterGain(this.state.muted ? 0 : this.state.volume, true);

    if (autoplay) {
      try {
        if (this.ctx) await this.ctx.resume();
        await deck.audio.play();
      } catch {
        // Autoplay can be blocked (e.g. no prior user gesture) — leave
        // paused rather than throwing; the UI will show a Play button.
      }
    }
  }

  async play(): Promise<void> {
    this.ensureDecks();
    // A direct play() call (tap the Play button, hit lock-screen Play,
    // etc.) is a genuine user gesture, so it's the most reliable place to
    // actually resume a stuck context — reset the auto-recovery budget
    // here too, not just on a successful resume from ensureAudioGraph,
    // so a manual tap isn't left capped by an earlier exhausted silent
    // retry attempt.
    //
    // Critically, this MUST be awaited before calling audio.play() below
    // (same pattern as loadTrack() and startCrossfade()) — not fired off
    // in the background. Once a deck is routed through the Web Audio
    // graph (equalizer on, or after a crossfade has happened), the
    // <audio> element itself will happily start advancing currentTime
    // the instant .play() is called, completely independent of whether
    // the AudioContext feeding it is actually running. If resume()
    // hadn't finished yet — which was common on the lock-screen Play
    // button, since ctx.resume() there was previously not awaited at
    // all — the element would visibly "play" (progress bar/countdown
    // ticking) while the graph stayed suspended, producing no sound
    // until the *next* interaction happened to catch the context caught
    // up. Awaiting here means play() never resolves into that silent
    // state: either the graph is confirmed running before audio starts,
    // or (if resume is blocked/rejected) we still fall through and
    // attempt plain playback rather than doing nothing.
    if (this.ctx) {
      const ctx = this.ctx;
      try {
        await ctx.resume();
        if (ctx === this.ctx) this.recoveryAttempts = 0;
      } catch {
        // Resume can be rejected/blocked by the platform — still attempt
        // audio.play() below rather than leaving playback stuck.
      }
    }
    return this.activeDeck.audio.play().catch(() => undefined);
  }

  pause(): void {
    this.activeDeck.audio.pause();
    // If a crossfade is mid-flight, the deck fading in is also "live" —
    // pause it too so resuming later doesn't leave two tracks overlapping.
    if (this.crossfading) this.inactiveDeck.audio.pause();
  }

  togglePlay(): void {
    if (this.activeDeck.audio.paused) void this.play();
    else this.pause();
  }

  seekTo(seconds: number): void {
    if (this.crossfading) this.cancelCrossfade();
    const clamped = Math.max(0, Math.min(seconds, this.state.duration || seconds));
    this.activeDeck.audio.currentTime = clamped;
    this.patch({ position: clamped });
  }

  seekBy(deltaSeconds: number): void {
    this.seekTo(this.activeDeck.audio.currentTime + deltaSeconds);
  }

  setVolume(volume: number): void {
    const clamped = Math.max(0, Math.min(1, volume));
    this.applyMasterGain(this.state.muted ? 0 : clamped);
    this.patch({ volume: clamped });
  }

  setMuted(muted: boolean): void {
    this.applyMasterGain(muted ? 0 : this.state.volume);
    this.patch({ muted });
  }

  private applyMasterGain(value: number, instant = false): void {
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      if (instant) {
        this.masterGain.gain.setValueAtTime(value, now);
      } else {
        this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
        this.masterGain.gain.linearRampToValueAtTime(value, now + GAIN_RAMP_SECONDS);
      }
    }
    // A graph existing doesn't mean every deck is routed through it —
    // crossfade only connects a deck at the moment a transition begins
    // (see `startCrossfade`), so a deck that hasn't been connected yet
    // still takes its volume directly on the <audio> element, same as
    // plain playback. (Once connected, `connectDeckToGraph` pins the
    // element's own volume to 1 and the master gain node takes over, so
    // this is a no-op for those decks.)
    if (this.decks) {
      for (const deck of this.decks) {
        if (!deck.source) deck.audio.volume = value;
      }
    }
  }

  setPlaybackRate(rate: number): void {
    // Applied to both decks (not just the active one) so a mid-crossfade
    // rate change doesn't leave the incoming track at a different speed.
    if (this.decks) {
      for (const deck of this.decks) deck.audio.playbackRate = rate;
    }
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

  // --- Equalizer -----------------------------------------------------

  setEqualizerEnabled(enabled: boolean): void {
    if (enabled) {
      this.ensureAudioGraph();
      // Unlike crossfade, EQ has to filter continuously, so both decks
      // need to be connected up front, not just at a transition.
      if (this.decks) for (const deck of this.decks) this.connectDeckToGraph(deck);
    }
    this.applyBandGains(enabled ? this.state.equalizer.bands : FLAT_BANDS);
    this.patch({ equalizer: { ...this.state.equalizer, enabled } });
  }

  /** Replaces all band gains at once (e.g. applying a preset). */
  setEqualizerBands(bands: number[], preset: string): void {
    const next = { ...this.state.equalizer, bands, preset };
    if (next.enabled) {
      this.ensureAudioGraph();
      if (this.decks) for (const deck of this.decks) this.connectDeckToGraph(deck);
      this.applyBandGains(bands);
    }
    this.patch({ equalizer: next });
  }

  /** Nudges a single band; flips the active preset to whatever the caller
   * passes (the store passes 'custom' once a slider is dragged by hand). */
  setEqualizerBand(index: number, gainDb: number, preset: string): void {
    const bands = this.state.equalizer.bands.slice();
    bands[index] = gainDb;
    this.setEqualizerBands(bands, preset);
  }

  private applyBandGains(gains: number[]): void {
    if (!this.ctx || this.eqFilters.length === 0) return;
    const now = this.ctx.currentTime;
    this.eqFilters.forEach((filter, i) => {
      const g = gains[i] ?? 0;
      filter.gain.cancelScheduledValues(now);
      filter.gain.setValueAtTime(filter.gain.value, now);
      filter.gain.linearRampToValueAtTime(g, now + GAIN_RAMP_SECONDS);
    });
  }

  // --- Crossfade -------------------------------------------------------

  setCrossfadeEnabled(enabled: boolean): void {
    this.crossfadeEnabled = enabled;
    // No `ensureAudioGraph()` call here anymore: crossfade no longer needs
    // the Web Audio graph for its own sake (see `startCrossfade`). If the
    // equalizer is also on, the graph already exists and both decks are
    // already connected via `setEqualizerEnabled`; if not, plain <audio>
    // volume automation handles the blend and never touches an
    // AudioContext at all.
    this.patch({ crossfade: { ...this.state.crossfade, enabled } });
  }

  setCrossfadeDuration(seconds: number): void {
    const clamped = Math.max(0, Math.min(12, seconds));
    this.crossfadeDurationSeconds = clamped;
    this.patch({ crossfade: { ...this.state.crossfade, durationSeconds: clamped } });
  }

  /** Whether it's safe to *start* a crossfade transition right now.
   * Two independent things can make it unsafe:
   *  - the deck is already graph-connected (equalizer on) and the
   *    AudioContext is backgrounded/suspended — Web Audio gain automation
   *    on a suspended context can't be trusted to produce audible output;
   *  - the page is hidden at all, regardless of Web Audio. Starting a
   *    crossfade always means calling `.play()` on the *other* deck's
   *    `<audio>` element — one that, unlike the deck already playing,
   *    has no established playback session for this backgrounding cycle.
   *    Mobile browsers generally only keep an already-playing element
   *    going once the page is hidden; a fresh `.play()` on a different
   *    element from a hidden page can silently produce no audible output
   *    even though `currentTime` keeps advancing (nothing gates
   *    `timeupdate` on actual audio routing) — the "countdown keeps
   *    going, no sound" symptom. This applies whether or not Web Audio
   *    is involved, so it's checked unconditionally in
   *    `maybeStartCrossfade`, not just for the graph-connected case.
   * When unsafe, the caller falls back to letting the current track
   * finish out and advance via the normal `ended` path instead, exactly
   * like non-crossfade playback already does in the background. */
  private crossfadeSafeToAttempt(): boolean {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return false;
    if (this.ctx && this.ctx.state === 'suspended') return false;
    return true;
  }

  private maybeStartCrossfade(deck: Deck): void {
    if (!this.crossfadeEnabled || this.crossfadeDurationSeconds <= 0) return;
    if (this.crossfading) return;
    if (this.state.repeatMode === 'one') return; // looping the same track — let it restart cleanly instead
    // Starting a crossfade means playing a *second*, not-yet-playing
    // <audio> element, which mobile browsers won't reliably do from a
    // hidden page — regardless of whether Web Audio is involved (see
    // `crossfadeSafeToAttempt`). Skip the transition and let the track
    // finish out normally instead of risking a silent "next" track.
    if (!this.crossfadeSafeToAttempt()) return;
    const { currentTime, duration } = deck.audio;
    if (!Number.isFinite(duration) || duration <= 0) return;
    const remaining = duration - currentTime;
    if (remaining > this.crossfadeDurationSeconds || remaining <= 0.05) return;

    const next = this.getNextTrackForCrossfade?.();
    if (!next) return;
    void this.startCrossfade(next.trackId, next.queueIndex);
  }

  private async startCrossfade(nextTrackId: string, nextQueueIndex: number): Promise<void> {
    if (this.crossfading || !this.decks) return;
    this.crossfading = true;

    const fromDeckIndex = this.activeDeckIndex;
    const fromDeck = this.decks[fromDeckIndex];
    const fromTrackId = this.state.currentTrackId;
    const toDeck = this.decks[fromDeckIndex === 0 ? 1 : 0];

    // Only true when the equalizer has already routed this deck through
    // the Web Audio graph — crossfade itself never connects a deck to it.
    // That's the actual fix for backgrounded playback going silent: the
    // currently playing deck stays on the plain, native <audio> path
    // (background-reliable, just like ordinary non-crossfade playback)
    // instead of being permanently captured into an AudioContext the
    // moment crossfade is merely turned on.
    const useGraph = !!fromDeck.source;

    const track = await getTrack(nextTrackId);
    if (!this.crossfading) return; // cancelled while awaiting the track record
    const url = await getAudioObjectUrl(nextTrackId, track?.mimeType);
    if (!url || !this.crossfading) {
      // File missing, or something (seek/skip/pause) cancelled the
      // crossfade while we were awaiting the blob — let the current track
      // finish out normally rather than force a jump.
      this.crossfading = false;
      return;
    }

    if (toDeck.objectUrl) URL.revokeObjectURL(toDeck.objectUrl);
    toDeck.objectUrl = url;
    toDeck.audio.src = url;
    toDeck.audio.currentTime = 0;
    toDeck.audio.playbackRate = this.state.playbackRate;

    if (useGraph && this.ctx && toDeck.gain) {
      const now0 = this.ctx.currentTime;
      toDeck.gain.gain.cancelScheduledValues(now0);
      toDeck.gain.gain.setValueAtTime(0, now0);
    } else {
      toDeck.audio.volume = 0;
    }

    try {
      if (useGraph && this.ctx) await this.ctx.resume();
      await toDeck.audio.play();
    } catch {
      this.crossfading = false;
      return; // couldn't start the next track early — it'll just end normally
    }

    if (!this.crossfading) {
      // Cancelled while awaiting play() (e.g. user hit pause/seek/skip).
      toDeck.audio.pause();
      return;
    }

    const dur = this.crossfadeDurationSeconds;

    if (useGraph && this.ctx && fromDeck.gain && toDeck.gain) {
      const now = this.ctx.currentTime;
      fromDeck.gain.gain.cancelScheduledValues(now);
      fromDeck.gain.gain.setValueAtTime(fromDeck.gain.gain.value, now);
      fromDeck.gain.gain.linearRampToValueAtTime(0, now + dur);
      toDeck.gain.gain.cancelScheduledValues(now);
      toDeck.gain.gain.setValueAtTime(0, now);
      toDeck.gain.gain.linearRampToValueAtTime(1, now + dur);
    } else {
      // Plain <audio>.volume fade, driven by setInterval rather than
      // requestAnimationFrame specifically because rAF callbacks are
      // paused by the browser while the document is hidden — a
      // backgrounded fade would simply never progress. setInterval still
      // fires (if throttled) in the background, so the worst case is a
      // less-smooth fade, never a stuck one. Continuity of *sound* here
      // never depends on this timer: both decks are already playing at
      // this point, this loop only ever adjusts their relative volume.
      this.runVolumeFade(fromDeck, toDeck, dur);
    }

    this.activeDeckIndex = this.deckIndex(toDeck);
    this.playCounted = false;
    this.patch({
      currentTrackId: nextTrackId,
      isPlaying: true,
      isLoading: false,
      position: 0,
      duration: Number.isFinite(toDeck.audio.duration) ? toDeck.audio.duration : 0,
    });
    this.onCrossfadeAdvance?.(nextTrackId, nextQueueIndex, fromTrackId);

    if (this.crossfadeCleanupTimer) clearTimeout(this.crossfadeCleanupTimer);
    this.crossfadeCleanupTimer = setTimeout(() => {
      fromDeck.audio.pause();
      fromDeck.audio.currentTime = 0;
      fromDeck.audio.removeAttribute('src');
      fromDeck.audio.load();
      this.applyPreservesPitch(fromDeck.audio);
      if (fromDeck.objectUrl) {
        URL.revokeObjectURL(fromDeck.objectUrl);
        fromDeck.objectUrl = null;
      }
      if (useGraph && this.ctx && fromDeck.gain) {
        fromDeck.gain.gain.setValueAtTime(1, this.ctx.currentTime); // reset for its next use
      } else {
        fromDeck.audio.volume = this.state.muted ? 0 : this.state.volume;
      }
      this.crossfading = false;
      this.crossfadeCleanupTimer = null;
    }, dur * 1000 + 150);
  }

  /** Runs the plain (non-Web-Audio) crossfade blend: ramps `fromDeck`'s
   * volume down to 0 and `toDeck`'s up to the live target volume over
   * `durationSeconds`, recomputing both from elapsed wall-clock time on
   * every tick (rather than fixed increments) so a delayed/throttled tick
   * jumps straight to the correct value instead of dragging the fade out.
   * Reads `this.state.volume`/`muted` fresh each tick so a volume change
   * mid-fade is respected instead of being overwritten by a stale target. */
  private runVolumeFade(fromDeck: Deck, toDeck: Deck, durationSeconds: number): void {
    if (this.volumeFadeHandle !== null) {
      clearInterval(this.volumeFadeHandle);
      this.volumeFadeHandle = null;
    }
    const start = Date.now();
    const TICK_MS = 100;
    const tick = () => {
      if (!this.crossfading) {
        if (this.volumeFadeHandle !== null) {
          clearInterval(this.volumeFadeHandle);
          this.volumeFadeHandle = null;
        }
        return;
      }
      const elapsed = (Date.now() - start) / 1000;
      const t = durationSeconds > 0 ? Math.min(1, elapsed / durationSeconds) : 1;
      const target = this.state.muted ? 0 : this.state.volume;
      fromDeck.audio.volume = Math.max(0, Math.min(1, target * (1 - t)));
      toDeck.audio.volume = Math.max(0, Math.min(1, target * t));
      if (t >= 1 && this.volumeFadeHandle !== null) {
        clearInterval(this.volumeFadeHandle);
        this.volumeFadeHandle = null;
      }
    };
    tick(); // set t=0 values immediately rather than waiting for the first interval tick
    this.volumeFadeHandle = setInterval(tick, TICK_MS);
  }

  /** Aborts any crossfade in progress (or about to start) and silences /
   * resets the deck that was fading in, so a manual load/seek/skip doesn't
   * leave a second track quietly playing underneath. Safe to call even
   * when no crossfade is happening. */
  private cancelCrossfade(): void {
    if (this.crossfadeCleanupTimer) {
      clearTimeout(this.crossfadeCleanupTimer);
      this.crossfadeCleanupTimer = null;
    }
    if (this.volumeFadeHandle !== null) {
      clearInterval(this.volumeFadeHandle);
      this.volumeFadeHandle = null;
    }
    if (!this.crossfading) return;
    this.crossfading = false;
    if (!this.decks) return;
    const target = this.state.muted ? 0 : this.state.volume;
    for (const deck of this.decks) {
      if (deck.gain && this.ctx) {
        deck.gain.gain.cancelScheduledValues(this.ctx.currentTime);
        deck.gain.gain.setValueAtTime(1, this.ctx.currentTime);
      } else if (!deck.source) {
        deck.audio.volume = target;
      }
    }
    this.inactiveDeck.audio.pause();
  }

  restoreState(partial: Partial<PlayerSnapshot>): void {
    this.patch(partial);
  }

  clearError(): void {
    this.patch({ error: null });
  }

  destroy(): void {
    this.cancelCrossfade();
    if (this.resumeWatchdog) {
      clearInterval(this.resumeWatchdog);
      this.resumeWatchdog = null;
    }
    if (this.decks) {
      for (const deck of this.decks) {
        deck.audio.pause();
        if (deck.objectUrl) URL.revokeObjectURL(deck.objectUrl);
      }
    }
    this.listeners.clear();
    void this.ctx?.close();
  }

  /** Stops playback entirely and clears the current track, so the mini
   * player (and lock-screen controls) disappear rather than just pausing. */
  stop(): void {
    this.loadToken++; // invalidate any in-flight loadTrack()
    this.cancelCrossfade();
    if (this.decks) {
      for (const deck of this.decks) {
        deck.audio.pause();
        deck.audio.removeAttribute('src');
        deck.audio.load();
        this.applyPreservesPitch(deck.audio);
        if (deck.objectUrl) {
          URL.revokeObjectURL(deck.objectUrl);
          deck.objectUrl = null;
        }
      }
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