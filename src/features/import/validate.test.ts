import { describe, it, expect } from 'vitest';
import { validateAudioFile } from './validate';

function makeFile(name: string, type: string, sizeBytes: number): File {
  const blob = new Blob([new Uint8Array(sizeBytes)], { type });
  return new File([blob], name, { type });
}

describe('validateAudioFile', () => {
  it('accepts a normal MP3 file', () => {
    const file = makeFile('song.mp3', 'audio/mpeg', 1024);
    expect(validateAudioFile(file).valid).toBe(true);
  });

  it('accepts files with a supported extension even without a MIME type', () => {
    // iOS Files sometimes hands back an empty type for third-party providers.
    const file = makeFile('song.m4a', '', 1024);
    expect(validateAudioFile(file).valid).toBe(true);
  });

  it('rejects empty files', () => {
    const file = makeFile('song.mp3', 'audio/mpeg', 0);
    const result = validateAudioFile(file);
    expect(result.valid).toBe(false);
    expect(result.reason).toMatch(/empty/i);
  });

  it('rejects unsupported types', () => {
    const file = makeFile('document.pdf', 'application/pdf', 1024);
    const result = validateAudioFile(file);
    expect(result.valid).toBe(false);
    expect(result.reason).toMatch(/unsupported/i);
  });
});
