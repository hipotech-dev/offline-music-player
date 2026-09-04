<<<<<<< HEAD
import { CheckIcon, CloseIcon, PlaylistIcon, ShareIcon, TrashIcon } from './icons';
=======
import { CheckIcon, CloseIcon, PlaylistIcon, TrashIcon } from './icons';
>>>>>>> e742c66095d16b7eb555c11e2231a3de1773584d
import './SelectionToolbar.css';

interface SelectionToolbarProps {
  selectedCount: number;
  totalCount: number;
  allSelected: boolean;
  onSelectAll: () => void;
  onCancel: () => void;
  onAddToPlaylist: () => void;
<<<<<<< HEAD
  onShare: () => void;
=======
>>>>>>> e742c66095d16b7eb555c11e2231a3de1773584d
  onDelete: () => void;
}

export function SelectionToolbar({
  selectedCount,
  totalCount,
  allSelected,
  onSelectAll,
  onCancel,
  onAddToPlaylist,
<<<<<<< HEAD
  onShare,
=======
>>>>>>> e742c66095d16b7eb555c11e2231a3de1773584d
  onDelete,
}: SelectionToolbarProps) {
  return (
    <div className="selection-toolbar">
      <div className="selection-toolbar__row">
        <button className="selection-toolbar__text-button" onClick={onCancel}>
          <CloseIcon size={16} />
          Cancel
        </button>
        <span className="selection-toolbar__count text-secondary">
          {selectedCount} of {totalCount} selected
        </span>
        <button className="selection-toolbar__text-button" onClick={onSelectAll}>
          <CheckIcon size={16} />
          {allSelected ? 'Deselect All' : 'Select All'}
        </button>
      </div>
      <div className="selection-toolbar__actions">
        <button className="selection-toolbar__action" onClick={onAddToPlaylist} disabled={selectedCount === 0}>
          <PlaylistIcon size={17} />
          Add to Playlist
        </button>
<<<<<<< HEAD
        <button className="selection-toolbar__action" onClick={onShare} disabled={selectedCount === 0}>
          <ShareIcon size={17} />
          Share
        </button>
=======
>>>>>>> e742c66095d16b7eb555c11e2231a3de1773584d
        <button
          className="selection-toolbar__action selection-toolbar__action--destructive"
          onClick={onDelete}
          disabled={selectedCount === 0}
        >
          <TrashIcon size={17} />
          Remove from Library
        </button>
      </div>
    </div>
  );
}
