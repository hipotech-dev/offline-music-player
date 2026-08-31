import { getDB } from './db';
import { deleteAudioBlob } from './audioBlobStore';
import { deleteArtwork } from './artworkStore';
import type { Track, Album, Artist, Playlist, PlayHistoryEntry } from '@/types/models';

const MAX_HISTORY = 500;

// ---------- Tracks ----------

export async function putTrack(track: Track): Promise<void> {
  const db = await getDB();
  await db.put('tracks', track);
}

export async function getAllTracks(): Promise<Track[]> {
  const db = await getDB();
  return db.getAll('tracks');
}

export async function getTrack(id: string): Promise<Track | undefined> {
  const db = await getDB();
  return db.get('tracks', id);
}

export async function updateTrack(id: string, patch: Partial<Track>): Promise<Track | undefined> {
  const db = await getDB();
  const existing = await db.get('tracks', id);
  if (!existing) return undefined;
  const updated = { ...existing, ...patch, modifiedAt: Date.now() };
  await db.put('tracks', updated);
  return updated;
}

export async function deleteTrack(id: string): Promise<void> {
  const db = await getDB();
  const track = await db.get('tracks', id);
  await db.delete('tracks', id);
  await deleteAudioBlob(id);
  if (track?.artworkId) {
    // Only delete artwork if no other track references it
    const all = await db.getAll('tracks');
    const stillUsed = all.some((t) => t.artworkId === track.artworkId);
    if (!stillUsed) await deleteArtwork(track.artworkId);
  }
  await removeTrackFromAllPlaylists(id);
  await rebuildAlbumsAndArtists();
}

export async function clearLibrary(): Promise<void> {
  const db = await getDB();
  const tx = db.transaction(['tracks', 'albums', 'artists', 'audioBlobs', 'artwork', 'history'], 'readwrite');
  await Promise.all([
    tx.objectStore('tracks').clear(),
    tx.objectStore('albums').clear(),
    tx.objectStore('artists').clear(),
    tx.objectStore('audioBlobs').clear(),
    tx.objectStore('artwork').clear(),
    tx.objectStore('history').clear(),
  ]);
  await tx.done;
}

export async function findDuplicateByFingerprint(fingerprint: string): Promise<Track | undefined> {
  const db = await getDB();
  return db.getFromIndex('tracks', 'fingerprint', fingerprint);
}

// ---------- Favorites (filtered in memory — see db.ts note) ----------

export async function getFavoriteTracks(): Promise<Track[]> {
  const all = await getAllTracks();
  return all.filter((t) => t.favorite);
}

export async function setFavorite(id: string, favorite: boolean): Promise<void> {
  await updateTrack(id, { favorite });
}

// ---------- Recently played / added ----------

export async function getRecentlyAdded(limit = 50): Promise<Track[]> {
  const all = await getAllTracks();
  return all.sort((a, b) => b.importedAt - a.importedAt).slice(0, limit);
}

export async function getRecentlyPlayed(limit = 50): Promise<Track[]> {
  const all = await getAllTracks();
  return all
    .filter((t) => t.lastPlayedAt != null)
    .sort((a, b) => (b.lastPlayedAt ?? 0) - (a.lastPlayedAt ?? 0))
    .slice(0, limit);
}

export async function recordPlay(trackId: string): Promise<void> {
  const db = await getDB();
  const now = Date.now();
  const track = await db.get('tracks', trackId);
  if (track) {
    await db.put('tracks', { ...track, lastPlayedAt: now, playCount: track.playCount + 1 });
  }
  const entry: PlayHistoryEntry = { id: `${now}-${trackId}`, trackId, playedAt: now };
  await db.put('history', entry);

  // Cap history size so it never grows forever.
  const all = await db.getAllFromIndex('history', 'playedAt');
  if (all.length > MAX_HISTORY) {
    const toRemove = all.slice(0, all.length - MAX_HISTORY);
    const tx = db.transaction('history', 'readwrite');
    await Promise.all(toRemove.map((e) => tx.store.delete(e.id)));
    await tx.done;
  }
}

// ---------- Albums / Artists (derived views, rebuilt from tracks) ----------

function albumKey(name: string, artist: string): string {
  return `album:${artist.toLowerCase()}::${name.toLowerCase()}`;
}
function artistKey(name: string): string {
  return `artist:${name.toLowerCase()}`;
}

/** Albums and artists are derived from track metadata rather than being a
 * separate source of truth. We rebuild them after any import/edit/delete so
 * "Albums" and "Artists" views are always consistent with the songs list. */
export async function rebuildAlbumsAndArtists(): Promise<void> {
  const db = await getDB();
  const tracks = await db.getAll('tracks');

  const albums = new Map<string, Album>();
  const artists = new Map<string, Artist>();

  for (const t of tracks) {
    const albumName = t.album || 'Unknown Album';
    const albumArtistName = t.albumArtist || t.artist || 'Unknown Artist';
    const aKey = albumKey(albumName, albumArtistName);
    let album = albums.get(aKey);
    if (!album) {
      album = {
        id: aKey,
        name: albumName,
        artist: albumArtistName,
        artworkId: t.artworkId,
        trackIds: [],
        year: t.year,
      };
      albums.set(aKey, album);
    }
    album.trackIds.push(t.id);
    if (!album.artworkId && t.artworkId) album.artworkId = t.artworkId;

    const artistName = t.artist || 'Unknown Artist';
    const arKey = artistKey(artistName);
    let artist = artists.get(arKey);
    if (!artist) {
      artist = { id: arKey, name: artistName, trackIds: [], albumIds: [] };
      artists.set(arKey, artist);
    }
    artist.trackIds.push(t.id);
    if (!artist.albumIds.includes(aKey)) artist.albumIds.push(aKey);
  }

  const tx = db.transaction(['albums', 'artists'], 'readwrite');
  await tx.objectStore('albums').clear();
  await tx.objectStore('artists').clear();
  for (const album of albums.values()) await tx.objectStore('albums').put(album);
  for (const artist of artists.values()) await tx.objectStore('artists').put(artist);
  await tx.done;
}

export async function getAllAlbums(): Promise<Album[]> {
  const db = await getDB();
  return db.getAll('albums');
}

export async function getAllArtists(): Promise<Artist[]> {
  const db = await getDB();
  return db.getAll('artists');
}

export async function getAlbum(id: string): Promise<Album | undefined> {
  const db = await getDB();
  return db.get('albums', id);
}

export async function getArtist(id: string): Promise<Artist | undefined> {
  const db = await getDB();
  return db.get('artists', id);
}

// ---------- Playlists ----------

export async function getAllPlaylists(): Promise<Playlist[]> {
  const db = await getDB();
  return db.getAll('playlists');
}

export async function getPlaylist(id: string): Promise<Playlist | undefined> {
  const db = await getDB();
  return db.get('playlists', id);
}

export async function createPlaylist(name: string): Promise<Playlist> {
  const db = await getDB();
  const now = Date.now();
  const playlist: Playlist = {
    id: `playlist-${now}-${Math.random().toString(36).slice(2, 8)}`,
    name,
    artworkId: null,
    trackIds: [],
    createdAt: now,
    updatedAt: now,
  };
  await db.put('playlists', playlist);
  return playlist;
}

export async function renamePlaylist(id: string, name: string): Promise<void> {
  const db = await getDB();
  const p = await db.get('playlists', id);
  if (!p) return;
  await db.put('playlists', { ...p, name, updatedAt: Date.now() });
}

export async function deletePlaylist(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('playlists', id);
}

export async function addTracksToPlaylist(id: string, trackIds: string[]): Promise<void> {
  const db = await getDB();
  const p = await db.get('playlists', id);
  if (!p) return;
  const existing = new Set(p.trackIds);
  const merged = [...p.trackIds, ...trackIds.filter((t) => !existing.has(t))];
  await db.put('playlists', { ...p, trackIds: merged, updatedAt: Date.now() });
}

export async function removeTrackFromPlaylist(id: string, trackId: string): Promise<void> {
  const db = await getDB();
  const p = await db.get('playlists', id);
  if (!p) return;
  await db.put('playlists', {
    ...p,
    trackIds: p.trackIds.filter((t) => t !== trackId),
    updatedAt: Date.now(),
  });
}

export async function reorderPlaylist(id: string, trackIds: string[]): Promise<void> {
  const db = await getDB();
  const p = await db.get('playlists', id);
  if (!p) return;
  await db.put('playlists', { ...p, trackIds, updatedAt: Date.now() });
}

async function removeTrackFromAllPlaylists(trackId: string): Promise<void> {
  const db = await getDB();
  const playlists = await db.getAll('playlists');
  const tx = db.transaction('playlists', 'readwrite');
  for (const p of playlists) {
    if (p.trackIds.includes(trackId)) {
      await tx.store.put({ ...p, trackIds: p.trackIds.filter((t) => t !== trackId) });
    }
  }
  await tx.done;
}
