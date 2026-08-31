import { getDB } from './db';

/**
 * Audio files are the bulk of storage, so we prefer the Origin Private File
 * System (OPFS) when available: it lets the browser stream bytes to/from
 * disk without ever materializing the whole file in JS memory. Safari on
 * iOS 16.4+ / macOS 13+ supports OPFS; older WebKit does not, so we fall
 * back to storing a Blob directly in IndexedDB, which every target browser
 * supports even if it is less memory-efficient for very large files.
 */

let opfsRoot: FileSystemDirectoryHandle | null | undefined;

async function getOpfsRoot(): Promise<FileSystemDirectoryHandle | null> {
  if (opfsRoot !== undefined) return opfsRoot;
  try {
    if ('storage' in navigator && 'getDirectory' in navigator.storage) {
      const root = await navigator.storage.getDirectory();
      const dir = await root.getDirectoryHandle('audio', { create: true });
      opfsRoot = dir;
      return dir;
    }
  } catch {
    // OPFS not available or blocked (e.g. private browsing) — fall back.
  }
  opfsRoot = null;
  return null;
}

export async function isOpfsAvailable(): Promise<boolean> {
  return (await getOpfsRoot()) !== null;
}

export async function saveAudioBlob(id: string, blob: Blob): Promise<void> {
  const dir = await getOpfsRoot();
  if (dir) {
    const fileHandle = await dir.getFileHandle(id, { create: true });
    // createWritable streams to disk rather than buffering the whole file.
    const writable = await fileHandle.createWritable();
    await writable.write(blob);
    await writable.close();
    return;
  }
  const db = await getDB();
  await db.put('audioBlobs', { id, blob });
}

export async function getAudioBlob(id: string): Promise<Blob | undefined> {
  const dir = await getOpfsRoot();
  if (dir) {
    try {
      const fileHandle = await dir.getFileHandle(id);
      return await fileHandle.getFile();
    } catch {
      return undefined;
    }
  }
  const db = await getDB();
  const record = await db.get('audioBlobs', id);
  return record?.blob;
}

/** Returns an object URL for playback. Caller is responsible for revoking it
 * when no longer needed (the player service manages this lifecycle). */
export async function getAudioObjectUrl(id: string): Promise<string | undefined> {
  const blob = await getAudioBlob(id);
  if (!blob) return undefined;
  return URL.createObjectURL(blob);
}

export async function deleteAudioBlob(id: string): Promise<void> {
  const dir = await getOpfsRoot();
  if (dir) {
    try {
      await dir.removeEntry(id);
    } catch {
      // Already gone — fine.
    }
    return;
  }
  const db = await getDB();
  await db.delete('audioBlobs', id);
}

export async function getAudioStorageEstimateBytes(id: string): Promise<number | undefined> {
  const dir = await getOpfsRoot();
  if (dir) {
    try {
      const fileHandle = await dir.getFileHandle(id);
      const file = await fileHandle.getFile();
      return file.size;
    } catch {
      return undefined;
    }
  }
  const db = await getDB();
  const record = await db.get('audioBlobs', id);
  return record?.blob.size;
}
