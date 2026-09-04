import type { Track } from '@/types/models';
import { validateAudioFile } from './validate';
import { computeFingerprint } from './dedupe';
import { extractMetadata, readDuration } from '@/services/metadata/extract';
import { saveAudioBlob } from '@/services/storage/audioBlobStore';
import { saveArtwork } from '@/services/storage/artworkStore';
import { findDuplicateByFingerprint, putTrack, rebuildAlbumsAndArtists } from '@/services/storage/library';

export type DuplicatePolicy = 'ask' | 'skip' | 'importAnyway';

export interface ImportProgress {
  total: number;
  completed: number;
  currentFileName: string | null;
  imported: number;
  skippedDuplicates: number;
  errors: { fileName: string; reason: string }[];
  done: boolean;
}

export interface ImportOptions {
  duplicatePolicy: DuplicatePolicy;
  onProgress: (progress: ImportProgress) => void;
  /** Called for a duplicate when policy is 'ask'; resolve with the decision. */
  onDuplicateDecision?: (fileName: string) => Promise<'skip' | 'importAnyway'>;
}

function guessMimeType(file: File): string {
  if (file.type) return file.type;
  const ext = file.name.split('.').pop()?.toLowerCase();
  const map: Record<string, string> = {
    mp3: 'audio/mpeg',
    m4a: 'audio/mp4',
    aac: 'audio/aac',
    wav: 'audio/wav',
    flac: 'audio/flac',
    ogg: 'audio/ogg',
    oga: 'audio/ogg',
    opus: 'audio/opus',
    weba: 'audio/webm',
  };
  return (ext && map[ext]) || 'application/octet-stream';
}

function makeId(): string {
  return `track-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Processes a batch of files one at a time (not all-at-once) so the UI
 * thread gets a breather between files and a progress callback fires after
 * every item — this is what keeps imports of hundreds/thousands of files
 * from freezing the interface. */
export async function runImport(files: File[], options: ImportOptions): Promise<ImportProgress> {
  const progress: ImportProgress = {
    total: files.length,
    completed: 0,
    currentFileName: null,
    imported: 0,
    skippedDuplicates: 0,
    errors: [],
    done: false,
  };
  options.onProgress({ ...progress });

  for (const file of files) {
    progress.currentFileName = file.name;
    options.onProgress({ ...progress });

    try {
      await importSingleFile(file, options, progress);
    } catch (err) {
      progress.errors.push({
        fileName: file.name,
        reason: err instanceof Error ? err.message : 'Unknown error',
      });
    }

    progress.completed += 1;
    options.onProgress({ ...progress });

    // Yield to the event loop so scroll/taps/UI updates stay responsive
    // during very large imports.
    await new Promise((resolve) => setTimeout(resolve, 0));
  }

  await rebuildAlbumsAndArtists();
  progress.done = true;
  progress.currentFileName = null;
  options.onProgress({ ...progress });
  return progress;
}

async function importSingleFile(file: File, options: ImportOptions, progress: ImportProgress): Promise<void> {
  const validation = validateAudioFile(file);
  if (!validation.valid) {
    progress.errors.push({ fileName: file.name, reason: validation.reason ?? 'Invalid file' });
    return;
  }

  const fingerprint = await computeFingerprint(file);
  const existing = await findDuplicateByFingerprint(fingerprint);

  if (existing) {
    let decision: 'skip' | 'importAnyway' = 'skip';
    if (options.duplicatePolicy === 'importAnyway') {
      decision = 'importAnyway';
    } else if (options.duplicatePolicy === 'ask' && options.onDuplicateDecision) {
      decision = await options.onDuplicateDecision(file.name);
    }
    if (decision === 'skip') {
      progress.skippedDuplicates += 1;
      return;
    }
  }

  const mimeType = guessMimeType(file);
  const metadata = await extractMetadata(file);
  const id = makeId();

  // `file.type` is sometimes blank (iOS Files hands back an empty type for
  // audio picked from some third-party providers — see validate.ts), so
  // `guessMimeType` falls back to the file extension. Persist that
  // corrected type on the actual stored bytes, not just the track record:
  // getAudioObjectUrl also re-applies it defensively at playback time, but
  // fixing it here means a freshly imported file never depends on that
  // fallback in the first place.
  const audioBlob = file.type === mimeType ? file : new Blob([file], { type: mimeType });
  await saveAudioBlob(id, audioBlob);

  let artworkId: string | null = null;
  if (metadata.picture) {
    try {
      const pictureBlob = new Blob([metadata.picture.data as BlobPart], { type: metadata.picture.mimeType });
      artworkId = `art-${id}`;
      await saveArtwork(artworkId, pictureBlob);
    } catch {
      artworkId = null; // corrupt embedded artwork shouldn't fail the whole import
    }
  }

  const objectUrl = URL.createObjectURL(file);
  const duration = await readDuration(objectUrl).finally(() => URL.revokeObjectURL(objectUrl));

  const now = Date.now();
  const track: Track = {
    id,
    title: metadata.title,
    artist: metadata.artist,
    album: metadata.album,
    albumArtist: metadata.albumArtist,
    genre: metadata.genre,
    year: metadata.year,
    trackNumber: metadata.trackNumber,
    discNumber: metadata.discNumber,
    duration,
    mimeType,
    fileName: file.name,
    fileSize: file.size,
    artworkId,
    importedAt: now,
    modifiedAt: now,
    lastPlayedAt: null,
    playCount: 0,
    favorite: false,
    lastPosition: 0,
    fingerprint,
    metadataSource: metadata.source,
  };

  await putTrack(track);
  progress.imported += 1;
}
