const GRADIENTS = [
  ['#6C5CE7', '#00D9C0'],
  ['#F97794', '#623AA2'],
  ['#F7971E', '#FFD200'],
  ['#00C6FB', '#005BEA'],
  ['#FC5C7D', '#6A82FB'],
  ['#42E695', '#3BB2B8'],
  ['#FA8BFF', '#2BD2FF'],
  ['#F09819', '#EDDE5D'],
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
