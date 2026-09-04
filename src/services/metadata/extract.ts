import { parseId3v2 } from './id3';
import { parseMp4Tags } from './mp4';
import { parseFlacTags } from './flac';
import { parseOggTags } from './ogg';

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

type Container = 'mp3' | 'mp4' | 'flac' | 'ogg' | 'unknown';

/** Extension is checked first because it's the more reliable signal across
 * platforms — iOS Files in particular sometimes hands back an empty or
 * generic MIME type for files picked from third-party providers (see
 * features/import/validate.ts), so `file.type` alone isn't trustworthy. */
function detectContainer(file: File): Container {
  const name = file.name.toLowerCase();
  if (/\.mp3$/.test(name)) return 'mp3';
  if (/\.(m4a|m4b|m4p|mp4|aac)$/.test(name)) return 'mp4';
  if (/\.flac$/.test(name)) return 'flac';
  if (/\.(ogg|oga|opus)$/.test(name)) return 'ogg';

  const type = file.type.toLowerCase();
  if (type === 'audio/mpeg' || type === 'audio/mp3') return 'mp3';
  if (type === 'audio/mp4' || type === 'audio/x-m4a' || type === 'audio/aac') return 'mp4';
  if (type === 'audio/flac' || type === 'audio/x-flac') return 'flac';
  if (type === 'audio/ogg' || type === 'audio/opus' || type === 'application/ogg') return 'ogg';
  return 'unknown';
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

  const container = detectContainer(file);

  try {
    let tags: {
      title?: string;
      artist?: string;
      album?: string;
      albumArtist?: string;
      genre?: string;
      year?: number;
      trackNumber?: number;
      discNumber?: number;
      picture?: { mimeType: string; data: Uint8Array };
    };

    switch (container) {
      case 'mp3': {
        // ID3v2 lives at the start of the file — a small slice is enough
        // for the tag header + typical frame sizes, so we don't need to
        // read the whole (possibly 10+ MB) file just to get metadata.
        const headSlice = await file.slice(0, 1024 * 1024).arrayBuffer();
        tags = parseId3v2(headSlice);
        break;
      }
      case 'mp4':
        tags = await parseMp4Tags(file);
        break;
      case 'flac':
        tags = await parseFlacTags(file);
        break;
      case 'ogg':
        tags = await parseOggTags(file);
        break;
      default:
        // Raw/unwrapped formats (e.g. plain WAV, unwrapped ADTS .aac) don't
        // carry a tag format this reader supports. Playback is unaffected
        // — only the fields that would come from embedded tags fall back
        // to the filename.
        return base;
    }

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
