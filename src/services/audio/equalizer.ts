/**
 * Graphic equalizer configuration: the fixed set of bands the app exposes,
 * and a handful of starting-point presets. Kept separate from player.ts so
 * the band layout is easy to see/tune in one place and reusable by the UI
 * (labels) without importing the audio engine itself.
 */

export interface EqBandDef {
  /** Center (or corner, for shelf filters) frequency in Hz. */
  frequency: number;
  /** Peaking gives a bump/dip around the frequency; shelf filters give a
   * flatter boost/cut from that frequency to the end of the spectrum, which
   * sounds more natural at the very low/high ends of a small band count. */
  type: BiquadFilterType;
  /** Short label shown under the slider, e.g. "60", "1K". */
  label: string;
  /** Q (bandwidth) for peaking filters only. */
  q?: number;
}

export const EQ_BANDS: EqBandDef[] = [
  { frequency: 60, type: 'lowshelf', label: '60' },
  { frequency: 250, type: 'peaking', label: '250', q: 1 },
  { frequency: 1000, type: 'peaking', label: '1K', q: 1 },
  { frequency: 4000, type: 'peaking', label: '4K', q: 1 },
  { frequency: 12000, type: 'highshelf', label: '12K' },
];

/** Slider range, in dB, in each direction. */
export const EQ_GAIN_RANGE_DB = 12;

export const FLAT_BANDS: number[] = EQ_BANDS.map(() => 0);

export interface EqPreset {
  id: string;
  name: string;
  bands: number[];
}

export const CUSTOM_PRESET_ID = 'custom';

/** Starting points, not destinations — every preset just loads its gains
 * into the sliders, which the person can then nudge further (that
 * immediately flips the active preset to "Custom"). */
export const EQ_PRESETS: EqPreset[] = [
  { id: 'flat', name: 'Flat', bands: [0, 0, 0, 0, 0] },
  { id: 'bassBoost', name: 'Bass Boost', bands: [7, 4, 0, -1, -1] },
  { id: 'trebleBoost', name: 'Treble Boost', bands: [-1, -1, 0, 4, 7] },
  { id: 'vocal', name: 'Vocal', bands: [-3, 1, 4, 3, -1] },
  { id: 'rock', name: 'Rock', bands: [5, 3, -2, 2, 4] },
  { id: 'pop', name: 'Pop', bands: [-1, 2, 3, 2, -1] },
  { id: 'electronic', name: 'Electronic', bands: [6, 3, -1, 2, 5] },
  { id: 'acoustic', name: 'Acoustic', bands: [3, 2, 1, 3, 2] },
  { id: 'loudness', name: 'Loudness', bands: [5, 1, -1, 1, 5] },
];

export function findPreset(id: string): EqPreset | undefined {
  return EQ_PRESETS.find((p) => p.id === id);
}

export function clampGainDb(value: number): number {
  return Math.max(-EQ_GAIN_RANGE_DB, Math.min(EQ_GAIN_RANGE_DB, value));
}
