const GRADIENTS = [
  ['#c4ff4d', '#0a9b48'],
  ['#22e55a', '#04371c'],
  ['#7cff6b', '#0b6e3a'],
  ['#2be5a0', '#0a5c4d'],
  ['#b6f54a', '#1a8f3c'],
  ['#3ddc84', '#0d3b2a'],
  ['#9cff57', '#146c43'],
  ['#19d26a', '#05281a'],
];

function hashString(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    hash = (hash << 5) - hash + input.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

/** Returns a deterministic [color1, color2] pair for a given seed (album or
 * track name) so the same album always gets the same placeholder look,
 * without needing an external image service. */
export function gradientForSeed(seed: string): [string, string] {
  const idx = hashString(seed) % GRADIENTS.length;
  return GRADIENTS[idx] as [string, string];
}

export function initialForSeed(seed: string): string {
  const trimmed = seed.trim();
  return trimmed ? trimmed[0].toUpperCase() : '?';
}
