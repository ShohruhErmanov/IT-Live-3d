/** How far the mouth takes each basic position, 0–1. */
export interface MouthShape {
  /** Jaw down, as in "a". */
  open: number;
  /** Corners apart, as in "i" and "e". */
  wide: number;
  /** Lips forward, as in "o" and "u". */
  round: number;
  /** Teeth together, as in "s" and "sh". */
  hiss: number;
}

export const SILENT_MOUTH: MouthShape = { open: 0, wide: 0, round: 0, hiss: 0 };

/**
 * Reads the mouth from the sound itself: speech services do not deliver mouth positions for Uzbek. The formants of a
 * vowel tell round from wide ones, energy above 4 kHz is a hiss. It follows rhythm and vowel colour; it does not
 * recognise single sounds.
 *
 * @param spectrum magnitudes 0–255 from an AnalyserNode
 * @param hzPerBin width of one entry
 */
export function mouthShapeOf(spectrum: Uint8Array, hzPerBin: number, loudness: number): MouthShape {
  /** Strongest frequency of a band: formants are peaks, an average would drown them in the wider band. */
  const band = (from: number, to: number) => {
    const first = Math.floor(from / hzPerBin);
    const last = Math.min(spectrum.length, Math.ceil(to / hzPerBin));
    let peak = 0;
    for (let i = first; i < last; i += 1) peak = Math.max(peak, spectrum[i]!);
    return (peak / 255) ** 2;
  };
  const low = band(250, 900);
  const middle = band(1500, 3200);
  const high = band(4000, 8000);
  const total = low + middle + high;
  if (total < 1e-4 || loudness <= 0) return SILENT_MOUTH;

  const strength = Math.min(1, loudness);
  const hiss = strength * clamp((high / total - 0.4) * 2.5);
  const voiced = strength - hiss;
  // Between a clear "o" and a clear "i" lies "a", which needs neither.
  const colour = middle / (low + middle + 1e-6);
  return {
    open: voiced,
    wide: voiced * clamp((colour - 0.32) * 4),
    round: voiced * clamp((0.14 - colour) * 7),
    hiss,
  };
}

const clamp = (value: number) => Math.min(1, Math.max(0, value));
