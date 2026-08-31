/**
 * Minimal ID3v2.2/2.3/2.4 tag reader.
 *
 * We only read the handful of frames the app actually displays (title,
 * artist, album, album artist, genre, year, track/disc number, embedded
 * picture). This intentionally does not aim to be a complete ID3 library —
 * for anything it can't parse, the importer falls back to the filename
 * (see services/metadata/extract.ts), which is always safe and never
 * fabricates data.
 */

export interface Id3Tags {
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

const FRAME_MAP_V23: Record<string, keyof Id3Tags> = {
  TIT2: 'title',
  TPE1: 'artist',
  TALB: 'album',
  TPE2: 'albumArtist',
  TCON: 'genre',
  TYER: 'year',
  TDRC: 'year',
  TRCK: 'trackNumber',
  TPOS: 'discNumber',
};

// ID3v2.2 uses 3-character frame ids.
const FRAME_MAP_V22: Record<string, keyof Id3Tags> = {
  TT2: 'title',
  TP1: 'artist',
  TAL: 'album',
  TP2: 'albumArtist',
  TCO: 'genre',
  TYE: 'year',
  TRK: 'trackNumber',
  TPA: 'discNumber',
};

function readSyncSafeInt(bytes: Uint8Array, offset: number): number {
  return (
    (bytes[offset] << 21) | (bytes[offset + 1] << 14) | (bytes[offset + 2] << 7) | bytes[offset + 3]
  );
}

function decodeTextFrame(bytes: Uint8Array): string {
  if (bytes.length === 0) return '';
  const encodingByte = bytes[0];
  const rest = bytes.subarray(1);
  try {
    if (encodingByte === 0) {
      return new TextDecoder('iso-8859-1').decode(rest).replace(/\0+$/, '').trim();
    }
    if (encodingByte === 1 || encodingByte === 2) {
      // UTF-16 with or without explicit BOM.
      return new TextDecoder('utf-16').decode(rest).replace(/\0+$/, '').trim();
    }
    return new TextDecoder('utf-8').decode(rest).replace(/\0+$/, '').trim();
  } catch {
    return '';
  }
}

function parsePictureFrameV2(bytes: Uint8Array): Id3Tags['picture'] | undefined {
  try {
    // APIC (v2.3/2.4): [encoding(1)][mime(0-terminated)][pic type(1)][desc(0-terminated)][data...]
    let offset = 1;
    const mimeEnd = bytes.indexOf(0, offset);
    if (mimeEnd === -1) return undefined;
    const mimeType = new TextDecoder('iso-8859-1').decode(bytes.subarray(offset, mimeEnd)) || 'image/jpeg';
    offset = mimeEnd + 1;
    offset += 1; // picture type byte
    // description may be null-terminated in 1 or 2 bytes depending on encoding;
    // we scan for a single 0x00 which works for the common iso-8859-1/utf-8 case
    // and is good enough for a best-effort extractor.
    const descEnd = bytes.indexOf(0, offset);
    offset = descEnd === -1 ? offset : descEnd + 1;
    const data = bytes.subarray(offset);
    if (data.length < 100) return undefined; // implausibly small, likely mis-parsed
    return { mimeType, data };
  } catch {
    return undefined;
  }
}

export function parseId3v2(buffer: ArrayBuffer): Id3Tags {
  const bytes = new Uint8Array(buffer);
  const tags: Id3Tags = {};

  if (bytes.length < 10 || bytes[0] !== 0x49 || bytes[1] !== 0x44 || bytes[2] !== 0x33) {
    return tags; // no "ID3" header
  }

  const majorVersion = bytes[3];
  const flags = bytes[5];
  const tagSize = readSyncSafeInt(bytes, 6);
  let offset = 10;

  const hasExtendedHeader = (flags & 0x40) !== 0;
  if (hasExtendedHeader && majorVersion >= 3) {
    const extSize =
      majorVersion === 4
        ? readSyncSafeInt(bytes, offset)
        : (bytes[offset] << 24) | (bytes[offset + 1] << 16) | (bytes[offset + 2] << 8) | bytes[offset + 3];
    offset += extSize + (majorVersion === 4 ? 0 : 4);
  }

  const tagEnd = Math.min(bytes.length, 10 + tagSize);
  const frameHeaderSize = majorVersion === 2 ? 6 : 10;
  const idSize = majorVersion === 2 ? 3 : 4;

  while (offset + frameHeaderSize <= tagEnd) {
    let frameId: string;
    let frameSize: number;

    if (majorVersion === 2) {
      frameId = String.fromCharCode(bytes[offset], bytes[offset + 1], bytes[offset + 2]);
      frameSize = (bytes[offset + 3] << 16) | (bytes[offset + 4] << 8) | bytes[offset + 5];
    } else {
      frameId = String.fromCharCode(bytes[offset], bytes[offset + 1], bytes[offset + 2], bytes[offset + 3]);
      frameSize =
        majorVersion === 4
          ? readSyncSafeInt(bytes, offset + 4)
          : (bytes[offset + 4] << 24) | (bytes[offset + 5] << 16) | (bytes[offset + 6] << 8) | bytes[offset + 7];
    }

    if (!frameId.trim() || frameSize <= 0 || frameSize > tagEnd - offset - frameHeaderSize) break;

    const frameStart = offset + frameHeaderSize;
    const frameBytes = bytes.subarray(frameStart, frameStart + frameSize);

    if (frameId === 'APIC' || frameId === 'PIC') {
      const pic = parsePictureFrameV2(frameBytes);
      if (pic) tags.picture = pic;
    } else {
      const mapKey = majorVersion === 2 ? FRAME_MAP_V22[frameId] : FRAME_MAP_V23[frameId];
      if (mapKey) {
        const text = decodeTextFrame(frameBytes);
        if (text) {
          if (mapKey === 'year') {
            const year = parseInt(text.slice(0, 4), 10);
            if (!Number.isNaN(year)) tags.year = year;
          } else if (mapKey === 'trackNumber' || mapKey === 'discNumber') {
            const num = parseInt(text.split('/')[0], 10);
            if (!Number.isNaN(num)) tags[mapKey] = num;
          } else {
            (tags as Record<string, string>)[mapKey] = text;
          }
        }
      }
    }

    offset = frameStart + frameSize;
  }

  return tags;
}
