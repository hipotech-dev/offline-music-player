import type { ReactNode } from 'react';
import { useModalOpenClass } from '@/hooks/useModalOpenClass';
import './ConfirmDialog.css';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  useModalOpenClass(open);
  if (!open) return null;
  return (
    <div className="dialog-scrim" onClick={onCancel} role="presentation">
      <div
        className="dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="dialog-title"
        onClick={(e) => e.stopPropagation()}
      >
        <p id="dialog-title" className="dialog__title font-display">
          {title}
        </p>
        {description && <div className="dialog__description text-secondary">{description}</div>}
        <div className="dialog__actions">
          <button className="dialog__button" onClick={onCancel}>
            {cancelLabel}
          </button>
          <button
            className={`dialog__button dialog__button--primary ${destructive ? 'dialog__button--destructive' : ''}`}
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
