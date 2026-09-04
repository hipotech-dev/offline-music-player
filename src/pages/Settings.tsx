import { useEffect, useRef, useState } from 'react';
import { useSettingsStore } from '@/stores/settingsStore';
import { useLibraryStore } from '@/stores/libraryStore';
import { usePlayerStore } from '@/stores/playerStore';
import { StorageIndicator } from '@/components/StorageIndicator';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { EqualizerSheet } from '@/components/EqualizerSheet';
import { useToast } from '@/components/Toast';
import { exportLibraryBackup, downloadBackupFile, readBackupFile, restoreLibraryBackup } from '@/services/backup/backup';
import { requestPersistentStorage } from '@/services/storage/quota';
import { SunIcon, MoonIcon, DeviceIcon, EqualizerIcon, ChevronLeftIcon } from '@/components/icons';
import { pluralize } from '@/utils/format';
import { findPreset, CUSTOM_PRESET_ID } from '@/services/audio/equalizer';
import type { ThemePreference } from '@/types/models';
import type { DuplicatePolicy } from '@/features/import/importPipeline';
import './Settings.css';

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];

function equalizerPresetLabel(presetId: string): string {
  if (presetId === CUSTOM_PRESET_ID) return 'Custom';
  return findPreset(presetId)?.name ?? 'On';
}

export function Settings() {
  const settings = useSettingsStore((s) => s.settings);
  const updateSettings = useSettingsStore((s) => s.update);
  const tracks = useLibraryStore((s) => s.tracks);
  const albums = useLibraryStore((s) => s.albums);
  const playlists = useLibraryStore((s) => s.playlists);
  const clearLibrary = useLibraryStore((s) => s.clearLibrary);
  const playbackRate = usePlayerStore((s) => s.playbackRate);
  const setPlaybackRate = usePlayerStore((s) => s.setPlaybackRate);
  const shuffle = usePlayerStore((s) => s.shuffle);
  const toggleShuffle = usePlayerStore((s) => s.toggleShuffle);
  const repeatMode = usePlayerStore((s) => s.repeatMode);
  const cycleRepeatMode = usePlayerStore((s) => s.cycleRepeatMode);
  const crossfade = usePlayerStore((s) => s.crossfade);
  const setCrossfadeEnabled = usePlayerStore((s) => s.setCrossfadeEnabled);
  const setCrossfadeDuration = usePlayerStore((s) => s.setCrossfadeDuration);
  const equalizer = usePlayerStore((s) => s.equalizer);
  const { showToast } = useToast();

  const [confirmClear, setConfirmClear] = useState(false);
  const [equalizerOpen, setEqualizerOpen] = useState(false);
  const restoreInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const theme = settings.theme;
    const applied =
      theme === 'system'
        ? window.matchMedia('(prefers-color-scheme: dark)').matches
          ? 'dark'
          : 'light'
        : theme;
    document.documentElement.setAttribute('data-theme', applied);
  }, [settings.theme]);

  const handleExport = async () => {
    const backup = await exportLibraryBackup();
    downloadBackupFile(backup);
    await updateSettings({ lastBackupExportedAt: Date.now() });
    showToast('Backup downloaded', { variant: 'success' });
  };

  const handleRestoreFile = async (file: File) => {
    try {
      const backup = await readBackupFile(file);
      const result = await restoreLibraryBackup(backup);
      await useLibraryStore.getState().refresh();
      showToast(
        `Restored ${result.restoredPlaylists} playlists \u2014 ${result.matchedTracks} songs matched, ${result.unmatchedTracks} not yet imported`,
        { variant: 'success' }
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not read backup file', { variant: 'error' });
    }
  };

  return (
    <div className="page settings-page">
      <h1 className="page-title font-display">Settings</h1>

      <Section title="Playback">
        <Row label="Playback Speed">
          <select
            className="settings-select"
            value={playbackRate}
            onChange={(e) => setPlaybackRate(Number(e.target.value))}
          >
            {SPEEDS.map((s) => (
              <option key={s} value={s}>
                {s}x{s === 1 ? ' (Normal)' : ''}
              </option>
            ))}
          </select>
        </Row>
        <Row label="Shuffle">
          <Toggle checked={shuffle} onChange={toggleShuffle} label="Shuffle" />
        </Row>
        <Row label="Repeat">
          <button className="settings-value-button" onClick={cycleRepeatMode}>
            {repeatMode === 'off' ? 'Off' : repeatMode === 'all' ? 'All' : 'One'}
          </button>
        </Row>
        <Row label="Resume where you left off">
          <Toggle
            checked={settings.resumePlayback}
            onChange={(v) => updateSettings({ resumePlayback: v })}
            label="Resume playback"
          />
        </Row>
      </Section>

      <Section title="Audio">
        <button className="settings-eq-row" onClick={() => setEqualizerOpen(true)}>
          <span className="settings-eq-row__icon">
            <EqualizerIcon size={20} />
          </span>
          <span className="settings-eq-row__text">
            <span className="settings-row__label">Equalizer</span>
            <span className="text-tertiary settings-eq-row__sub">
              {equalizer.enabled ? equalizerPresetLabel(equalizer.preset) : 'Off'}
            </span>
          </span>
          <ChevronLeftIcon size={18} style={{ transform: 'rotate(180deg)' }} />
        </button>
        <Row label="Crossfade">
          <Toggle checked={crossfade.enabled} onChange={setCrossfadeEnabled} label="Crossfade" />
        </Row>
        {crossfade.enabled && (
          <div className="settings-crossfade-slider">
            <input
              type="range"
              min={1}
              max={12}
              step={1}
              value={crossfade.durationSeconds}
              onChange={(e) => setCrossfadeDuration(Number(e.target.value))}
              aria-label="Crossfade duration"
              className="settings-range"
            />
            <span className="text-secondary font-mono settings-crossfade-value">
              {crossfade.durationSeconds}s
            </span>
          </div>
        )}
        <p className="settings-note text-tertiary">
          Blends the end of each song into the start of the next as your queue advances.
        </p>
      </Section>

      <Section title="Library">
        <Row label="Duplicate handling">
          <select
            className="settings-select"
            value={settings.duplicateHandling}
            onChange={(e) => updateSettings({ duplicateHandling: e.target.value as DuplicatePolicy })}
          >
            <option value="ask">Ask me</option>
            <option value="skip">Always skip</option>
            <option value="importAnyway">Always import anyway</option>
          </select>
        </Row>
      </Section>

      <Section title="Storage">
        <div className="settings-storage-summary text-secondary">
<<<<<<< HEAD
          {pluralize(tracks.length, 'song')} · {pluralize(albums.length, 'album')} ·{' '}
=======
          {pluralize(tracks.length, 'song')} \u00b7 {pluralize(albums.length, 'album')} \u00b7{' '}
>>>>>>> e742c66095d16b7eb555c11e2231a3de1773584d
          {pluralize(playlists.length, 'playlist')}
        </div>
        <StorageIndicator />
        <button
          className="settings-action-button"
          onClick={async () => {
            const granted = await requestPersistentStorage();
            showToast(
              granted ? 'Persistent storage enabled' : 'Your browser didn\u2019t grant persistent storage',
              { variant: granted ? 'success' : 'default' }
            );
          }}
        >
          Request Persistent Storage
        </button>
        <div className="settings-backup-row">
          <button className="settings-action-button" onClick={handleExport}>
            Export Library Backup
          </button>
          <button className="settings-action-button" onClick={() => restoreInputRef.current?.click()}>
            Import Library Backup
          </button>
          <input
            ref={restoreInputRef}
            type="file"
            accept="application/json"
            className="visually-hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleRestoreFile(file);
              e.target.value = '';
            }}
          />
        </div>
        <p className="settings-note text-tertiary">
<<<<<<< HEAD
          A library backup saves your playlists, favorites, play history, and settings — not the audio files
=======
          A library backup saves your playlists, favorites, play history, and settings \u2014 not the audio files
>>>>>>> e742c66095d16b7eb555c11e2231a3de1773584d
          themselves. Your songs stay under your control in Files.
        </p>
        <button className="settings-action-button settings-action-button--danger" onClick={() => setConfirmClear(true)}>
          Clear Library
        </button>
      </Section>

      <Section title="Appearance">
        <div className="settings-theme-row">
          {(
            [
              { value: 'system', label: 'System', icon: DeviceIcon },
              { value: 'light', label: 'Light', icon: SunIcon },
              { value: 'dark', label: 'Dark', icon: MoonIcon },
            ] as { value: ThemePreference; label: string; icon: typeof SunIcon }[]
          ).map(({ value, label, icon: Icon }) => (
            <button
              key={value}
              className={`settings-theme-option ${settings.theme === value ? 'settings-theme-option--active' : ''}`}
              onClick={() => updateSettings({ theme: value })}
            >
              <Icon size={20} />
              {label}
            </button>
          ))}
        </div>
      </Section>

      <Section title="About">
        <Row label="Version">
          <span className="text-secondary">1.0.0</span>
        </Row>
        <p className="settings-note text-tertiary">
<<<<<<< HEAD
          A fully offline music player &mdash; import your own audio files and enjoy gapless playback, playlists,
          favorites, an equalizer with crossfade, backup &amp; restore, and one-tap sharing of song art and
          details. Your music, metadata, and listening history stay on this device; nothing is uploaded, tracked,
          or shared with anyone.
        </p>
        <p className="settings-note text-tertiary">
          Some browser limitations apply on iOS &mdash; see the README that came with this app for details on
          storage persistence and background playback.
        </p>
        <div className="settings-signature">
          <p className="settings-signature__line">&copy; HIPO Entertainment Co Ltd</p>
          <p className="settings-signature__line">Developed &amp; property of HIPO Entertainment Co Ltd</p>
          <a className="settings-signature__contact" href="mailto:hipoalexander@yahoo.com">
            hipoalexander@yahoo.com
          </a>
        </div>
=======
          Your music, metadata, and listening history stay on this device. Nothing is uploaded, tracked, or shared
          with anyone. This app works fully offline once installed and your songs are imported.
        </p>
        <p className="settings-note text-tertiary">
          Some browser limitations apply on iOS \u2014 see the README that came with this app for details on
          storage persistence and background playback.
        </p>
>>>>>>> e742c66095d16b7eb555c11e2231a3de1773584d
      </Section>

      <ConfirmDialog
        open={confirmClear}
        title="Clear your entire library?"
        description="This removes every imported song, playlist, and favorite from this device. This can\u2019t be undone. Your original files in Files are not affected."
        confirmLabel="Clear Library"
        destructive
        onConfirm={async () => {
          await clearLibrary();
          setConfirmClear(false);
          showToast('Library cleared', { variant: 'success' });
        }}
        onCancel={() => setConfirmClear(false)}
      />
      <EqualizerSheet open={equalizerOpen} onClose={() => setEqualizerOpen(false)} />
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="settings-section">
      <h2 className="settings-section__title text-tertiary">{title}</h2>
      <div className="settings-section__body">{children}</div>
    </section>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="settings-row">
      <span className="settings-row__label">{label}</span>
      {children}
    </div>
  );
}

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={`settings-toggle ${checked ? 'settings-toggle--on' : ''}`}
      onClick={() => onChange(!checked)}
    >
      <span className="settings-toggle__thumb" />
    </button>
  );
}
