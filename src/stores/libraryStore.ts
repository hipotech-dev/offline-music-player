import { create } from 'zustand';
import * as lib from '@/services/storage/library';
import type { Track, Album, Artist, Playlist, SortPreference } from '@/types/models';
import { getSettings, updateSettings } from '@/services/storage/settings';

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
  clearLibrary: () => Promise<void>;
  updateTrackMetadata: (trackId: string, patch: Partial<Track>) => Promise<void>;

  createPlaylist: (name: string) => Promise<Playlist>;
  renamePlaylist: (id: string, name: string) => Promise<void>;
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

  toggleFavorite: async (trackId) => {
    const track = get().tracks.find((t) => t.id === trackId);
    if (!track) return;
    const favorite = !track.favorite;
    await lib.setFavorite(trackId, favorite);
    set({ tracks: get().tracks.map((t) => (t.id === trackId ? { ...t, favorite } : t)) });
  },

  deleteTrack: async (trackId) => {
    await lib.deleteTrack(trackId);
    await get().refresh();
  },

  clearLibrary: async () => {
    await lib.clearLibrary();
    await get().refresh();
  },

  updateTrackMetadata: async (trackId, patch) => {
    const updated = await lib.updateTrack(trackId, patch);
    if (updated) {
      set({ tracks: get().tracks.map((t) => (t.id === trackId ? updated : t)) });
      await lib.rebuildAlbumsAndArtists();
      set({ albums: await lib.getAllAlbums(), artists: await lib.getAllArtists() });
    }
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
