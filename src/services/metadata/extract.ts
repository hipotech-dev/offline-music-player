import { parseId3v2 } from './id3';

export interface ExtractedMetadata {
  title: string;
  artist: string;
  album: string;
  albumArtist: string;
  genre: string;
  year: number | null;
  trackNumber: number | null;
  discNumber: number | null;
  picture: { mimeType: string; data: Uint8Array } | null;
  source: 'tags' | 'filename';
}

/** Strips extension and common "01 - " / "01. " track-number prefixes,
 * turning `01 - Example Song.mp3` into `Example Song`. This is a fallback
 * only — we never invent artist/album/genre from a filename. */
function parseFromFilename(fileName: string): { title: string; trackNumber: number | null } {
  const withoutExt = fileName.replace(/\.[^./\\]+$/, '');
  const match = withoutExt.match(/^\s*(\d{1,3})\s*[-._]\s*(.+)$/);
  if (match) {
    return { title: match[2].trim(), trackNumber: parseInt(match[1], 10) };
  }
  return { title: withoutExt.trim() || fileName, trackNumber: null };
}

function isMp3(file: File): boolean {
  return (
    file.type === 'audio/mpeg' ||
    file.type === 'audio/mp3' ||
    /\.mp3$/i.test(file.name)
  );
}

export async function extractMetadata(file: File): Promise<ExtractedMetadata> {
  const fallback = parseFromFilename(file.name);
  const base: ExtractedMetadata = {
    title: fallback.title,
    artist: '',
    album: '',
    albumArtist: '',
    genre: '',
    year: null,
    trackNumber: fallback.trackNumber,
    discNumber: null,
    picture: null,
    source: 'filename',
  };

  if (!isMp3(file)) {
    // M4A/AAC, FLAC, WAV, OGG tag parsing is out of scope for this minimal,
    // dependency-free extractor (see README "Known limitations"). Playback
    // and everything else still works fully offline — only the fields that
    // would come from embedded tags fall back to the filename.
    return base;
  }

  try {
    // ID3v2 lives at the start of the file — a small slice is enough for
    // the tag header + typical frame sizes, so we don't need to read the
    // whole (possibly 10+ MB) file just to get metadata.
    const headSlice = await file.slice(0, 1024 * 1024).arrayBuffer();
    const tags = parseId3v2(headSlice);

    return {
      title: tags.title || base.title,
      artist: tags.artist || '',
      album: tags.album || '',
      albumArtist: tags.albumArtist || tags.artist || '',
      genre: tags.genre || '',
      year: tags.year ?? null,
      trackNumber: tags.trackNumber ?? base.trackNumber,
      discNumber: tags.discNumber ?? null,
      picture: tags.picture ?? null,
      source: tags.title || tags.artist || tags.album ? 'tags' : 'filename',
    };
  } catch {
    return base;
  }
}

/** Reads duration by letting the browser's media pipeline decode just the
 * header/metadata atoms, via a temporary <audio> element — this works for
 * every format the browser can play, not just MP3. */
export function readDuration(objectUrl: string): Promise<number> {
  return new Promise((resolve) => {
    const audio = new Audio();
    const cleanup = () => {
      audio.removeEventListener('loadedmetadata', onLoaded);
      audio.removeEventListener('error', onError);
      audio.src = '';
    };
    const onLoaded = () => {
      const duration = Number.isFinite(audio.duration) ? audio.duration : 0;
      cleanup();
      resolve(duration);
    };
    const onError = () => {
      cleanup();
      resolve(0);
    };
    audio.addEventListener('loadedmetadata', onLoaded);
    audio.addEventListener('error', onError);
    audio.preload = 'metadata';
    audio.src = objectUrl;
  });
}
