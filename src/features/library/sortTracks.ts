import type { Track, SortPreference } from '@/types/models';

export function sortTracks(tracks: Track[], pref: SortPreference): Track[] {
  const sorted = [...tracks].sort((a, b) => {
    switch (pref.key) {
      case 'title':
        return a.title.localeCompare(b.title);
      case 'artist':
        return a.artist.localeCompare(b.artist) || a.album.localeCompare(b.album);
      case 'album':
        return a.album.localeCompare(b.album) || (a.trackNumber ?? 0) - (b.trackNumber ?? 0);
      case 'dateAdded':
        return a.importedAt - b.importedAt;
      case 'lastPlayedAt':
        return (a.lastPlayedAt ?? 0) - (b.lastPlayedAt ?? 0);
      case 'playCount':
        return a.playCount - b.playCount;
      case 'duration':
        return a.duration - b.duration;
      default:
        return 0;
    }
  });
  return pref.direction === 'desc' ? sorted.reverse() : sorted;
}
