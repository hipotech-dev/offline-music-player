import type { ReactNode } from 'react';
import './EmptyState.css';

interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="empty-state">
      {icon && <div className="empty-state__icon">{icon}</div>}
      <p className="empty-state__title font-display">{title}</p>
      {description && <p className="empty-state__description text-secondary">{description}</p>}
      {action && <div className="empty-state__action">{action}</div>}
    </div>
  );
}
