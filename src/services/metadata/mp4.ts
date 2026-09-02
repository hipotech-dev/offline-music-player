/**
 * Minimal MP4/M4A ("iTunes-style") tag reader.
 *
 * M4A/AAC/MP4 files store metadata as nested boxes: moov -> udta -> meta ->
 * ilst, with one child atom per tag (e.g. "\xa9nam" for title) wrapping a
 * "data" box that holds the actual value. This intentionally reads only
 * the handful of atoms the app displays (title, artist, album, album
 * artist, genre, year, track/disc number, cover art) — anything it can't
 * find falls back to the filename, same as the ID3 reader.
 *
 * `moov` can sit anywhere in the file and, because embedded cover art
 * lives inside it, can be several MB — so rather than reading the whole
 * file we walk just the top-level box headers (8-16 bytes each) to find
 * where `moov` starts and how big it is, then read only that box.
 */
import { u32be, asciiAt, utf8, sniffImageMime } from './binaryUtils';

export interface Mp4Tags {
  title?: string;
  artist?: string;
  album?: string;
  albumArtist?: string;
  genre?: string;
  year?: number;
  trackNumber?: number;
  discNumber?: number;
  picture?: { mimeType: string; data: Uint8Array };
}

interface Box {
  type: string;
  /** Offset of this box's payload (i.e. right after its header). */
  start: number;
  end: number;
}

const MAX_TOP_LEVEL_BOXES = 256;
const MAX_MOOV_BYTES = 100 * 1024 * 1024; // sanity ceiling for a malformed/hostile file

/** Locates and reads the `moov` box by walking top-level box headers via
 * small `File.slice` reads, without pulling the (potentially huge) `mdat`
 * audio payload into memory. */
async function readMoovBox(file: File): Promise<Uint8Array | null> {
  const fileSize = file.size;
  let offset = 0;

  for (let i = 0; i < MAX_TOP_LEVEL_BOXES && offset + 8 <= fileSize; i++) {
    const header = new Uint8Array(await file.slice(offset, offset + 16).arrayBuffer());
    if (header.length < 8) break;

    let size = u32be(header, 0);
    const type = asciiAt(header, 4, 4);
    let headerSize = 8;

    if (size === 1) {
      if (header.length < 16) break;
      // 64-bit size — practically always small enough to fit in a JS number here.
      const high = u32be(header, 8);
      const low = u32be(header, 12);
      size = high * 2 ** 32 + low;
      headerSize = 16;
    } else if (size === 0) {
      size = fileSize - offset; // box extends to end of file
    }

    if (type === 'moov') {
      // Return only moov's *children* (skip its own box header) so callers
      // can treat the result as a flat range to search with `findBox`.
      const contentStart = offset + headerSize;
      const end = Math.min(fileSize, offset + size, offset + MAX_MOOV_BYTES);
      return new Uint8Array(await file.slice(contentStart, end).arrayBuffer());
    }

    if (size < headerSize) break; // malformed — avoid an infinite loop
    offset += size;
  }

  return null;
}

/** Walks sibling boxes within [start, end) of an in-memory buffer. */
function* iterateBoxes(bytes: Uint8Array, start: number, end: number): Generator<Box> {
  let offset = start;
  while (offset + 8 <= end) {
    let size = u32be(bytes, offset);
    const type = asciiAt(bytes, offset + 4, 4);
    let headerSize = 8;

    if (size === 1) {
      if (offset + 16 > end) return;
      const high = u32be(bytes, offset + 8);
      const low = u32be(bytes, offset + 12);
      size = high * 2 ** 32 + low;
      headerSize = 16;
    } else if (size === 0) {
      size = end - offset;
    }

    if (size < headerSize || offset + size > end) return; // malformed — stop

    yield { type, start: offset + headerSize, end: offset + size };
    offset += size;
  }
}

function findBox(bytes: Uint8Array, type: string, start: number, end: number): Box | null {
  for (const box of iterateBoxes(bytes, start, end)) {
    if (box.type === type) return box;
  }
  return null;
}

/** `meta` is a "full box" (has a 4-byte version/flags header before its
 * children) per spec, but a few non-conformant encoders omit it. Try the
 * spec-compliant offset first and fall back to a bare offset if nothing
 * parses there. */
function findIlst(bytes: Uint8Array, metaStart: number, metaEnd: number): Box | null {
  return (
    findBox(bytes, 'ilst', metaStart + 4, metaEnd) ?? findBox(bytes, 'ilst', metaStart, metaEnd)
  );
}

interface DataAtom {
  /** iTunes "data" box type flag: 1 = UTF-8 text, 13/14 = JPEG/PNG, 0/21 = integer. */
  flags: number;
  bytes: Uint8Array;
}

function readDataAtom(bytes: Uint8Array, parentStart: number, parentEnd: number): DataAtom | null {
  const dataBox = findBox(bytes, 'data', parentStart, parentEnd);
  if (!dataBox) return null;
  // data box payload = [version(1)+flags(3)][reserved(4)][value...]
  if (dataBox.end - dataBox.start < 8) return null;
  const flags = (bytes[dataBox.start] << 16) | (bytes[dataBox.start + 1] << 8) | bytes[dataBox.start + 2];
  return { flags, bytes: bytes.subarray(dataBox.start + 8, dataBox.end) };
}

function readTextTag(bytes: Uint8Array, box: Box): string | undefined {
  const data = readDataAtom(bytes, box.start, box.end);
  if (!data) return undefined;
  const text = utf8(data.bytes);
  return text || undefined;
}

function readIntPairTag(bytes: Uint8Array, box: Box): number | undefined {
  const data = readDataAtom(bytes, box.start, box.end);
  if (!data || data.bytes.length < 4) return undefined;
  // Layout: [reserved 2][index 2][total 2][reserved ...] — index is what we want.
  const value = (data.bytes[2] << 8) | data.bytes[3];
  return value > 0 ? value : undefined;
}

// Standard ID3v1/WinAmp genre list, referenced by MP4's numeric `gnre` atom
// (1-based index; index 0 is unused/reserved).
const ID3V1_GENRES = [
  'Blues', 'Classic Rock', 'Country', 'Dance', 'Disco', 'Funk', 'Grunge', 'Hip-Hop', 'Jazz', 'Metal',
  'New Age', 'Oldies', 'Other', 'Pop', 'R&B', 'Rap', 'Reggae', 'Rock', 'Techno', 'Industrial',
  'Alternative', 'Ska', 'Death Metal', 'Pranks', 'Soundtrack', 'Euro-Techno', 'Ambient', 'Trip-Hop', 'Vocal', 'Jazz+Funk',
  'Fusion', 'Trance', 'Classical', 'Instrumental', 'Acid', 'House', 'Game', 'Sound Clip', 'Gospel', 'Noise',
  'AlternRock', 'Bass', 'Soul', 'Punk', 'Space', 'Meditative', 'Instrumental Pop', 'Instrumental Rock', 'Ethnic', 'Gothic',
  'Darkwave', 'Techno-Industrial', 'Electronic', 'Pop-Folk', 'Eurodance', 'Dream', 'Southern Rock', 'Comedy', 'Cult', 'Gangsta',
  'Top 40', 'Christian Rap', 'Pop/Funk', 'Jungle', 'Native US', 'Cabaret', 'New Wave', 'Psychedelic', 'Rave', 'Showtunes',
  'Trailer', 'Lo-Fi', 'Tribal', 'Acid Punk', 'Acid Jazz', 'Polka', 'Retro', 'Musical', 'Rock & Roll', 'Hard Rock',
];

function readGenreIdTag(bytes: Uint8Array, box: Box): string | undefined {
  const data = readDataAtom(bytes, box.start, box.end);
  if (!data || data.bytes.length < 2) return undefined;
  const index = ((data.bytes[0] << 8) | data.bytes[1]) - 1;
  return ID3V1_GENRES[index];
}

function readCoverTag(bytes: Uint8Array, box: Box): { mimeType: string; data: Uint8Array } | undefined {
  const data = readDataAtom(bytes, box.start, box.end);
  if (!data || data.bytes.length < 100) return undefined;
  const mimeType = data.flags === 14 ? 'image/png' : data.flags === 13 ? 'image/jpeg' : sniffImageMime(data.bytes);
  return { mimeType, data: data.bytes };
}

export async function parseMp4Tags(file: File): Promise<Mp4Tags> {
  const tags: Mp4Tags = {};
  try {
    const moov = await readMoovBox(file);
    if (!moov) return tags;

    const udta = findBox(moov, 'udta', 0, moov.length);
    if (!udta) return tags;
    const meta = findBox(moov, 'meta', udta.start, udta.end);
    if (!meta) return tags;
    const ilst = findIlst(moov, meta.start, meta.end);
    if (!ilst) return tags;

    for (const atom of iterateBoxes(moov, ilst.start, ilst.end)) {
      switch (atom.type) {
        case '\u00a9nam':
          tags.title = readTextTag(moov, atom);
          break;
        case '\u00a9ART':
          tags.artist = readTextTag(moov, atom);
          break;
        case '\u00a9alb':
          tags.album = readTextTag(moov, atom);
          break;
        case 'aART':
          tags.albumArtist = readTextTag(moov, atom);
          break;
        case '\u00a9gen':
          tags.genre = readTextTag(moov, atom);
          break;
        case 'gnre':
          tags.genre = tags.genre ?? readGenreIdTag(moov, atom);
          break;
        case '\u00a9day': {
          const raw = readTextTag(moov, atom);
          const year = raw ? parseInt(raw.slice(0, 4), 10) : NaN;
          tags.year = Number.isFinite(year) ? year : undefined;
          break;
        }
        case 'trkn':
          tags.trackNumber = readIntPairTag(moov, atom);
          break;
        case 'disk':
          tags.discNumber = readIntPairTag(moov, atom);
          break;
        case 'covr':
          tags.picture = tags.picture ?? readCoverTag(moov, atom);
          break;
        default:
          break;
      }
    }
  } catch {
    // Fall through with whatever was parsed before the failure.
  }
  return tags;
}
