import type { Track, Playlist } from '@/types/models';

export interface SearchResults {
  tracks: Track[];
  playlists: Playlist[];
}

function normalize(value: string): string {
  return value.toLowerCase().trim();
}

/** Simple, fast substring search across the fields that matter — this runs
 * entirely in memory against the already-loaded library, so it works fully
 * offline and stays instant even at a few thousand tracks. */
export function searchLibrary(query: string, tracks: Track[], playlists: Playlist[]): SearchResults {
  const q = normalize(query);
  if (!q) return { tracks: [], playlists: [] };

  const matchedTracks = tracks.filter((t) =>
    [t.title, t.artist, t.album, t.albumArtist, t.genre, t.fileName].some((field) =>
      normalize(field).includes(q)
    )
  );

  const matchedPlaylists = playlists.filter((p) => normalize(p.name).includes(q));

  return { tracks: matchedTracks, playlists: matchedPlaylists };
}
