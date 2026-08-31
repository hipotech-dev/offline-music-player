/** Fisher-Yates shuffle of queue indices [0..length). Generated once when
 * shuffle is turned on (or the queue contents change), then walked in order
 * — this is what keeps a shuffled queue from replaying songs unexpectedly
 * or from feeling truly "random" (i.e. capable of repeats) on every skip. */
export function generateShuffleOrder(length: number, keepFirst?: number): number[] {
  const indices = Array.from({ length }, (_, i) => i);
  const start = keepFirst != null ? 1 : 0;
  if (keepFirst != null && length > 0) {
    // Move the currently-playing index to the front so shuffling doesn't
    // interrupt what's already playing.
    const idx = indices.indexOf(keepFirst);
    if (idx > -1) {
      indices.splice(idx, 1);
      indices.unshift(keepFirst);
    }
  }
  for (let i = indices.length - 1; i > start; i--) {
    const j = start + Math.floor(Math.random() * (i - start + 1));
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }
  return indices;
}
