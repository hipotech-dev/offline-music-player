import { getDB } from './db';

const THUMBNAIL_SIZE = 160;

/** Resizes an image blob down to a small square thumbnail so library lists
 * don't have to decode full-resolution embedded artwork (which can be
 * several MB per track) just to render a 48px row icon. */
async function makeThumbnail(blob: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(blob);
  const canvas = document.createElement('canvas');
  canvas.width = THUMBNAIL_SIZE;
  canvas.height = THUMBNAIL_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return blob;

  // Cover-crop to a square.
  const side = Math.min(bitmap.width, bitmap.height);
  const sx = (bitmap.width - side) / 2;
  const sy = (bitmap.height - side) / 2;
  ctx.drawImage(bitmap, sx, sy, side, side, 0, 0, THUMBNAIL_SIZE, THUMBNAIL_SIZE);
  bitmap.close?.();

  return new Promise((resolve) => {
    canvas.toBlob((b) => resolve(b ?? blob), 'image/webp', 0.82);
  });
}

export async function saveArtwork(id: string, imageBlob: Blob): Promise<void> {
  const db = await getDB();
  let thumbnail: Blob;
  try {
    thumbnail = await makeThumbnail(imageBlob);
  } catch {
    thumbnail = imageBlob;
  }
  await db.put('artwork', { id, thumbnail, full: imageBlob });
}

export async function getArtworkThumbnailUrl(id: string): Promise<string | undefined> {
  const db = await getDB();
  const record = await db.get('artwork', id);
  if (!record) return undefined;
  return URL.createObjectURL(record.thumbnail);
}

export async function getArtworkFullUrl(id: string): Promise<string | undefined> {
  const db = await getDB();
  const record = await db.get('artwork', id);
  const blob = record?.full ?? record?.thumbnail;
  if (!blob) return undefined;
  return URL.createObjectURL(blob);
}

export async function deleteArtwork(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('artwork', id);
}
