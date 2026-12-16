import { create } from 'zustand';
import * as lib from '@/services/storage/library';
import type { Track, Album, Artist, Playlist, SortPreference } from '@/types/models';
import { getSettings, updateSettings } from '@/services/storage/settings';
import { saveArtwork, deleteArtwork } from '@/services/storage/artworkStore';
import { hideDeviceTracks } from '@/services/native/deviceLibrary';

interface LibraryStore {
  tracks: Track[];
  albums: Album[];
  artists: Artist[];
  playlists: Playlist[];
  loaded: boolean;
  sortPreference: SortPreference;

  refresh: () => Promise<void>;
  refreshPlaylists: () => Promise<void>;
  setSortPreference: (pref: SortPreference) => Promise<void>;
  toggleFavorite: (trackId: string) => Promise<void>;
  deleteTrack: (trackId: string) => Promise<void>;
  deleteTracks: (trackIds: string[]) => Promise<void>;
  clearLibrary: () => Promise<void>;
  updateTrackMetadata: (trackId: string, patch: Partial<Track>, newArtworkBlob?: Blob | null) => Promise<void>;
  /** Saves one image and uses it as the artwork for every given track (e.g. a whole album). */
  setArtworkForTracks: (trackIds: string[], imageBlob: Blob) => Promise<void>;

  createPlaylist: (name: string) => Promise<Playlist>;
  renamePlaylist: (id: string, name: string) => Promise<void>;
  setPlaylistArtwork: (id: string, imageBlob: Blob | null) => Promise<void>;
  deletePlaylist: (id: string) => Promise<void>;
  addTracksToPlaylist: (id: string, trackIds: string[]) => Promise<void>;
  removeTrackFromPlaylist: (id: string, trackId: string) => Promise<void>;
  reorderPlaylist: (id: string, trackIds: string[]) => Promise<void>;
}

export const useLibraryStore = create<LibraryStore>((set, get) => ({
  tracks: [],
  albums: [],
  artists: [],
  playlists: [],
  loaded: false,
  sortPreference: { key: 'dateAdded', direction: 'desc' },

  refresh: async () => {
    const [tracks, albums, artists, playlists, settings] = await Promise.all([
      lib.getAllTracks(),
      lib.getAllAlbums(),
      lib.getAllArtists(),
      lib.getAllPlaylists(),
      getSettings(),
    ]);
    set({ tracks, albums, artists, playlists, loaded: true, sortPreference: settings.sortPreference });
  },

  refreshPlaylists: async () => {
    set({ playlists: await lib.getAllPlaylists() });
  },

  setSortPreference: async (pref) => {
    set({ sortPreference: pref });
    await updateSettings({ sortPreference: pref });
  },

  // Optimistic: flip the in-memory copy immediately, before the IndexedDB
  // write resolves, so every heart icon reading from this store responds
  // the instant you tap it rather than waiting on a round trip. If the
  // write fails, roll the flip back so the UI doesn't lie about what's
  // actually saved.
  toggleFavorite: async (trackId) => {
    const track = get().tracks.find((t) => t.id === trackId);
    if (!track) return;
    const favorite = !track.favorite;
    set({ tracks: get().tracks.map((t) => (t.id === trackId ? { ...t, favorite } : t)) });
    try {
      await lib.setFavorite(trackId, favorite);
    } catch {
      set({ tracks: get().tracks.map((t) => (t.id === trackId ? { ...t, favorite: !favorite } : t)) });
    }
  },

  deleteTrack: async (trackId) => {
    await get().deleteTracks([trackId]);
  },

  // Deletes are a single pass over the DB (see services/storage/library.ts)
  // and then patch local state directly instead of re-fetching every track,
  // album, artist, playlist, and setting from IndexedDB — that full refresh
  // is what made "Remove from Library" feel unresponsive, especially for
  // multi-select deletes.
  deleteTracks: async (trackIds) => {
    if (trackIds.length === 0) return;
    const doomed = new Set(trackIds);
    hideDeviceTracks(
      get()
        .tracks.filter((t) => doomed.has(t.id) && t.deviceMediaId != null)
        .map((t) => t.deviceMediaId as number)
    );
    await lib.deleteTracks(trackIds);
    const idSet = new Set(trackIds);
    const [albums, artists, playlists] = await Promise.all([
      lib.getAllAlbums(),
      lib.getAllArtists(),
      lib.getAllPlaylists(),
    ]);
    set((state) => ({
      tracks: state.tracks.filter((t) => !idSet.has(t.id)),
      albums,
      artists,
      playlists,
    }));
  },

  clearLibrary: async () => {
    await lib.clearLibrary();
    await get().refresh();
  },

  updateTrackMetadata: async (trackId, patch, newArtworkBlob) => {
    let artworkPatch: Partial<Track> = {};
    if (newArtworkBlob !== undefined) {
      if (newArtworkBlob) {
        const artworkId = `art-${trackId}-${Date.now()}`;
        await saveArtwork(artworkId, newArtworkBlob);
        await lib.updateTrackArtwork(trackId, artworkId);
        artworkPatch = { artworkId };
      } else {
        await lib.updateTrackArtwork(trackId, null);
        artworkPatch = { artworkId: null };
      }
    }
    const updated = await lib.updateTrack(trackId, { ...patch, ...artworkPatch });
    if (updated) {
      set({ tracks: get().tracks.map((t) => (t.id === trackId ? updated : t)) });
      await lib.rebuildAlbumsAndArtists();
      const [albums, artists] = await Promise.all([lib.getAllAlbums(), lib.getAllArtists()]);
      set({ albums, artists });
    }
  },

  setArtworkForTracks: async (trackIds, imageBlob) => {
    if (trackIds.length === 0) return;
    const artworkId = `art-set-${Date.now()}`;
    await saveArtwork(artworkId, imageBlob);
    for (const id of trackIds) await lib.updateTrackArtwork(id, artworkId);
    await lib.rebuildAlbumsAndArtists();
    await get().refresh();
  },

  createPlaylist: async (name) => {
    const playlist = await lib.createPlaylist(name);
    await get().refreshPlaylists();
    return playlist;
  },

  renamePlaylist: async (id, name) => {
    await lib.renamePlaylist(id, name);
    await get().refreshPlaylists();
  },

  // Mirrors updateTrackMetadata's artwork handling: save the new image
  // blob under a fresh id, point the playlist at it, and clean up the
  // previous one (playlist covers, unlike track album art, are never
  // shared between records, so it's always safe to delete outright
  // rather than checking whether anything else still references it).
  setPlaylistArtwork: async (id, imageBlob) => {
    const playlist = get().playlists.find((p) => p.id === id);
    const previousArtworkId = playlist?.artworkId ?? null;
    let artworkId: string | null = null;
    if (imageBlob) {
      artworkId = `art-playlist-${id}-${Date.now()}`;
      await saveArtwork(artworkId, imageBlob);
    }
    await lib.updatePlaylistArtwork(id, artworkId);
    if (previousArtworkId && previousArtworkId !== artworkId) {
      await deleteArtwork(previousArtworkId);
    }
    await get().refreshPlaylists();
  },

  deletePlaylist: async (id) => {
    await lib.deletePlaylist(id);
    await get().refreshPlaylists();
  },

  addTracksToPlaylist: async (id, trackIds) => {
    await lib.addTracksToPlaylist(id, trackIds);
    await get().refreshPlaylists();
  },

  removeTrackFromPlaylist: async (id, trackId) => {
    await lib.removeTrackFromPlaylist(id, trackId);
    await get().refreshPlaylists();
  },

  reorderPlaylist: async (id, trackIds) => {
    await lib.reorderPlaylist(id, trackIds);
    await get().refreshPlaylists();
  },
}));
