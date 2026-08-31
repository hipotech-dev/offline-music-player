import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type {
  Track,
  Album,
  Artist,
  Playlist,
  PlayHistoryEntry,
  AppSettings,
  PlaybackState,
} from '@/types/models';

const DB_NAME = 'offline-music-db';
const DB_VERSION = 1;

interface MusicDBSchema extends DBSchema {
  tracks: {
    key: string;
    value: Track;
    indexes: {
      title: string;
      artist: string;
      album: string;
      genre: string;
      importedAt: number;
      lastPlayedAt: number;
      playCount: number;
      fingerprint: string;
    };
  };
  albums: {
    key: string;
    value: Album;
    indexes: { artist: string };
  };
  artists: {
    key: string;
    value: Artist;
  };
  playlists: {
    key: string;
    value: Playlist;
  };
  history: {
    key: string;
    value: PlayHistoryEntry;
    indexes: { playedAt: number };
  };
  settings: {
    key: string;
    value: AppSettings;
  };
  playback: {
    key: string;
    value: PlaybackState;
  };
  // Small generated thumbnails / embedded artwork, stored as Blobs.
  artwork: {
    key: string;
    value: { id: string; thumbnail: Blob; full: Blob | null };
  };
  // Fallback audio storage when OPFS is unavailable. Large files, so we
  // never read these into a JS array/state — only ever into an <audio> src.
  audioBlobs: {
    key: string;
    value: { id: string; blob: Blob };
  };
}

let dbPromise: Promise<IDBPDatabase<MusicDBSchema>> | null = null;

export function getDB(): Promise<IDBPDatabase<MusicDBSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<MusicDBSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        const trackStore = db.createObjectStore('tracks', { keyPath: 'id' });
        trackStore.createIndex('title', 'title');
        trackStore.createIndex('artist', 'artist');
        trackStore.createIndex('album', 'album');
        trackStore.createIndex('genre', 'genre');
        trackStore.createIndex('importedAt', 'importedAt');
        trackStore.createIndex('lastPlayedAt', 'lastPlayedAt');
        trackStore.createIndex('playCount', 'playCount');
        trackStore.createIndex('fingerprint', 'fingerprint');
        // Note: `favorite` is a boolean, which IndexedDB cannot use as an
        // index key, so favorites are filtered in memory (see
        // services/storage/library.ts) rather than indexed.

        const albumStore = db.createObjectStore('albums', { keyPath: 'id' });
        albumStore.createIndex('artist', 'artist');

        db.createObjectStore('artists', { keyPath: 'id' });
        db.createObjectStore('playlists', { keyPath: 'id' });

        const historyStore = db.createObjectStore('history', { keyPath: 'id' });
        historyStore.createIndex('playedAt', 'playedAt');

        db.createObjectStore('settings');
        db.createObjectStore('playback');
        db.createObjectStore('artwork', { keyPath: 'id' });
        db.createObjectStore('audioBlobs', { keyPath: 'id' });
      },
    });
  }
  return dbPromise;
}

export type { MusicDBSchema };
