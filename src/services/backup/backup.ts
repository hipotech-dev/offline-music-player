import { getDB } from '@/services/storage/db';
import { rebuildAlbumsAndArtists } from '@/services/storage/library';
import { getSettings, saveSettings } from '@/services/storage/settings';
import type { LibraryBackup, Track, Playlist, PlayHistoryEntry } from '@/types/models';

const BACKUP_VERSION = 1 as const;

/**
 * Exports playlists, favorites, play history, and settings as JSON.
 *
 * Deliberately does NOT include audio files or artwork blobs: browsers
 * cannot reliably bundle hundreds of megabytes of audio into a JSON export,
 * and the source files remain under the user's control in Files. This is
 * a *library* backup (your organization), not a music backup (your files).
 */
export async function exportLibraryBackup(): Promise<LibraryBackup> {
  const db = await getDB();
  const [tracks, albums, artists, playlists, history, settings] = await Promise.all([
    db.getAll('tracks'),
    db.getAll('albums'),
    db.getAll('artists'),
    db.getAll('playlists'),
    db.getAll('history'),
    getSettings(),
  ]);

  // We keep track metadata (title/artist/tags/favorite/play stats) so a
  // restore can re-link them by fingerprint after the user re-imports the
  // same audio files, but we never include the audio itself.
  return {
    version: BACKUP_VERSION,
    exportedAt: Date.now(),
    tracks,
    albums,
    artists,
    playlists,
    history,
    settings,
  };
}

export function downloadBackupFile(backup: LibraryBackup): void {
  const json = JSON.stringify(backup, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const date = new Date(backup.exportedAt).toISOString().slice(0, 10);
  a.href = url;
  a.download = `music-library-backup-${date}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export interface RestoreResult {
  restoredPlaylists: number;
  matchedTracks: number;
  unmatchedTracks: number;
}

/** Restores playlists/favorites/history/settings from a backup file.
 * Tracks are matched to the *current* library by fingerprint — if the
 * corresponding audio hasn't been re-imported yet, playlist entries for it
 * are kept but simply won't resolve to a playable song until it is. */
export async function restoreLibraryBackup(backup: LibraryBackup): Promise<RestoreResult> {
  if (backup.version !== BACKUP_VERSION) {
    throw new Error('Unsupported backup file version.');
  }
  const db = await getDB();
  const currentTracks = await db.getAll('tracks');
  const byFingerprint = new Map(currentTracks.map((t) => [t.fingerprint, t] as const));

  let matched = 0;
  let unmatched = 0;
  const tx = db.transaction('tracks', 'readwrite');
  for (const backedUpTrack of backup.tracks as Track[]) {
    const existing = byFingerprint.get(backedUpTrack.fingerprint);
    if (existing) {
      matched++;
      await tx.store.put({
        ...existing,
        favorite: backedUpTrack.favorite,
        playCount: Math.max(existing.playCount, backedUpTrack.playCount),
        lastPlayedAt: backedUpTrack.lastPlayedAt ?? existing.lastPlayedAt,
        lastPosition: backedUpTrack.lastPosition,
      });
    } else {
      unmatched++;
    }
  }
  await tx.done;

  const playlistTx = db.transaction('playlists', 'readwrite');
  for (const playlist of backup.playlists as Playlist[]) {
    // Re-map playlist track ids through fingerprints where possible.
    const remapped = playlist.trackIds
      .map((oldId) => {
        const oldTrack = (backup.tracks as Track[]).find((t) => t.id === oldId);
        if (!oldTrack) return null;
        return byFingerprint.get(oldTrack.fingerprint)?.id ?? null;
      })
      .filter((id): id is string => id != null);
    await playlistTx.store.put({ ...playlist, trackIds: remapped });
  }
  await playlistTx.done;

  const historyTx = db.transaction('history', 'readwrite');
  for (const entry of backup.history as PlayHistoryEntry[]) {
    await historyTx.store.put(entry);
  }
  await historyTx.done;

  await saveSettings(backup.settings);
  await rebuildAlbumsAndArtists();

  return {
    restoredPlaylists: backup.playlists.length,
    matchedTracks: matched,
    unmatchedTracks: unmatched,
  };
}

export async function readBackupFile(file: File): Promise<LibraryBackup> {
  const text = await file.text();
  const parsed = JSON.parse(text);
  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.tracks)) {
    throw new Error('This file doesn\u2019t look like a music library backup.');
  }
  return parsed as LibraryBackup;
}
