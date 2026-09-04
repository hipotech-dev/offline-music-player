/**
 * Duplicate detection combines a content fingerprint with file size, since
 * filename alone is a poor signal (two different songs can share a name,
 * and the same song can be renamed).
 *
 * For files under ~20MB we hash the full content with SHA-256 (accurate,
 * cheap enough not to stall a large import). For bigger files, hashing the
 * full content of every track in a several-thousand-song import would be
 * slow, so we hash a fixed sample (first + middle + last 64KB) plus the
 * exact file size — enough to catch true duplicates without re-reading
 * entire multi-hundred-MB files.
 */

const FULL_HASH_THRESHOLD_BYTES = 20 * 1024 * 1024;
const SAMPLE_CHUNK_BYTES = 64 * 1024;

async function sha256Hex(data: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function computeFingerprint(file: File): Promise<string> {
  if (file.size <= FULL_HASH_THRESHOLD_BYTES) {
    const buffer = await file.arrayBuffer();
    return `sha256:${await sha256Hex(buffer)}:${file.size}`;
  }

  const mid = Math.floor(file.size / 2) - SAMPLE_CHUNK_BYTES / 2;
  const chunks = await Promise.all([
    file.slice(0, SAMPLE_CHUNK_BYTES).arrayBuffer(),
    file.slice(Math.max(0, mid), Math.max(0, mid) + SAMPLE_CHUNK_BYTES).arrayBuffer(),
    file.slice(Math.max(0, file.size - SAMPLE_CHUNK_BYTES), file.size).arrayBuffer(),
  ]);
  const combined = new Uint8Array(chunks.reduce((sum, c) => sum + c.byteLength, 0));
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(new Uint8Array(chunk), offset);
    offset += chunk.byteLength;
  }
  return `sample256:${await sha256Hex(combined.buffer)}:${file.size}`;
}
