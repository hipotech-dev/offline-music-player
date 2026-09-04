import type { Track, Playlist } from '@/types/models';

export interface SearchResults {
  tracks: Track[];
  playlists: Playlist[];
}

function normalize(value: string): string {
  return value.toLowerCase().trim();
}

/** Lower is better. Exact match beats "starts with" beats "contains
 * somewhere" — and matching in the title matters more than matching in,
 * say, the raw filename, so each field carries its own base weight on
 * top of the match-quality score. */
function fieldScore(value: string, query: string): number | null {
  const v = normalize(value);
  if (!v) return null;
  if (v === query) return 0;
  if (v.startsWith(query)) return 1;
  if (v.includes(query)) return 2;
  return null;
}

const FIELD_WEIGHTS: { field: keyof Track; weight: number }[] = [
  { field: 'title', weight: 0 },
  { field: 'artist', weight: 10 },
  { field: 'albumArtist', weight: 10 },
  { field: 'album', weight: 20 },
  { field: 'genre', weight: 30 },
  { field: 'fileName', weight: 40 },
];

/** Best (lowest) score across every field the query matches, or null if
 * it doesn't match anywhere. */
function trackScore(track: Track, query: string): number | null {
  let best: number | null = null;
  for (const { field, weight } of FIELD_WEIGHTS) {
    const raw = track[field];
    if (typeof raw !== 'string') continue;
    const score = fieldScore(raw, query);
    if (score == null) continue;
    const total = weight + score;
    if (best == null || total < best) best = total;
  }
  return best;
}

/** Simple, fast substring search across the fields that matter — this runs
 * entirely in memory against the already-loaded library, so it works fully
 * offline and stays instant even at a few thousand tracks. Results are
 * ranked so a title match surfaces above a match buried in, say, the
 * genre tag or original filename, rather than all matches sharing
 * whatever order the library happened to be in. */
export function searchLibrary(query: string, tracks: Track[], playlists: Playlist[]): SearchResults {
  const q = normalize(query);
  if (!q) return { tracks: [], playlists: [] };

  const scored = tracks
    .map((track) => ({ track, score: trackScore(track, q) }))
    .filter((entry): entry is { track: Track; score: number } => entry.score != null)
    .sort((a, b) => a.score - b.score);

  const matchedPlaylists = playlists.filter((p) => normalize(p.name).includes(q));

  return { tracks: scored.map((entry) => entry.track), playlists: matchedPlaylists };
}
