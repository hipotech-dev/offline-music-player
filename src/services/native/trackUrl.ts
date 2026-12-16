import { Capacitor } from '@capacitor/core';
import type { Track } from '@/types/models';
import { getAudioObjectUrl } from '@/services/storage/audioBlobStore';

/** Resolves a playable object URL for a track. Imported tracks come from
 * app storage; tracks found by the phone scan are read straight from the
 * device's media library (content:// URI, served to the WebView by
 * Capacitor) and never duplicated into app storage. */
export async function getTrackObjectUrl(trackId: string, track: Track | undefined): Promise<string | undefined> {
  if (track?.deviceUri) {
    try {
      // content://media/external/audio/media/123 -> https://localhost/_capacitor_content_/media/...
      const webUrl = Capacitor.convertFileSrc(track.deviceUri);
      const response = await fetch(webUrl);
      if (!response.ok) return undefined;
      const blob = await response.blob();
      const typed = track.mimeType && blob.type !== track.mimeType ? new Blob([blob], { type: track.mimeType }) : blob;
      return URL.createObjectURL(typed);
    } catch {
      return undefined;
    }
  }
  return getAudioObjectUrl(trackId, track?.mimeType);
}
