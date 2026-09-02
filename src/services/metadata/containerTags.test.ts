import { describe, it, expect } from 'vitest';
import { parseMp4Tags } from './mp4';
import { parseFlacTags } from './flac';
import { parseOggTags } from './ogg';

function u32be(n: number): Uint8Array {
  return new Uint8Array([(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff]);
}
function u32le(n: number): Uint8Array {
  return new Uint8Array([n & 0xff, (n >>> 8) & 0xff, (n >>> 16) & 0xff, (n >>> 24) & 0xff]);
}
function concatBytes(...parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, p) => sum + p.length, 0);
  const out = new Uint8Array(total);
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}
function ascii(s: string): Uint8Array {
  return new Uint8Array([...s].map((c) => c.charCodeAt(0)));
}
/** TS 5.7+ types a plain `Uint8Array` return annotation as
 * `Uint8Array<ArrayBufferLike>`, which `File`'s `BlobPart` (which wants
 * `ArrayBufferView<ArrayBuffer>`) rejects even though the buffer is a
 * concrete ArrayBuffer at runtime. Route every fixture through here
 * instead of calling `new File([bytes], ...)` directly. */
function toFile(bytes: Uint8Array, name: string, type: string): File {
  return new File([bytes as unknown as ArrayBuffer], name, { type });
}

// ---- MP4 fixture helpers ----
function box(type: string, payload: Uint8Array): Uint8Array {
  const size = 8 + payload.length;
  return concatBytes(u32be(size), ascii(type), payload);
}
function dataAtom(flags: number, payload: Uint8Array): Uint8Array {
  const versionFlags = new Uint8Array([0, (flags >> 16) & 0xff, (flags >> 8) & 0xff, flags & 0xff]);
  const reserved = new Uint8Array(4);
  return box('data', concatBytes(versionFlags, reserved, payload));
}
function textAtom(type: string, text: string): Uint8Array {
  return box(type, dataAtom(1, new TextEncoder().encode(text)));
}
const fakeCover = concatBytes(new Uint8Array([0xff, 0xd8]), new Uint8Array(200).fill(0xab));

describe('parseMp4Tags', () => {
  it('reads title/artist/album/album-artist and cover art from ilst atoms', async () => {
    const ilst = box(
      'ilst',
      concatBytes(
        textAtom('\u00a9nam', 'Test Title'),
        textAtom('\u00a9ART', 'Test Artist'),
        textAtom('\u00a9alb', 'Test Album'),
        textAtom('aART', 'Test Album Artist'),
        box('covr', dataAtom(13, fakeCover)),
      ),
    );
    const meta = box('meta', concatBytes(new Uint8Array(4), ilst)); // fullbox version/flags header
    const moov = box('moov', box('udta', meta));
    const fileBytes = concatBytes(box('ftyp', ascii('M4A mp42isom')), moov, box('mdat', new Uint8Array(1000)));
    const file = toFile(fileBytes, 'test.m4a', 'audio/mp4');

    const tags = await parseMp4Tags(file);
    expect(tags.title).toBe('Test Title');
    expect(tags.artist).toBe('Test Artist');
    expect(tags.album).toBe('Test Album');
    expect(tags.albumArtist).toBe('Test Album Artist');
    expect(tags.picture?.mimeType).toBe('image/jpeg');
    expect(tags.picture?.data.length).toBe(fakeCover.length);
  });

  it('falls back to a bare meta offset when the fullbox header is missing', async () => {
    const trkn = box('trkn', dataAtom(0, new Uint8Array([0, 0, 0, 7, 0, 12, 0, 0])));
    const ilst = box('ilst', concatBytes(textAtom('\u00a9nam', 'Track2'), trkn));
    const meta = box('meta', ilst); // non-conformant: no version/flags header
    const moov = box('moov', box('udta', meta));
    const file = toFile(concatBytes(moov, new Uint8Array(100)), 'test2.m4a', 'audio/mp4');

    const tags = await parseMp4Tags(file);
    expect(tags.title).toBe('Track2');
    expect(tags.trackNumber).toBe(7);
  });

  it('returns no tags for a file with no moov/udta/meta/ilst chain', async () => {
    const file = toFile(new Uint8Array(64), 'plain.m4a', 'audio/mp4');
    const tags = await parseMp4Tags(file);
    expect(tags.title).toBeUndefined();
    expect(tags.picture).toBeUndefined();
  });
});

// ---- FLAC fixture helpers ----
function vorbisCommentBlock(vendor: string, comments: string[]): Uint8Array {
  const vendorBytes = new TextEncoder().encode(vendor);
  const parts: Uint8Array[] = [u32le(vendorBytes.length), vendorBytes, u32le(comments.length)];
  for (const c of comments) {
    const cb = new TextEncoder().encode(c);
    parts.push(u32le(cb.length), cb);
  }
  return concatBytes(...parts);
}
function flacBlock(type: number, isLast: boolean, data: Uint8Array): Uint8Array {
  const header = new Uint8Array([
    (isLast ? 0x80 : 0) | (type & 0x7f),
    (data.length >> 16) & 0xff,
    (data.length >> 8) & 0xff,
    data.length & 0xff,
  ]);
  return concatBytes(header, data);
}
function flacPictureBlock(): Uint8Array {
  const mime = ascii('image/jpeg');
  const imgData = concatBytes(new Uint8Array([0xff, 0xd8]), new Uint8Array(200).fill(0xcd));
  return concatBytes(
    u32be(3),
    u32be(mime.length), mime,
    u32be(0), // description length
    u32be(500), u32be(500), u32be(24), u32be(0),
    u32be(imgData.length), imgData,
  );
}

describe('parseFlacTags', () => {
  it('reads Vorbis comments and the PICTURE block', async () => {
    const streamInfo = flacBlock(0, false, new Uint8Array(34));
    const vc = flacBlock(4, false, vorbisCommentBlock('vendor', ['TITLE=FLAC Title', 'ARTIST=FLAC Artist', 'TRACKNUMBER=3']));
    const pic = flacBlock(6, true, flacPictureBlock());
    const fileBytes = concatBytes(ascii('fLaC'), streamInfo, vc, pic, new Uint8Array(500));
    const file = toFile(fileBytes, 'test.flac', 'audio/flac');

    const tags = await parseFlacTags(file);
    expect(tags.title).toBe('FLAC Title');
    expect(tags.artist).toBe('FLAC Artist');
    expect(tags.trackNumber).toBe(3);
    expect(tags.picture?.data.length).toBe(206);
  });

  it('returns no tags for a file without the fLaC magic', async () => {
    const file = toFile(new Uint8Array(64), 'not-flac.flac', 'audio/flac');
    const tags = await parseFlacTags(file);
    expect(tags.title).toBeUndefined();
  });
});

// ---- Ogg fixture helpers ----
function oggPage(serial: number, seqNum: number, headerType: number, packets: Uint8Array[]): Uint8Array {
  const segments: number[] = [];
  const payloadParts: Uint8Array[] = [];
  for (const p of packets) {
    let remaining = p.length;
    while (remaining >= 255) {
      segments.push(255);
      remaining -= 255;
    }
    segments.push(remaining);
    payloadParts.push(p);
  }
  const payload = concatBytes(...payloadParts);
  const header = new Uint8Array(27);
  header.set(ascii('OggS'), 0);
  header[5] = headerType;
  const serialBytes = u32le(serial);
  header.set(serialBytes, 14);
  const seqBytes = u32le(seqNum);
  header.set(seqBytes, 18);
  header[26] = segments.length;
  return concatBytes(header, new Uint8Array(segments), payload);
}

describe('parseOggTags', () => {
  it('reads Vorbis comments from an Ogg Vorbis stream', async () => {
    const identPacket = concatBytes(new Uint8Array([0x01]), ascii('vorbis'), new Uint8Array(20));
    const commentPacket = concatBytes(
      new Uint8Array([0x03]),
      ascii('vorbis'),
      vorbisCommentBlock('vendor', ['TITLE=Ogg Title', 'ARTIST=Ogg Artist']),
    );
    const fileBytes = concatBytes(oggPage(1, 0, 0x02, [identPacket]), oggPage(1, 1, 0x00, [commentPacket]));
    const file = toFile(fileBytes, 'test.ogg', 'audio/ogg');

    const tags = await parseOggTags(file);
    expect(tags.title).toBe('Ogg Title');
    expect(tags.artist).toBe('Ogg Artist');
  });

  it('reads comments from an Ogg Opus stream (OpusTags header)', async () => {
    const identPacket = concatBytes(ascii('OpusHead'), new Uint8Array(11));
    const commentPacket = concatBytes(ascii('OpusTags'), vorbisCommentBlock('vendor', ['TITLE=Opus Title']));
    const fileBytes = concatBytes(oggPage(2, 0, 0x02, [identPacket]), oggPage(2, 1, 0x00, [commentPacket]));
    const file = toFile(fileBytes, 'test.opus', 'audio/opus');

    const tags = await parseOggTags(file);
    expect(tags.title).toBe('Opus Title');
  });
});
