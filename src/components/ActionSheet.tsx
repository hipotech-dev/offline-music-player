import type { ReactNode } from 'react';
import { useModalOpenClass } from '@/hooks/useModalOpenClass';
import './ActionSheet.css';

export interface ActionSheetItem {
  key: string;
  label: string;
  icon?: ReactNode;
  destructive?: boolean;
  onSelect: () => void;
}

interface ActionSheetProps {
  open: boolean;
  title?: string;
  subtitle?: string;
  items: ActionSheetItem[];
  onClose: () => void;
}

export function ActionSheet({ open, title, subtitle, items, onClose }: ActionSheetProps) {
  useModalOpenClass(open);
  if (!open) return null;
  return (
    <div className="dialog-scrim action-sheet-scrim" onClick={onClose} role="presentation">
      <div
        className="action-sheet"
        role="menu"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="action-sheet__handle" aria-hidden="true" />
        {(title || subtitle) && (
          <div className="action-sheet__header">
            {title && <p className="action-sheet__title font-display">{title}</p>}
            {subtitle && <p className="action-sheet__subtitle text-secondary">{subtitle}</p>}
          </div>
        )}
        <div className="action-sheet__items">
          {items.map((item) => (
            <button
              key={item.key}
              role="menuitem"
              className={`action-sheet__item ${item.destructive ? 'action-sheet__item--destructive' : ''}`}
              onClick={() => {
                item.onSelect();
                onClose();
              }}
            >
              {item.icon && <span className="action-sheet__icon">{item.icon}</span>}
              {item.label}
            </button>
          ))}
        </div>
        <button className="action-sheet__cancel" onClick={onClose}>
          Cancel
        </button>
      </div>
    </div>
  );
}
