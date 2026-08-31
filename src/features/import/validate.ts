const SUPPORTED_EXTENSIONS = ['.mp3', '.m4a', '.aac', '.wav', '.flac', '.ogg', '.oga', '.opus', '.weba'];
const MAX_FILE_SIZE_BYTES = 1024 * 1024 * 1024; // 1GB sanity ceiling per file

export interface ValidationResult {
  valid: boolean;
  reason?: string;
}

function hasSupportedExtension(fileName: string): boolean {
  const lower = fileName.toLowerCase();
  return SUPPORTED_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

/** iOS Files sometimes reports an empty or generic MIME type for audio
 * picked from third-party providers, so we don't reject purely on
 * `file.type` — extension is the more reliable signal on this platform. */
export function validateAudioFile(file: File): ValidationResult {
  if (file.size === 0) {
    return { valid: false, reason: 'File is empty' };
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    return { valid: false, reason: 'File is larger than 1GB' };
  }
  const looksLikeAudioType = file.type.startsWith('audio/');
  if (!looksLikeAudioType && !hasSupportedExtension(file.name)) {
    return { valid: false, reason: 'Unsupported file type' };
  }
  return { valid: true };
}

/** Rough test of whether the browser's audio pipeline claims it can play
 * this format at all, used only to give an earlier, clearer error for
 * things like unsupported codecs — canPlayType is famously imprecise, so a
 * '' (maybe) result is treated as fine and left for actual playback to
 * confirm. */
export function canLikelyPlay(mimeType: string): boolean {
  if (!mimeType) return true;
  const probe = document.createElement('audio');
  const result = probe.canPlayType(mimeType);
  return result !== ''; // '' means "no"; 'maybe'/'probably' both pass through
}
