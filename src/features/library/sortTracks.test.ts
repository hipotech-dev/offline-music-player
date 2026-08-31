import { describe, it, expect } from 'vitest';
import { sortTracks } from './sortTracks';
import type { Track } from '@/types/models';

function makeTrack(overrides: Partial<Track>): Track {
  return {
    id: Math.random().toString(36),
    title: 'Untitled',
    artist: '',
    album: '',
    albumArtist: '',
    genre: '',
    year: null,
    trackNumber: null,
    discNumber: null,
    duration: 0,
    mimeType: 'audio/mpeg',
    fileName: 'file.mp3',
    fileSize: 1000,
    artworkId: null,
    importedAt: 0,
    modifiedAt: 0,
    lastPlayedAt: null,
    playCount: 0,
    favorite: false,
    lastPosition: 0,
    fingerprint: 'x',
    metadataSource: 'filename',
    ...overrides,
  };
}

describe('sortTracks', () => {
  it('sorts by title ascending', () => {
    const tracks = [makeTrack({ title: 'Banana' }), makeTrack({ title: 'Apple' })];
    const sorted = sortTracks(tracks, { key: 'title', direction: 'asc' });
    expect(sorted.map((t) => t.title)).toEqual(['Apple', 'Banana']);
  });

  it('sorts by date added descending (newest first)', () => {
    const tracks = [makeTrack({ title: 'Old', importedAt: 1 }), makeTrack({ title: 'New', importedAt: 2 })];
    const sorted = sortTracks(tracks, { key: 'dateAdded', direction: 'desc' });
    expect(sorted.map((t) => t.title)).toEqual(['New', 'Old']);
  });

  it('does not mutate the input array', () => {
    const tracks = [makeTrack({ title: 'B' }), makeTrack({ title: 'A' })];
    const original = [...tracks];
    sortTracks(tracks, { key: 'title', direction: 'asc' });
    expect(tracks).toEqual(original);
  });

  it('sorts albums by artist then album', () => {
    const tracks = [
      makeTrack({ artist: 'Zed', album: 'Z' }),
      makeTrack({ artist: 'Ann', album: 'B' }),
      makeTrack({ artist: 'Ann', album: 'A' }),
    ];
    const sorted = sortTracks(tracks, { key: 'artist', direction: 'asc' });
    expect(sorted.map((t) => t.album)).toEqual(['A', 'B', 'Z']);
  });
});
