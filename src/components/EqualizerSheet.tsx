import { usePlayerStore } from '@/stores/playerStore';
import { useModalOpenClass } from '@/hooks/useModalOpenClass';
import { EQ_BANDS, EQ_GAIN_RANGE_DB, EQ_PRESETS, CUSTOM_PRESET_ID } from '@/services/audio/equalizer';
import { CloseIcon } from './icons';
import { classNames } from '@/utils/format';
import './EqualizerSheet.css';

interface EqualizerSheetProps {
  open: boolean;
  onClose: () => void;
}

export function EqualizerSheet({ open, onClose }: EqualizerSheetProps) {
  const equalizer = usePlayerStore((s) => s.equalizer);
  const setEqualizerEnabled = usePlayerStore((s) => s.setEqualizerEnabled);
  const setEqualizerBand = usePlayerStore((s) => s.setEqualizerBand);
  const applyEqualizerPreset = usePlayerStore((s) => s.applyEqualizerPreset);
  const resetEqualizer = usePlayerStore((s) => s.resetEqualizer);
  useModalOpenClass(open);

  if (!open) return null;

  const { enabled, bands, preset } = equalizer;

  return (
    <div className="dialog-scrim action-sheet-scrim" onClick={onClose} role="presentation">
      <div className="action-sheet eq-sheet" role="dialog" aria-label="Equalizer" onClick={(e) => e.stopPropagation()}>
        <div className="action-sheet__handle" aria-hidden="true" />
        <div className="eq-sheet__header">
          <p className="action-sheet__title font-display">Equalizer</p>
          <div className="eq-sheet__header-actions">
            <button
              role="switch"
              aria-checked={enabled}
              aria-label="Equalizer enabled"
              className={classNames('settings-toggle', enabled && 'settings-toggle--on')}
              onClick={() => setEqualizerEnabled(!enabled)}
            >
              <span className="settings-toggle__thumb" />
            </button>
            <button className="eq-sheet__close" onClick={onClose} aria-label="Close equalizer">
              <CloseIcon size={20} />
            </button>
          </div>
        </div>

        <div className={classNames('eq-sheet__body', !enabled && 'eq-sheet__body--disabled')}>
          <div className="eq-sheet__presets scroll-area">
            {EQ_PRESETS.map((p) => (
              <button
                key={p.id}
                className={classNames('eq-sheet__preset', preset === p.id && 'eq-sheet__preset--active')}
                onClick={() => applyEqualizerPreset(p.id)}
                disabled={!enabled}
              >
                {p.name}
              </button>
            ))}
            <button
              className={classNames('eq-sheet__preset', preset === CUSTOM_PRESET_ID && 'eq-sheet__preset--active')}
              disabled
              tabIndex={-1}
              aria-hidden={preset !== CUSTOM_PRESET_ID}
              style={{ display: preset === CUSTOM_PRESET_ID ? undefined : 'none' }}
            >
              Custom
            </button>
          </div>

          <div className="eq-sheet__bands">
            {EQ_BANDS.map((band, i) => {
              const value = bands[i] ?? 0;
              return (
                <div className="eq-sheet__band" key={band.label}>
                  <span className="eq-sheet__value font-mono text-tertiary">
                    {value > 0 ? `+${value}` : value}
                  </span>
                  <div className="eq-sheet__slider-track">
                    <input
                      type="range"
                      className="eq-sheet__slider"
                      min={-EQ_GAIN_RANGE_DB}
                      max={EQ_GAIN_RANGE_DB}
                      step={1}
                      value={value}
                      disabled={!enabled}
                      onChange={(e) => setEqualizerBand(i, Number(e.target.value))}
                      aria-label={`${band.label} Hz`}
                    />
                  </div>
                  <span className="eq-sheet__band-label text-secondary">{band.label}</span>
                </div>
              );
            })}
          </div>

          <button className="eq-sheet__reset" onClick={resetEqualizer} disabled={!enabled}>
            Reset to Flat
          </button>
        </div>
      </div>
    </div>
  );
}
