import { describe, it, expect } from 'vitest';
import { formatDuration, pluralize } from './format';

describe('formatDuration', () => {
  it('formats seconds under a minute', () => {
    expect(formatDuration(45)).toBe('0:45');
  });

  it('formats minutes and seconds with zero-padding', () => {
    expect(formatDuration(65)).toBe('1:05');
  });

  it('formats hours when present', () => {
    expect(formatDuration(3725)).toBe('1:02:05');
  });

  it('handles invalid input gracefully', () => {
    expect(formatDuration(NaN)).toBe('--:--');
    expect(formatDuration(-5)).toBe('--:--');
  });
});

describe('pluralize', () => {
  it('uses singular for exactly one', () => {
    expect(pluralize(1, 'song')).toBe('1 song');
  });

  it('uses plural otherwise', () => {
    expect(pluralize(0, 'song')).toBe('0 songs');
    expect(pluralize(5, 'song')).toBe('5 songs');
  });

  it('supports an irregular plural', () => {
    expect(pluralize(2, 'library', 'libraries')).toBe('2 libraries');
  });
});
