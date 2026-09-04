import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { runImport, type ImportProgress } from './importPipeline';
import { useLibraryStore } from '@/stores/libraryStore';
import { useSettingsStore } from '@/stores/settingsStore';
import './ImportOverlay.css';

interface ImportContextValue {
  startImport: (files: FileList | File[]) => void;
}

const ImportContext = createContext<ImportContextValue | null>(null);

export function useImport(): ImportContextValue {
  const ctx = useContext(ImportContext);
  if (!ctx) throw new Error('useImport must be used within ImportProvider');
  return ctx;
}

type DuplicateResolver = (decision: 'skip' | 'importAnyway') => void;

export function ImportProvider({ children }: { children: ReactNode }) {
  const [progress, setProgress] = useState<ImportProgress | null>(null);
  const [showSummary, setShowSummary] = useState(false);
  const [duplicatePrompt, setDuplicatePrompt] = useState<{ fileName: string } | null>(null);
  const [applyToAll, setApplyToAll] = useState<'skip' | 'importAnyway' | null>(null);
  const resolverRef = useRef<DuplicateResolver | null>(null);
  const refresh = useLibraryStore((s) => s.refresh);
  const duplicateHandling = useSettingsStore((s) => s.settings.duplicateHandling);

  const startImport = useCallback(
    (fileList: FileList | File[]) => {
      const files = Array.from(fileList);
      if (files.length === 0) return;
      setApplyToAll(null);
      setShowSummary(false);

      void runImport(files, {
        duplicatePolicy: duplicateHandling,
        onProgress: (p) => setProgress({ ...p }),
        onDuplicateDecision: (fileName) =>
          new Promise((resolve) => {
            if (applyToAll) {
              resolve(applyToAll);
              return;
            }
            resolverRef.current = resolve;
            setDuplicatePrompt({ fileName });
          }),
      }).then(async (finalProgress) => {
        setProgress(finalProgress);
        setShowSummary(true);
        await refresh();
      });
    },
    [duplicateHandling, applyToAll, refresh]
  );

  const resolveDuplicate = (decision: 'skip' | 'importAnyway', remember: boolean) => {
    if (remember) setApplyToAll(decision);
    setDuplicatePrompt(null);
    resolverRef.current?.(decision);
    resolverRef.current = null;
  };

  const dismissSummary = () => {
    setShowSummary(false);
    setProgress(null);
  };

  return (
    <ImportContext.Provider value={{ startImport }}>
      {children}

      {progress && !showSummary && (
        <div className="import-overlay-scrim" role="status" aria-live="polite">
          <div className="import-overlay">
            <p className="import-overlay__title font-display">Adding Music</p>
            <div className="import-overlay__bar">
              <div
                className="import-overlay__fill"
                style={{ width: `${progress.total ? (progress.completed / progress.total) * 100 : 0}%` }}
              />
            </div>
            <p className="import-overlay__status text-secondary">
              {progress.completed} of {progress.total}
              {progress.currentFileName ? ` \u2014 ${progress.currentFileName}` : ''}
            </p>
          </div>
        </div>
      )}

      {duplicatePrompt && (
        <div className="import-overlay-scrim">
          <div className="import-overlay">
            <p className="import-overlay__title font-display">Duplicate Found</p>
            <p className="import-overlay__status text-secondary">
              &ldquo;{duplicatePrompt.fileName}&rdquo; looks like it&rsquo;s already in your library.
            </p>
            <div className="import-overlay__actions">
              <button className="import-overlay__button" onClick={() => resolveDuplicate('skip', false)}>
                Skip
              </button>
              <button className="import-overlay__button" onClick={() => resolveDuplicate('importAnyway', false)}>
                Import Anyway
              </button>
            </div>
            <div className="import-overlay__actions">
              <button className="import-overlay__button-text" onClick={() => resolveDuplicate('skip', true)}>
                Skip all duplicates
              </button>
              <button className="import-overlay__button-text" onClick={() => resolveDuplicate('importAnyway', true)}>
                Import all anyway
              </button>
            </div>
          </div>
        </div>
      )}

      {showSummary && progress && (
        <div className="import-overlay-scrim">
          <div className="import-overlay">
            <p className="import-overlay__title font-display">
              Imported {progress.imported} {progress.imported === 1 ? 'song' : 'songs'}
            </p>
            <ul className="import-overlay__summary">
              <li>
                <span className="import-overlay__check">{'✓'}</span> {progress.imported} imported
              </li>
              {progress.skippedDuplicates > 0 && (
                <li>
                  <span className="import-overlay__warn">{'⚠'}</span> {progress.skippedDuplicates} duplicate
                  {progress.skippedDuplicates === 1 ? '' : 's'} skipped
                </li>
              )}
              {progress.errors.length > 0 && (
                <li>
                  <span className="import-overlay__warn">{'⚠'}</span> {progress.errors.length} skipped due to errors
                </li>
              )}
            </ul>
            {progress.errors.length > 0 && (
              <details className="import-overlay__errors">
                <summary>See skipped files</summary>
                <ul>
                  {progress.errors.map((e, i) => (
                    <li key={i}>
                      {e.fileName} &mdash; {e.reason}
                    </li>
                  ))}
                </ul>
              </details>
            )}
            <button className="import-overlay__button import-overlay__button--primary" onClick={dismissSummary}>
              Done
            </button>
          </div>
        </div>
      )}
    </ImportContext.Provider>
  );
}
