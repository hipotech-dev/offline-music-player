import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import './Toast.css';

interface ToastItem {
  id: number;
  message: string;
  variant: 'default' | 'success' | 'error';
  actionLabel?: string;
  onAction?: () => void;
  persistent?: boolean;
}

interface ToastContextValue {
  showToast: (
    message: string,
    options?: { variant?: ToastItem['variant']; actionLabel?: string; onAction?: () => void; persistent?: boolean }
  ) => void;
  dismissToast: (id: number) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const idRef = useRef(0);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback<ToastContextValue['showToast']>((message, options) => {
    const id = ++idRef.current;
    const persistent = options?.persistent ?? false;
    setToasts((prev) => [
      ...prev,
      { id, message, variant: options?.variant ?? 'default', actionLabel: options?.actionLabel, onAction: options?.onAction, persistent },
    ]);
    // Persistent toasts (e.g. "update available") stay until the person acts
    // on or explicitly dismisses them — auto-hiding would silently lose the
    // one chance to apply the update without interrupting playback later.
    if (!persistent) {
      setTimeout(() => {
        dismissToast(id);
      }, 4000);
    }
  }, [dismissToast]);

  return (
    <ToastContext.Provider value={{ showToast, dismissToast }}>
      {children}
      <div className="toast-stack" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast--${t.variant}`}>
            <span>{t.message}</span>
            <div className="toast__buttons">
              {t.actionLabel && (
                <button
                  className="toast__action"
                  onClick={() => {
                    t.onAction?.();
                    dismissToast(t.id);
                  }}
                >
                  {t.actionLabel}
                </button>
              )}
              {t.persistent && (
                <button
                  className="toast__dismiss"
                  aria-label="Dismiss"
                  onClick={() => dismissToast(t.id)}
                >
                  ✕
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}
