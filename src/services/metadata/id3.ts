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

/**
 * Reverses ID3's "unsynchronisation" scheme: writers insert a $00 byte after
 * every $FF to guarantee no byte sequence in the tag can be mistaken for an
 * MPEG sync signal. Embedded JPEG artwork is full of $FF bytes (JPEG marker
 * codes), so any tag written with unsynchronisation on (the whole-tag flag
 * in ID3v2.2/2.3, or the per-frame flag in ID3v2.4) has extra $00 bytes
 * padded into the picture data. Skipping this step is why some covers came
 * out missing or visibly corrupted while plain text frames mostly still
 * "worked" (trailing nulls got trimmed anyway).
 */
function removeUnsynchronization(bytes: Uint8Array): Uint8Array {
  let hasPattern = false;
  for (let i = 0; i < bytes.length - 1; i++) {
    if (bytes[i] === 0xff && bytes[i + 1] === 0x00) {
      hasPattern = true;
      break;
    }
  }
  if (!hasPattern) return bytes;

  const out = new Uint8Array(bytes.length);
  let o = 0;
  for (let i = 0; i < bytes.length; i++) {
    out[o++] = bytes[i];
    if (bytes[i] === 0xff && bytes[i + 1] === 0x00) {
      i++; // drop the padding $00 that follows an $FF
    }
  }
  return out.subarray(0, o);
}

/** Finds a text-frame string terminator: a single $00 for Latin-1/UTF-8
 * frames, but an aligned $00 $00 pair for UTF-16 frames (a lone $00 is
 * just the high byte of an ASCII character in UTF-16 and would truncate
 * the string early). */
function findTerminator(bytes: Uint8Array, offset: number, isUtf16: boolean): number {
  if (!isUtf16) return bytes.indexOf(0, offset);
  let i = offset;
  while (i + 1 < bytes.length) {
    if (bytes[i] === 0 && bytes[i + 1] === 0) return i;
    i += 2;
  }
  return -1;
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

const V2_IMAGE_FORMAT_MIME: Record<string, string> = {
  JPG: 'image/jpeg',
  PNG: 'image/png',
  GIF: 'image/gif',
  BMP: 'image/bmp',
};

function parsePictureFrameV2(bytes: Uint8Array, isLegacyPicFrame: boolean): Id3Tags['picture'] | undefined {
  try {
    const encodingByte = bytes[0];
    const isUtf16 = encodingByte === 1 || encodingByte === 2;
    let offset = 1;
    let mimeType: string;

    if (isLegacyPicFrame) {
      // PIC (v2.2): [encoding(1)][image format, 3 chars, NOT terminated][pic type(1)][desc(term)][data...]
      const formatCode = new TextDecoder('iso-8859-1').decode(bytes.subarray(offset, offset + 3)).toUpperCase();
      mimeType = V2_IMAGE_FORMAT_MIME[formatCode] || 'image/jpeg';
      offset += 3;
    } else {
      // APIC (v2.3/2.4): [encoding(1)][mime(0-terminated)][pic type(1)][desc(term)][data...]
      const mimeEnd = bytes.indexOf(0, offset);
      if (mimeEnd === -1) return undefined;
      mimeType = new TextDecoder('iso-8859-1').decode(bytes.subarray(offset, mimeEnd)) || 'image/jpeg';
      offset = mimeEnd + 1;
    }

    offset += 1; // picture type byte

    const descEnd = findTerminator(bytes, offset, isUtf16);
    offset = descEnd === -1 ? offset : descEnd + (isUtf16 ? 2 : 1);

    const data = bytes.subarray(offset);
    if (data.length < 100) return undefined; // implausibly small, likely mis-parsed
    return { mimeType, data };
  } catch {
    return undefined;
  }
}

export function parseId3v2(buffer: ArrayBuffer): Id3Tags {
  const rawBytes = new Uint8Array(buffer);
  const tags: Id3Tags = {};

  if (rawBytes.length < 10 || rawBytes[0] !== 0x49 || rawBytes[1] !== 0x44 || rawBytes[2] !== 0x33) {
    return tags; // no "ID3" header
  }

  const majorVersion = rawBytes[3];
  const headerFlags = rawBytes[5];
  const tagSize = readSyncSafeInt(rawBytes, 6);
  const rawTagEnd = Math.min(rawBytes.length, 10 + tagSize);

  // Tag-level unsynchronisation (ID3v2.2/2.3; some v2.4 writers still set
  // it too) applies to everything from byte 10 onward, so undo it once,
  // up front, on its own buffer — frame offsets below are computed
  // against this de-synced buffer, not the raw file bytes.
  const globalUnsync = (headerFlags & 0x80) !== 0;
  let bytes: Uint8Array = rawBytes.subarray(10, rawTagEnd);
  if (globalUnsync) {
    bytes = removeUnsynchronization(bytes);
  }

  let offset = 0;
  const tagEnd = bytes.length;

  const hasExtendedHeader = (headerFlags & 0x40) !== 0;
  if (hasExtendedHeader && majorVersion >= 3) {
    const extSize =
      majorVersion === 4
        ? readSyncSafeInt(bytes, offset)
        : (bytes[offset] << 24) | (bytes[offset + 1] << 16) | (bytes[offset + 2] << 8) | bytes[offset + 3];
    offset += extSize + (majorVersion === 4 ? 0 : 4);
  }

  const frameHeaderSize = majorVersion === 2 ? 6 : 10;

  while (offset + frameHeaderSize <= tagEnd) {
    let frameId: string;
    let frameSize: number;
    let formatFlags = 0;

    if (majorVersion === 2) {
      frameId = String.fromCharCode(bytes[offset], bytes[offset + 1], bytes[offset + 2]);
      frameSize = (bytes[offset + 3] << 16) | (bytes[offset + 4] << 8) | bytes[offset + 5];
    } else {
      frameId = String.fromCharCode(bytes[offset], bytes[offset + 1], bytes[offset + 2], bytes[offset + 3]);
      frameSize =
        majorVersion === 4
          ? readSyncSafeInt(bytes, offset + 4)
          : (bytes[offset + 4] << 24) | (bytes[offset + 5] << 16) | (bytes[offset + 6] << 8) | bytes[offset + 7];
      formatFlags = bytes[offset + 9];
    }

    if (!frameId.trim() || frameSize <= 0 || frameSize > tagEnd - offset - frameHeaderSize) break;

    const frameStart = offset + frameHeaderSize;
    let frameBytes: Uint8Array = bytes.subarray(frameStart, frameStart + frameSize);

    if (majorVersion === 4 && formatFlags) {
      const hasGroupId = (formatFlags & 0x40) !== 0;
      const isCompressed = (formatFlags & 0x08) !== 0;
      const isEncrypted = (formatFlags & 0x04) !== 0;
      const frameUnsync = (formatFlags & 0x02) !== 0;
      const hasDataLengthIndicator = (formatFlags & 0x01) !== 0;

      if (isCompressed || isEncrypted) {
        // Not supported by this minimal reader — skip rather than parse garbage.
        offset = frameStart + frameSize;
        continue;
      }
      if (hasGroupId) frameBytes = frameBytes.subarray(1);
      if (hasDataLengthIndicator) frameBytes = frameBytes.subarray(4);
      if (frameUnsync) frameBytes = removeUnsynchronization(frameBytes);
    }

    if (frameId === 'APIC' || frameId === 'PIC') {
      const pic = parsePictureFrameV2(frameBytes, frameId === 'PIC');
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
