import { HipoNative, isNativeApp, type DeviceAudioItem, type ScanStats } from './hipoNative';
import type { Track } from '@/types/models';
import { getAllTracks, putTrack, deleteTracks, rebuildAlbumsAndArtists, updateTrack } from '@/services/storage/library';
import { saveArtwork } from '@/services/storage/artworkStore';
import { readEmbeddedArtwork } from '@/services/metadata/embeddedArt';

const HIDDEN_KEY = 'hipo.hiddenDeviceIds';

function readHidden(): Set<number> {
  try {
    return new Set<number>(JSON.parse(localStorage.getItem(HIDDEN_KEY) ?? '[]'));
  } catch {
    return new Set();
  }
}

/** Remember songs the person removed from the library so a rescan doesn't
 * bring them straight back (the file on the phone is never touched). */
export function hideDeviceTracks(mediaIds: number[]): void {
  if (mediaIds.length === 0) return;
  try {
    const hidden = readHidden();
    mediaIds.forEach((id) => hidden.add(id));
    localStorage.setItem(HIDDEN_KEY, JSON.stringify([...hidden]));
  } catch {
    /* storage unavailable — worst case a removed song reappears on rescan */
  }
}

export function clearHiddenDeviceTracks(): void {
  try {
    localStorage.removeItem(HIDDEN_KEY);
  } catch {
    /* ignore */
  }
}

export interface ScanResult {
  permissionDenied: boolean;
  added: number;
  removed: number;
  total: number;
  /** Set when the scan itself failed (message is shown to the user). */
  error?: string;
  /** What Android actually returned (for the scan report). */
  stats?: ScanStats;
}

function withTimeout<T>(promise: Promise<T>, ms: number, what: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${what} timed out`)), ms);
    promise.then(
      (v) => { clearTimeout(timer); resolve(v); },
      (e) => { clearTimeout(timer); reject(e); }
    );
  });
}

function trackIdFor(mediaId: number): string {
  return `dev-${mediaId}`;
}

function toTrack(item: DeviceAudioItem, existing?: Track): Track {
  const fileName = item.fileName ?? `${item.id}`;
  const baseName = fileName.replace(/\.[^.]+$/, '');
  const artist = item.artist && item.artist !== '<unknown>' ? item.artist : 'Unknown Artist';
  const album = item.album && item.album !== '<unknown>' ? item.album : 'Unknown Album';
  const now = Date.now();
  return {
    // keep the person's play counts / favorites when a song is seen again
    ...(existing ?? {
      lastPlayedAt: null,
      playCount: 0,
      favorite: false,
      lastPosition: 0,
      artworkId: null,
      importedAt: item.dateAdded ? item.dateAdded * 1000 : now,
    }),
    id: trackIdFor(item.id),
    title: item.title?.trim() || baseName,
    artist,
    album,
    albumArtist: artist,
    genre: existing?.genre ?? '',
    year: item.year > 0 ? item.year : null,
    trackNumber: item.track > 0 ? item.track % 1000 : null,
    discNumber: item.track >= 1000 ? Math.floor(item.track / 1000) : null,
    duration: item.durationMs / 1000,
    mimeType: item.mimeType || 'audio/mpeg',
    fileName,
    fileSize: item.size,
    modifiedAt: item.dateModified ? item.dateModified * 1000 : now,
    fingerprint: `device:${item.id}`,
    metadataSource: 'tags',
    deviceUri: item.uri,
    deviceMediaId: item.id,
  } as Track;
}

/** Scans the phone's music library and syncs it into the app library:
 * new songs are added, songs deleted from the phone are removed. Nothing
 * is copied — songs stay where they are. */
export async function scanDeviceMusic(): Promise<ScanResult> {
  if (!isNativeApp) return { permissionDenied: false, added: 0, removed: 0, total: 0 };

  let items: DeviceAudioItem[];
  let stats: ScanStats | undefined;
  try {
    const perms = await withTimeout(HipoNative.ensurePermissions(), 120_000, 'Permission request');
    if (!perms.audio) return { permissionDenied: true, added: 0, removed: 0, total: 0 };
    const scanned = await withTimeout(HipoNative.scanAudio(), 90_000, 'Scanning');
    items = scanned.tracks;
    stats = scanned.stats;
  } catch (e) {
    return { permissionDenied: false, added: 0, removed: 0, total: 0, error: e instanceof Error ? e.message : String(e) };
  }
  const hidden = readHidden();
  const visible = items.filter((i) => !hidden.has(i.id));

  const existingAll = await getAllTracks();
  const existingDevice = new Map<string, Track>();
  existingAll.forEach((t) => {
    if (t.deviceMediaId != null) existingDevice.set(t.id, t);
  });

  let added = 0;
  const seen = new Set<string>();
  for (const item of visible) {
    const id = trackIdFor(item.id);
    seen.add(id);
    const existing = existingDevice.get(id);
    if (existing && existing.modifiedAt === (item.dateModified ? item.dateModified * 1000 : existing.modifiedAt) && existing.deviceUri === item.uri) {
      continue; // unchanged
    }
    await putTrack(toTrack(item, existing));
    if (!existing) added += 1;
  }

  const removedIds = [...existingDevice.entries()]
    .filter(([id, t]) => !seen.has(id) && !hidden.has(t.deviceMediaId!))
    .map(([id]) => id);
  if (removedIds.length > 0) await deleteTracks(removedIds);

  if (added > 0 || removedIds.length > 0) await rebuildAlbumsAndArtists();

  return { permissionDenied: false, added, removed: removedIds.length, total: visible.length, stats };
}

let artworkRunning = false;

/** Fetches cover art lazily, once per album, in the background. */
export async function loadDeviceArtwork(onProgress?: () => void): Promise<void> {
  if (!isNativeApp || artworkRunning) return;
  artworkRunning = true;
  try {
    const tracks = (await getAllTracks()).filter((t) => t.deviceUri && !t.artworkId);
    const byAlbum = new Map<string, Track[]>();
    for (const t of tracks) {
      const key = `${t.albumArtist}|${t.album}`;
      const list = byAlbum.get(key);
      if (list) list.push(t);
      else byAlbum.set(key, [t]);
    }
    let sinceRefresh = 0;
    for (const [key, group] of byAlbum) {
      const { data } = await HipoNative.getArtwork({ uri: group[0].deviceUri! }).catch(() => ({ data: null }));
      let artBlob: Blob | null = null;
      if (data) {
        const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
        artBlob = new Blob([bytes], { type: 'image/jpeg' });
      } else {
        // Android had no thumbnail: read the art embedded in the file's own tags.
        artBlob = await readEmbeddedArtwork(group[0]).catch(() => null);
      }
      if (artBlob) {
        const artId = `art-dev-${key}`;
        await saveArtwork(artId, artBlob);
        for (const t of group) await updateTrack(t.id, { artworkId: artId });
        sinceRefresh += 1;
        if (sinceRefresh >= 20) {
          sinceRefresh = 0;
          onProgress?.();
        }
      }
      await new Promise((r) => setTimeout(r, 0));
    }
    await rebuildAlbumsAndArtists();
    onProgress?.();
  } finally {
    artworkRunning = false;
  }
}
