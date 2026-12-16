import { Capacitor } from '@capacitor/core';
import type { Track } from '@/types/models';
import { getAudioBlob } from '@/services/storage/audioBlobStore';
import { extractMetadata } from './extract';

/** Loads a track's audio as a File: from the phone (scanned songs) or from
 * app storage (imported songs). */
export async function loadTrackFile(track: Track): Promise<File | null> {
  try {
    let blob: Blob | undefined;
    if (track.deviceUri) {
      const response = await fetch(Capacitor.convertFileSrc(track.deviceUri));
      if (!response.ok) return null;
      blob = await response.blob();
    } else {
      blob = await getAudioBlob(track.id);
    }
    if (!blob) return null;
    return new File([blob], track.fileName, { type: track.mimeType });
  } catch {
    return null;
  }
}

/** Reads the cover art embedded inside the audio file itself (ID3 / MP4 /
 * FLAC / Ogg tags). Returns null if the file has none. */
export async function readEmbeddedArtwork(track: Track): Promise<Blob | null> {
  const file = await loadTrackFile(track);
  if (!file) return null;
  const meta = await extractMetadata(file);
  if (!meta.picture) return null;
  return new Blob([meta.picture.data as BlobPart], { type: meta.picture.mimeType || 'image/jpeg' });
}
