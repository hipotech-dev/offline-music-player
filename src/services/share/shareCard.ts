/**
 * Generates shareable "song cards" — a single PNG per track containing the
 * album art, full song details, and a HIPO Entertainment ownership
 * signature — and hands them off to whatever the platform offers for
 * getting an image out of this app: the native share sheet (any
 * installed app), or a plain file download ("Save").
 *
 * Everything here runs on-device via <canvas>; no network call is made and
 * no data leaves the device except through the share/save action the
 * person explicitly takes.
 */
import { getArtworkFullUrl } from '@/services/storage/artworkStore';
import { getAudioBlob } from '@/services/storage/audioBlobStore';
import { gradientForSeed, initialForSeed } from '@/utils/placeholderArt';
import { formatDuration } from '@/utils/format';
import type { Track } from '@/types/models';

const CARD_WIDTH = 1080;
// Tall enough to fit art + title + details panel + footer signature without
// any of those sections overlapping (see the layout math below — the
// footer is anchored to the details panel's bottom edge, not a fixed
// offset from this constant, but this still needs to be big enough that
// the anchored footer never runs off the bottom edge of the canvas).
const CARD_HEIGHT = 1460;

/** Ownership / attribution shown on every generated card — keep these two
 * in sync with whatever the business wants printed on shared artwork. */
export const SHARE_BRAND_NAME = 'HIPO Entertainment Co Ltd';
export const SHARE_BRAND_TAGLINE = 'Developed & property of HIPO Entertainment Co Ltd';
export const SHARE_BRAND_CONTACT = 'hipoalexander@yahoo.com';

export interface ShareCard {
  track: Track;
  blob: Blob;
  url: string;
  fileName: string;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load artwork'));
    img.src = src;
  });
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Draws `text` at (x, y), shrinking the font size until it fits `maxWidth`,
 * falling back to a truncated "…" ellipsis if it still won't fit at the
 * smallest allowed size. Keeps long song/album titles from overflowing or
 * overlapping the rest of the card. */
function fitText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  startPx: number,
  minPx: number,
  weight: string,
  family: string,
  align: CanvasTextAlign = 'left'
): void {
  let size = startPx;
  ctx.textAlign = align;
  ctx.font = `${weight} ${size}px ${family}`;
  while (ctx.measureText(text).width > maxWidth && size > minPx) {
    size -= 2;
    ctx.font = `${weight} ${size}px ${family}`;
  }
  let display = text;
  if (ctx.measureText(display).width > maxWidth) {
    while (display.length > 1 && ctx.measureText(`${display}…`).width > maxWidth) {
      display = display.slice(0, -1);
    }
    display = `${display}…`;
  }
  ctx.fillText(display, x, y);
}

function sanitizeFileName(name: string): string {
  return name.replace(/[\\/:*?"<>|]+/g, '').trim().slice(0, 80) || 'track';
}

/** Renders one track into a portrait PNG "song card": artwork, title,
 * artist, and a details panel (album, genre, year, duration), finished
 * with the HIPO Entertainment ownership signature in the footer. */
export async function renderTrackShareCard(track: Track): Promise<ShareCard> {
  const canvas = document.createElement('canvas');
  canvas.width = CARD_WIDTH;
  canvas.height = CARD_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas not supported');

  const family = '-apple-system, "SF Pro Display", "Segoe UI", system-ui, sans-serif';
  const seed = track.album || track.title || track.artist;
  const [c1, c2] = gradientForSeed(seed);

  // Background wash.
  const bg = ctx.createLinearGradient(0, 0, CARD_WIDTH, CARD_HEIGHT);
  bg.addColorStop(0, c1);
  bg.addColorStop(1, c2);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  // Subtle dark vignette so light artwork + white text both stay legible
  // regardless of the underlying gradient colors.
  const vignette = ctx.createRadialGradient(
    CARD_WIDTH / 2, CARD_HEIGHT * 0.42, CARD_WIDTH * 0.2,
    CARD_WIDTH / 2, CARD_HEIGHT * 0.55, CARD_WIDTH * 0.9
  );
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(0,0,0,0.45)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  // Album art panel.
  const artSize = 760;
  const artX = (CARD_WIDTH - artSize) / 2;
  const artY = 110;

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = 60;
  ctx.shadowOffsetY = 24;
  roundRect(ctx, artX, artY, artSize, artSize, 40);
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fill();
  ctx.restore();

  roundRect(ctx, artX, artY, artSize, artSize, 40);
  ctx.save();
  ctx.clip();

  let drewArtwork = false;
  if (track.artworkId) {
    try {
      const url = await getArtworkFullUrl(track.artworkId);
      if (url) {
        const img = await loadImage(url);
        const side = Math.min(img.width, img.height);
        const sx = (img.width - side) / 2;
        const sy = (img.height - side) / 2;
        ctx.drawImage(img, sx, sy, side, side, artX, artY, artSize, artSize);
        drewArtwork = true;
      }
    } catch {
      drewArtwork = false;
    }
  }
  if (!drewArtwork) {
    const artGrad = ctx.createLinearGradient(artX, artY, artX + artSize, artY + artSize);
    artGrad.addColorStop(0, c1);
    artGrad.addColorStop(1, c2);
    ctx.fillStyle = artGrad;
    ctx.fillRect(artX, artY, artSize, artSize);
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.font = `700 ${artSize * 0.4}px ${family}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(initialForSeed(seed), artX + artSize / 2, artY + artSize / 2 + 12);
  }
  ctx.restore();
  ctx.textBaseline = 'alphabetic';

  // Title + artist.
  const textX = CARD_WIDTH / 2;
  let cursorY = artY + artSize + 96;
  ctx.fillStyle = '#ffffff';
  fitText(ctx, track.title || track.fileName, textX, cursorY, CARD_WIDTH - 140, 58, 34, '700', family, 'center');

  cursorY += 58;
  ctx.fillStyle = 'rgba(255,255,255,0.82)';
  fitText(ctx, track.artist || 'Unknown Artist', textX, cursorY, CARD_WIDTH - 140, 38, 26, '500', family, 'center');

  // Details panel.
  const panelY = cursorY + 56;
  const panelH = 176;
  const panelX = 70;
  const panelW = CARD_WIDTH - panelX * 2;
  roundRect(ctx, panelX, panelY, panelW, panelH, 24);
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  ctx.fill();

  const details: Array<[string, string]> = [
    ['Album', track.album || '—'],
    ['Genre', track.genre || '—'],
    ['Year', track.year ? String(track.year) : '—'],
    ['Duration', formatDuration(track.duration)],
  ];
  const colW = panelW / 2;
  const rowH = panelH / 2;
  details.forEach(([label, value], i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const cx = panelX + col * colW + 44;
    const cyLabel = panelY + row * rowH + 46;
    const cyValue = panelY + row * rowH + 86;
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.font = `600 22px ${family}`;
    ctx.fillText(label.toUpperCase(), cx, cyLabel);
    ctx.fillStyle = '#ffffff';
    fitText(ctx, value, cx, cyValue, colW - 88, 30, 20, '600', family, 'left');
  });

  // Footer — ownership signature. Anchored below the details panel's own
  // bottom edge (rather than a fixed offset from CARD_HEIGHT) so the two
  // can never overlap even if the layout above this point changes.
  const footerGap = 54;
  const dividerY = panelY + panelH + footerGap;
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(panelX, dividerY);
  ctx.lineTo(CARD_WIDTH - panelX, dividerY);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.font = `700 24px ${family}`;
  ctx.fillText(`© ${new Date().getFullYear()} ${SHARE_BRAND_NAME}`, textX, dividerY + 38);

  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.font = `500 18px ${family}`;
  ctx.fillText(SHARE_BRAND_TAGLINE, textX, dividerY + 66);
  ctx.fillText(SHARE_BRAND_CONTACT, textX, dividerY + 90);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Failed to render card'))), 'image/png', 0.95);
  });

  const fileName = `${sanitizeFileName(track.artist ? `${track.artist} - ${track.title}` : track.title)}.png`;
  return { track, blob, url: URL.createObjectURL(blob), fileName };
}

export async function renderShareCards(tracks: Track[]): Promise<ShareCard[]> {
  const cards: ShareCard[] = [];
  // Sequential, not Promise.all: each render briefly holds a full-res
  // artwork bitmap in memory, and a multi-select share of a large batch
  // shouldn't try to decode dozens of those at once.
  for (const track of tracks) {
    cards.push(await renderTrackShareCard(track));
  }
  return cards;
}

export function revokeShareCards(cards: ShareCard[]): void {
  cards.forEach((c) => URL.revokeObjectURL(c.url));
}

/** Plain-text fallback (song details + ownership line) for platforms/paths
 * that can't take an image file — e.g. `navigator.share({ text })`, or a
 * "copy details" action. */
export function buildShareText(tracks: Track[]): string {
  const lines = tracks.map((t) => {
    const bits = [t.artist || 'Unknown Artist', t.album, t.year ? String(t.year) : null].filter(Boolean);
    return `${t.title || t.fileName} — ${bits.join(' · ')}`;
  });
  return [...lines, '', `Shared via Offline Music Player`, `${SHARE_BRAND_TAGLINE} · ${SHARE_BRAND_CONTACT}`].join('\n');
}

function filesFromCards(cards: ShareCard[]): File[] {
  return cards.map((c) => new File([c.blob], c.fileName, { type: 'image/png' }));
}

function sanitizeAudioFileName(track: Track): string {
  // Prefer the track's own file name (it already has the right extension
  // for its actual codec); fall back to a generated name from the
  // sanitized title if that's ever missing.
  if (track.fileName) return track.fileName;
  const ext = track.mimeType?.split('/')[1] || 'audio';
  return `${sanitizeFileName(track.artist ? `${track.artist} - ${track.title}` : track.title)}.${ext}`;
}

/** Reads each track's original audio bytes back out of on-device storage
 * and wraps them as a `File`, so the *song itself* — not just its cover
 * art card — can be attached to a share or a save-to-device action. Skips
 * (rather than throws on) any track whose audio can't be read, since one
 * missing file in a multi-select share shouldn't block the rest. */
export async function getShareAudioFiles(tracks: Track[]): Promise<File[]> {
  const files: File[] = [];
  for (const track of tracks) {
    try {
      const blob = await getAudioBlob(track.id);
      if (!blob) continue;
      const typedBlob = track.mimeType && blob.type !== track.mimeType ? new Blob([blob], { type: track.mimeType }) : blob;
      files.push(new File([typedBlob], sanitizeAudioFileName(track), { type: typedBlob.type || track.mimeType }));
    } catch {
      // Couldn't read this one's audio back out of storage — skip it and
      // let the rest of the share/save proceed.
    }
  }
  return files;
}

export type ShareResult = 'shared' | 'saved' | 'cancelled' | 'unsupported';

/** Tries, in order:
 *   1. native share sheet with the song's actual audio file(s) *and* the
 *      artwork card attached together (so the recipient gets the playable
 *      track, with the card as a bonus visual — not the other way around)
 *   2. native share sheet with just the audio file(s), if the platform
 *      balks at a mixed audio+image file set
 *   3. native share sheet with just the artwork card(s), if audio can't be
 *      attached at all (e.g. it couldn't be read back out of storage)
 *   4. native share sheet with text only
 * then gives up so the caller can fall back to a plain download ("Save to
 * Device"). Any platform reachable from the share sheet — Messages,
 * WhatsApp, Instagram, Mail, AirDrop, etc. — is fair game; this makes no
 * assumption about which one the person picks. */
export async function shareCards(cards: ShareCard[], tracks: Track[]): Promise<ShareResult> {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
    return 'unsupported';
  }

  const title =
    tracks.length === 1 ? tracks[0].title || tracks[0].fileName : `${tracks.length} songs from my library`;
  const text = buildShareText(tracks);
  const imageFiles = filesFromCards(cards);
  const audioFiles = await getShareAudioFiles(tracks);

  const attempts: File[][] = [];
  if (audioFiles.length > 0) attempts.push([...audioFiles, ...imageFiles]);
  if (audioFiles.length > 0) attempts.push(audioFiles);
  attempts.push(imageFiles);

  for (const files of attempts) {
    const payload: ShareData = { title, text, files };
    try {
      const canShareFiles = typeof navigator.canShare !== 'function' || navigator.canShare(payload);
      if (canShareFiles) {
        await navigator.share(payload);
        return 'shared';
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return 'cancelled';
      // Fall through and try the next, smaller attachment set.
    }
  }

  try {
    await navigator.share({ title, text });
    return 'shared';
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') return 'cancelled';
  }

  return 'unsupported';
}

/** Downloads every card as a PNG. Used both as the explicit "Save to
 * Device" action and as the automatic fallback when the platform has no
 * share sheet at all (most desktop browsers).
 *
 * Deliberately mints its own object URL from `card.blob` at click time
 * rather than reusing `card.url` (the one backing the preview `<img>`):
 * the caller typically closes the sheet right after calling this, and the
 * sheet revokes its preview URLs as soon as it closes. For a multi-select
 * save with staggered downloads, that revoke could otherwise race — and
 * sometimes win against — a later download in the batch. */
export function saveCards(cards: ShareCard[]): void {
  cards.forEach((card, i) => {
    // Stagger slightly — firing many `a[download]` clicks in the same tick
    // is what makes some browsers silently block everything past the first
    // couple as "multiple automatic downloads".
    setTimeout(() => {
      const downloadUrl = URL.createObjectURL(card.blob);
      const a = document.createElement('a');
      a.href = downloadUrl;
      a.download = card.fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      // Give the browser a moment to actually pick up the download before
      // revoking; revoking too eagerly can cancel it in some browsers.
      setTimeout(() => URL.revokeObjectURL(downloadUrl), 4000);
    }, i * 250);
  });
}

/** Downloads each track's original audio file — the actual playable song,
 * not the artwork card. Used as the audio half of "Save to Device" and of
 * the automatic fallback when the platform has no share sheet at all.
 * Silently skips any track whose audio couldn't be read back out of
 * storage rather than failing the whole batch. */
export async function saveTrackAudio(tracks: Track[]): Promise<void> {
  const files = await getShareAudioFiles(tracks);
  files.forEach((file, i) => {
    setTimeout(() => {
      const downloadUrl = URL.createObjectURL(file);
      const a = document.createElement('a');
      a.href = downloadUrl;
      a.download = file.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(downloadUrl), 4000);
    }, i * 250);
  });
}
