/**
 * Shared parsing for the two tag formats used by FLAC and Ogg
 * (Vorbis/Opus): the "Vorbis comment" key=value block, and the FLAC
 * "PICTURE" metadata block that a comment can embed (base64, under the
 * METADATA_BLOCK_PICTURE key) for cover art in Ogg files.
 *
 * Both FLAC's native PICTURE block and Ogg's METADATA_BLOCK_PICTURE use
 * the exact same big-endian binary layout, so `parseFlacPictureBlock` is
 * reused by both container parsers.
 */
import { u32be, u32le, utf8, base64ToBytes } from './binaryUtils';

export interface VorbisComments {
  comments: Record<string, string>;
  picture?: { mimeType: string; data: Uint8Array };
}

/** Parses a FLAC-style PICTURE block (big-endian), used both as FLAC's own
 * METADATA_BLOCK type 6 and as the payload of Ogg's base64
 * METADATA_BLOCK_PICTURE comment. */
export function parseFlacPictureBlock(bytes: Uint8Array): { mimeType: string; data: Uint8Array } | null {
  try {
    let offset = 4; // picture type, unused here
    const mimeLength = u32be(bytes, offset);
    offset += 4;
    const mimeType = utf8(bytes.subarray(offset, offset + mimeLength)) || 'image/jpeg';
    offset += mimeLength;
    const descLength = u32be(bytes, offset);
    offset += 4 + descLength;
    offset += 16; // width, height, colorDepth, colorsUsed (4 bytes each)
    const dataLength = u32be(bytes, offset);
    offset += 4;
    const data = bytes.subarray(offset, offset + dataLength);
    if (data.length < 100) return null; // implausibly small, likely mis-parsed
    return { mimeType, data };
  } catch {
    return null;
  }
}

/** Parses a Vorbis comment block: little-endian vendor string, then a
 * count-prefixed list of "KEY=VALUE" strings. Shared verbatim by FLAC's
 * VORBIS_COMMENT metadata block and by Ogg Vorbis/Opus comment headers
 * (Opus's "OpusTags" header uses this same layout after its 8-byte magic). */
export function parseVorbisComments(bytes: Uint8Array): VorbisComments {
  const comments: Record<string, string> = {};
  let picture: { mimeType: string; data: Uint8Array } | undefined;

  try {
    let offset = 0;
    const vendorLength = u32le(bytes, offset);
    offset += 4 + vendorLength;

    const commentCount = u32le(bytes, offset);
    offset += 4;

    for (let i = 0; i < commentCount && offset + 4 <= bytes.length; i++) {
      const len = u32le(bytes, offset);
      offset += 4;
      if (len < 0 || offset + len > bytes.length) break;
      const entry = utf8(bytes.subarray(offset, offset + len));
      offset += len;

      const eq = entry.indexOf('=');
      if (eq === -1) continue;
      const key = entry.slice(0, eq).toUpperCase();
      const value = entry.slice(eq + 1);

      if (key === 'METADATA_BLOCK_PICTURE') {
        if (!picture) {
          const decoded = base64ToBytes(value);
          picture = parseFlacPictureBlock(decoded) ?? undefined;
        }
        continue;
      }
      if (!comments[key]) comments[key] = value;
    }
  } catch {
    // Return whatever was parsed before the failure — partial tags beat none.
  }

  return { comments, picture };
}
