import { useState } from 'react';
import { useLibraryStore } from '@/stores/libraryStore';
import { useToast } from './Toast';
import type { Track } from '@/types/models';
import './ConfirmDialog.css';
import './EditMetadataDialog.css';

interface EditMetadataDialogProps {
  track: Track | null;
  onClose: () => void;
}

export function EditMetadataDialog({ track, onClose }: EditMetadataDialogProps) {
  const updateTrackMetadata = useLibraryStore((s) => s.updateTrackMetadata);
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

  if (!track) return null;

  const handleField = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm((f) => ({ ...f, [key]: e.target.value }));
  };

  const handleSave = async () => {
    await updateTrackMetadata(track.id, {
      title: form.title.trim() || track.fileName,
      artist: form.artist.trim(),
      album: form.album.trim(),
      albumArtist: form.albumArtist.trim(),
      genre: form.genre.trim(),
      year: form.year.trim() ? parseInt(form.year, 10) : null,
      trackNumber: form.trackNumber.trim() ? parseInt(form.trackNumber, 10) : null,
    });
    showToast('Song info updated', { variant: 'success' });
    onClose();
  };

  return (
    <div className="dialog-scrim" onClick={onClose} role="presentation">
      <div className="dialog edit-metadata" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <p className="dialog__title font-display">Edit Song Info</p>
        <div className="edit-metadata__fields">
          <Field label="Title" value={form.title} onChange={handleField('title')} />
          <Field label="Artist" value={form.artist} onChange={handleField('artist')} />
          <Field label="Album" value={form.album} onChange={handleField('album')} />
          <Field label="Album Artist" value={form.albumArtist} onChange={handleField('albumArtist')} />
          <Field label="Genre" value={form.genre} onChange={handleField('genre')} />
          <div className="edit-metadata__row">
            <Field label="Year" value={form.year} onChange={handleField('year')} type="number" />
            <Field label="Track #" value={form.trackNumber} onChange={handleField('trackNumber')} type="number" />
          </div>
        </div>
        <div className="dialog__actions">
          <button className="dialog__button" onClick={onClose}>
            Cancel
          </button>
          <button className="dialog__button dialog__button--primary" onClick={handleSave}>
            Save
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
}: {
  label: string;
  value: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  type?: string;
}) {
  return (
    <label className="edit-metadata__field">
      <span className="edit-metadata__label text-secondary">{label}</span>
      <input className="edit-metadata__input" type={type} value={value} onChange={onChange} />
    </label>
  );
}
