import { useRef } from 'react';
import { useImport } from '@/features/import/ImportProvider';
import { UploadIcon, AddMusicIcon } from './icons';
import './AddMusicButton.css';

interface AddMusicButtonProps {
  variant?: 'primary' | 'compact' | 'icon';
}

export function AddMusicButton({ variant = 'primary' }: AddMusicButtonProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const { startImport } = useImport();

  return (
    <>
      <button
        className={`add-music-button add-music-button--${variant}`}
        onClick={() => inputRef.current?.click()}
        aria-label="Add Music"
      >
        {variant === 'icon' ? (
          <AddMusicIcon size={24} />
        ) : (
          <UploadIcon size={variant === 'compact' ? 16 : 20} />
        )}
        {variant !== 'icon' && 'Add Music'}
      </button>
      <input
        ref={inputRef}
        type="file"
        accept="audio/*,.mp3,.m4a,.aac,.wav,.flac,.ogg,.oga,.opus"
        multiple
        className="visually-hidden"
        onChange={(e) => {
          if (e.target.files) startImport(e.target.files);
          e.target.value = '';
        }}
      />
    </>
  );
}
