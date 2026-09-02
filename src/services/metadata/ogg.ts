/**
 * Minimal Ogg tag reader, for both Ogg Vorbis and Ogg Opus (the two audio
 * codecs actually shipped in an .ogg/.oga/.opus container).
 *
 * Ogg splits data into pages, and packets are laced across pages via a
 * per-page segment table (any segment of exactly 255 bytes means "the
 * packet continues in the next segment/page"). The first packet of the
 * stream is always the identification header (used only to tell Vorbis
 * from Opus); the second is the comment header, which reuses the same
 * "Vorbis comment" key=value layout in both codecs and is where our tags
 * and (optionally) cover art live. We stop reading as soon as that second
 * packet is fully assembled, so a typical file only costs a handful of
 * small `File.slice` reads regardless of overall length.
 */
import { asciiAt } from './binaryUtils';
import { parseVorbisComments } from './vorbisComment';

export interface OggTags {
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

const MAX_PAGES = 500;
const MAX_BYTES_SCANNED = 20 * 1024 * 1024; // cover art comments can be large

function concat(chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((sum, c) => sum + c.length, 0);
  const out = new Uint8Array(total);
  let o = 0;
  for (const c of chunks) {
    out.set(c, o);
    o += c.length;
  }
  return out;
}

/** Reads the first `maxPackets` packets of the (first) logical bitstream
 * in an Ogg file. */
async function readOggPackets(file: File, maxPackets: number): Promise<Uint8Array[]> {
  const packets: Uint8Array[] = [];
  let pending: Uint8Array[] = [];
  let offset = 0;

  for (let page = 0; page < MAX_PAGES && offset < MAX_BYTES_SCANNED && offset + 27 <= file.size; page++) {
    const head = new Uint8Array(await file.slice(offset, offset + 27).arrayBuffer());
    if (asciiAt(head, 0, 4) !== 'OggS') break;

    const segmentCount = head[26];
    const table = new Uint8Array(await file.slice(offset + 27, offset + 27 + segmentCount).arrayBuffer());
    const payloadStart = offset + 27 + segmentCount;
    const payloadLength = table.reduce((sum, v) => sum + v, 0);
    const payload = new Uint8Array(await file.slice(payloadStart, payloadStart + payloadLength).arrayBuffer());

    let segIndex = 0;
    let payloadOffset = 0;
    while (segIndex < segmentCount) {
      let runLength = 0;
      let sawShortSegment = false;
      let runStart = segIndex;
      while (segIndex < segmentCount) {
        const v = table[segIndex];
        runLength += v;
        segIndex++;
        if (v < 255) {
          sawShortSegment = true;
          break;
        }
      }
      const chunk = payload.subarray(payloadOffset, payloadOffset + runLength);
      payloadOffset += runLength;
      pending.push(chunk);

      if (sawShortSegment) {
        packets.push(concat(pending));
        pending = [];
        if (packets.length >= maxPackets) return packets;
      }
      if (segIndex === runStart) break; // safety: no progress made
    }

    offset = payloadStart + payloadLength;
  }

  return packets;
}

export async function parseOggTags(file: File): Promise<OggTags> {
  const tags: OggTags = {};
  try {
    const packets = await readOggPackets(file, 2);
    const [identification, commentPacket] = packets;
    if (!identification || !commentPacket) return tags;

    let commentOffset: number;
    if (identification[0] === 0x01 && asciiAt(identification, 1, 6) === 'vorbis') {
      commentOffset = 7; // 1-byte packet type + "vorbis"
    } else if (asciiAt(identification, 0, 8) === 'OpusHead') {
      commentOffset = 8; // "OpusTags" magic on the comment packet itself
    } else {
      return tags; // unrecognized codec
    }

    const { comments, picture } = parseVorbisComments(commentPacket.subarray(commentOffset));
    tags.title = comments.TITLE;
    tags.artist = comments.ARTIST;
    tags.album = comments.ALBUM;
    tags.albumArtist = comments.ALBUMARTIST || comments['ALBUM ARTIST'];
    tags.genre = comments.GENRE;
    const rawYear = comments.DATE || comments.YEAR;
    const year = rawYear ? parseInt(rawYear.slice(0, 4), 10) : NaN;
    tags.year = Number.isFinite(year) ? year : undefined;
    const rawTrack = comments.TRACKNUMBER;
    const trackNumber = rawTrack ? parseInt(rawTrack, 10) : NaN;
    tags.trackNumber = Number.isFinite(trackNumber) ? trackNumber : undefined;
    const rawDisc = comments.DISCNUMBER;
    const discNumber = rawDisc ? parseInt(rawDisc, 10) : NaN;
    tags.discNumber = Number.isFinite(discNumber) ? discNumber : undefined;
    tags.picture = picture;
  } catch {
    // Fall through with whatever was parsed before the failure.
  }
  return tags;
}
