/**
 * Core data model for the offline music library.
 *
 * Everything here is designed to be stored in IndexedDB and to never leave
 * the device. See services/storage/db.ts for the persistence layer.
 */

export type RepeatMode = 'off' | 'all' | 'one';

export type SortKey =
  | 'title'
  | 'artist'
  | 'album'
  | 'dateAdded'
  | 'lastPlayedAt'
  | 'playCount'
  | 'duration';

export type SortDirection = 'asc' | 'desc';

export interface SortPreference {
  key: SortKey;
  direction: SortDirection;
}

/** A single imported song. The audio bytes themselves live in AudioBlobStore,
 * keyed by `id` — we never keep large ArrayBuffers in this record or in React
 * state, so libraries with thousands of tracks stay light in memory. */
export interface Track {
  id: string;
  title: string;
  artist: string;
  album: string;
  albumArtist: string;
  genre: string;
  year: number | null;
  trackNumber: number | null;
  discNumber: number | null;
  duration: number; // seconds, 0 until known
  mimeType: string;
  fileName: string;
  fileSize: number;
  /** id into ArtworkStore, or null if no artwork */
  artworkId: string | null;
  importedAt: number;
  modifiedAt: number;
  lastPlayedAt: number | null;
  playCount: number;
  favorite: boolean;
  lastPosition: number;
  /** Fingerprint used for duplicate detection (see services/import/dedupe.ts) */
  fingerprint: string;
  /** Set when metadata extraction failed and we fell back to the filename */
  metadataSource: 'tags' | 'filename';
  /** Android only: content:// URI of a song found by the phone scan. Such
   * tracks are played straight from the device, not copied into app storage. */
  deviceUri?: string;
  /** Android only: MediaStore id (stable across rescans). */
  deviceMediaId?: number;
}

export interface Album {
  id: string;
  name: string;
  artist: string;
  artworkId: string | null;
  trackIds: string[];
  year: number | null;
}

export interface Artist {
  id: string;
  name: string;
  trackIds: string[];
  albumIds: string[];
}

export interface Playlist {
  id: string;
  name: string;
  artworkId: string | null;
  trackIds: string[];
  createdAt: number;
  updatedAt: number;
}

export interface PlayHistoryEntry {
  id: string;
  trackId: string;
  playedAt: number;
}

export type ThemePreference = 'system' | 'light' | 'dark';

/** Gains are in dB, one per band, in the same order as EQ_BANDS
 * (services/audio/equalizer.ts). `preset` is the id of the last-applied
 * preset, or 'custom' once the person nudges a slider away from it. */
export interface EqualizerSettings {
  enabled: boolean;
  preset: string;
  bands: number[];
}

export interface CrossfadeSettings {
  enabled: boolean;
  /** 0 disables crossfading even if `enabled` is true (kept as a single
   * source of truth so a duration of 0 can't get "stuck" enabled). */
  durationSeconds: number;
}

export interface AppSettings {
  theme: ThemePreference;
  playbackSpeed: number;
  volume: number;
  shuffle: boolean;
  repeatMode: RepeatMode;
  resumePlayback: boolean;
  sortPreference: SortPreference;
  duplicateHandling: 'ask' | 'skip' | 'importAnyway';
  selectedLibraryView: 'songs' | 'albums' | 'artists' | 'genres';
  playCountThresholdSeconds: number;
  playCountThresholdRatio: number;
  equalizer: EqualizerSettings;
  crossfade: CrossfadeSettings;
  /** Epoch ms of the last successful "Export Library Backup", or null if
   * one has never been taken. Drives the periodic backup reminder — see
   * main.tsx. Not touched by anything except a successful export. */
  lastBackupExportedAt: number | null;
}

export interface PlaybackState {
  currentTrackId: string | null;
  position: number;
  /** Ordered list of track ids currently queued for playback */
  queue: string[];
  /** Index into `queue` (not into the shuffled order) */
  queueIndex: number;
  /** A stable shuffled permutation of queue indices, regenerated whenever the
   * queue contents change, so shuffle doesn't repeat songs unexpectedly. */
  shuffleOrder: number[];
  shuffle: boolean;
  repeatMode: RepeatMode;
  volume: number;
  playbackRate: number;
  updatedAt: number;
}

export interface SleepTimerState {
  mode: 'off' | 'duration' | 'endOfTrack';
  endsAt: number | null; // epoch ms, for 'duration'
}

export interface ImportSkipReason {
  fileName: string;
  reason: string;
}

export interface LibraryBackup {
  version: 1;
  exportedAt: number;
  tracks: Track[];
  albums: Album[];
  artists: Artist[];
  playlists: Playlist[];
  history: PlayHistoryEntry[];
  settings: AppSettings;
}
