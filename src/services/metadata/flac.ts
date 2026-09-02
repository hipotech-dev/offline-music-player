/**
 * Minimal FLAC tag reader: reads the metadata-block chain that follows the
 * "fLaC" magic for a VORBIS_COMMENT block (title/artist/album/etc.) and a
 * PICTURE block (cover art), skipping every other block type without
 * loading it. Metadata blocks always precede the compressed audio frames,
 * so this only ever reads a small prefix of the file — never the whole
 * (possibly huge) stream.
 */
import { asciiAt } from './binaryUtils';
import { parseVorbisComments, parseFlacPictureBlock } from './vorbisComment';

export interface FlacTags {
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

const BLOCK_TYPE_VORBIS_COMMENT = 4;
const BLOCK_TYPE_PICTURE = 6;
const MAX_BLOCKS = 64;

function pick(comments: Record<string, string>, ...keys: string[]): string | undefined {
  for (const key of keys) {
    if (comments[key]) return comments[key];
  }
  return undefined;
}

export async function parseFlacTags(file: File): Promise<FlacTags> {
  const tags: FlacTags = {};
  try {
    const magic = new Uint8Array(await file.slice(0, 4).arrayBuffer());
    if (asciiAt(magic, 0, 4) !== 'fLaC') return tags;

    let offset = 4;
    for (let i = 0; i < MAX_BLOCKS && offset + 4 <= file.size; i++) {
      const header = new Uint8Array(await file.slice(offset, offset + 4).arrayBuffer());
      const isLast = (header[0] & 0x80) !== 0;
      const blockType = header[0] & 0x7f;
      const blockLength = ((header[1] << 16) | (header[2] << 8) | header[3]) >>> 0;
      const blockStart = offset + 4;

      if (blockType === BLOCK_TYPE_VORBIS_COMMENT) {
        const body = new Uint8Array(await file.slice(blockStart, blockStart + blockLength).arrayBuffer());
        const { comments } = parseVorbisComments(body);
        tags.title = pick(comments, 'TITLE');
        tags.artist = pick(comments, 'ARTIST');
        tags.album = pick(comments, 'ALBUM');
        tags.albumArtist = pick(comments, 'ALBUMARTIST', 'ALBUM ARTIST');
        tags.genre = pick(comments, 'GENRE');
        const rawYear = pick(comments, 'DATE', 'YEAR');
        const year = rawYear ? parseInt(rawYear.slice(0, 4), 10) : NaN;
        tags.year = Number.isFinite(year) ? year : undefined;
        const rawTrack = pick(comments, 'TRACKNUMBER');
        const trackNumber = rawTrack ? parseInt(rawTrack, 10) : NaN;
        tags.trackNumber = Number.isFinite(trackNumber) ? trackNumber : undefined;
        const rawDisc = pick(comments, 'DISCNUMBER');
        const discNumber = rawDisc ? parseInt(rawDisc, 10) : NaN;
        tags.discNumber = Number.isFinite(discNumber) ? discNumber : undefined;
      } else if (blockType === BLOCK_TYPE_PICTURE && !tags.picture) {
        const body = new Uint8Array(await file.slice(blockStart, blockStart + blockLength).arrayBuffer());
        tags.picture = parseFlacPictureBlock(body) ?? undefined;
      }

      if (isLast) break;
      offset = blockStart + blockLength;
    }
  } catch {
    // Fall through with whatever was parsed before the failure.
  }
  return tags;
}
