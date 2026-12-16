import { useRef, useState } from 'react';
import { useModalOpenClass } from '@/hooks/useModalOpenClass';
import { useLibraryStore } from '@/stores/libraryStore';
import { useToast } from './Toast';
import { AlbumArt } from './AlbumArt';
import { CameraIcon } from './icons';
import { readEmbeddedArtwork } from '@/services/metadata/embeddedArt';
import type { Track } from '@/types/models';
import './ConfirmDialog.css';
import './EditMetadataDialog.css';

interface EditMetadataDialogProps {
  track: Track | null;
  onClose: () => void;
}

export function EditMetadataDialog({ track, onClose }: EditMetadataDialogProps) {
  const updateTrackMetadata = useLibraryStore((s) => s.updateTrackMetadata);
  const setArtworkForTracks = useLibraryStore((s) => s.setArtworkForTracks);
  const allTracks = useLibraryStore((s) => s.tracks);
  const { showToast } = useToast();
  const [form, setForm] = useState(() => ({
    title: track?.title ?? '',
    artist: track?.artist ?? '',
    album: track?.album ?? '',
    albumArtist: track?.albumArtist ?? '',
    genre: track?.genre ?? '',
    year: track?.year != null ? String(track.year) : '',
    trackNumber: track?.trackNumber != null ? String(track.trackNumber) : '',
  }));
  const [artworkFile, setArtworkFile] = useState<File | null>(null);
  const [artworkPreviewUrl, setArtworkPreviewUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [applyToAlbum, setApplyToAlbum] = useState(false);
  const [readingFile, setReadingFile] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  useModalOpenClass(track != null);

  if (!track) return null;

  const handleField = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm((f) => ({ ...f, [key]: e.target.value }));
  };

  const handlePickArtwork = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (artworkPreviewUrl) URL.revokeObjectURL(artworkPreviewUrl);
    setArtworkFile(file);
    setArtworkPreviewUrl(URL.createObjectURL(file));
  };

  const setPickedArtwork = (blob: Blob) => {
    if (artworkPreviewUrl) URL.revokeObjectURL(artworkPreviewUrl);
    setArtworkFile(new File([blob], 'artwork', { type: blob.type || 'image/jpeg' }));
    setArtworkPreviewUrl(URL.createObjectURL(blob));
  };

  /** Pull the cover art that is embedded inside the song file itself. */
  const handleReadFromFile = async () => {
    setReadingFile(true);
    try {
      const blob = await readEmbeddedArtwork(track);
      if (blob) setPickedArtwork(blob);
      else showToast('This file has no embedded artwork.', { variant: 'default' });
    } finally {
      setReadingFile(false);
    }
  };

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await updateTrackMetadata(
        track.id,
        {
          title: form.title.trim() || track.fileName,
          artist: form.artist.trim(),
          album: form.album.trim(),
          albumArtist: form.albumArtist.trim(),
          genre: form.genre.trim(),
          year: form.year.trim() ? parseInt(form.year, 10) : null,
          trackNumber: form.trackNumber.trim() ? parseInt(form.trackNumber, 10) : null,
        },
        artworkFile !== null ? artworkFile : undefined
      );
      if (artworkFile && applyToAlbum) {
        const sameAlbum = allTracks.filter(
          (t) => t.id !== track.id && t.album === track.album && t.albumArtist === track.albumArtist
        );
        await setArtworkForTracks([track.id, ...sameAlbum.map((t) => t.id)], artworkFile);
      }
      showToast('Song info updated', { variant: 'success' });
      if (artworkPreviewUrl) URL.revokeObjectURL(artworkPreviewUrl);
      onClose();
    } catch {
      showToast("Couldn't save changes. Try again.", { variant: 'error' });
      setSaving(false);
    }
  };

  return (
    <div className="dialog-scrim" onClick={saving ? undefined : onClose} role="presentation">
      <div className="dialog edit-metadata" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <p className="dialog__title font-display">Edit Song Info</p>

        <div className="edit-metadata__artwork-row">
          <div className="edit-metadata__artwork-preview">
            {artworkPreviewUrl ? (
              <img src={artworkPreviewUrl} alt="" className="edit-metadata__artwork-img" />
            ) : (
              <AlbumArt artworkId={track.artworkId} seed={track.album || track.title} size="lg" quality="full" />
            )}
          </div>
          <button
            type="button"
            className="edit-metadata__artwork-button"
            onClick={() => fileInputRef.current?.click()}
          >
            <CameraIcon size={16} />
            {track.artworkId || artworkFile ? 'Change Artwork' : 'Add Artwork'}
          </button>
          <button
            type="button"
            className="edit-metadata__artwork-button"
            onClick={() => void handleReadFromFile()}
            disabled={readingFile}
          >
            {readingFile ? 'Reading file\u2026' : 'Use art from file'}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="visually-hidden"
            onChange={handlePickArtwork}
          />
        </div>

        {artworkFile && (
          <label className="edit-metadata__album-toggle">
            <input type="checkbox" checked={applyToAlbum} onChange={(e) => setApplyToAlbum(e.target.checked)} />
            Use this artwork for the whole album
          </label>
        )}

        <div className="edit-metadata__fields">
          <Field label="Title" value={form.title} onChange={handleField('title')} />
          <Field label="Artist" value={form.artist} onChange={handleField('artist')} />
          <Field label="Album" value={form.album} onChange={handleField('album')} />
          <Field label="Album Artist" value={form.albumArtist} onChange={handleField('albumArtist')} />
          <Field label="Genre" value={form.genre} onChange={handleField('genre')} />
          <div className="edit-metadata__row">
            <Field label="Year" value={form.year} onChange={handleField('year')} type="number" placeholder="e.g. 2024" />
            <Field label="Track #" value={form.trackNumber} onChange={handleField('trackNumber')} type="number" placeholder="e.g. 1" />
          </div>
        </div>
        <div className="dialog__actions edit-metadata__actions">
          <button className="dialog__button" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button className="dialog__button dialog__button--primary" onClick={handleSave} disabled={saving}>
            {saving ? 'Saving\u2026' : 'Save'}
          </button>
        </div>
      </div>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  type = 'text',
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  type?: string;
  placeholder?: string;
}) {
  return (
    <label className="edit-metadata__field">
      <span className="edit-metadata__label text-secondary">{label}</span>
      <input
        className="edit-metadata__input"
        type={type}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        inputMode={type === 'number' ? 'numeric' : undefined}
      />
    </label>
  );
}
