import { formatDecimal, plural } from './format';
import type { DailyCalibration } from './types';

/**
 * When the next factor is computed: the `RecalibrateRoofs` job runs every
 * night at 03:00 Europe/Podgorica (Faza A Task 8), so it is always tonight.
 */
export const CALIBRATION_RUN_TEXT = 'noćas u 03:00';

const DAY_FORMS = { one: 'dan', few: 'dana', other: 'dana' };

export type CalibrationView =
    | {
          state: 'collecting';
          entered: number;
          required: number;
          progress: number;
          boundsLabel: string;
      }
    | { state: 'pending'; entered: number; required: number }
    | {
          state: 'ready';
          k: number;
          kLabel: string;
          summary: string;
          deviationBefore: string;
          deviationAfter: string;
          windowLabel: string;
          boundsLabel: string;
      };

function percentText(value: number | null): string {
    return value === null ? '—' : `${formatDecimal(value, 1, 1)} %`;
}

/** What the calibration card says: still collecting, tonight, or k. */
export function describeCalibration(c: DailyCalibration): CalibrationView {
    const entered = c.usable_days;
    const required = c.min_days.value;
    const boundsLabel = `${formatDecimal(c.k_min.value, 1, 2)}–${formatDecimal(c.k_max.value, 1, 2)}`;
    const k = c.k.value;

    if (k === null) {
        return entered >= required
            ? { state: 'pending', entered, required }
            : {
                  state: 'collecting',
                  entered,
                  required,
                  progress: Math.min(entered / required, 1),
                  boundsLabel,
              };
    }

    const difference = Math.round(Math.abs(1 - k) * 100);
    let summary = 'Krov daje koliko i model.';

    if (difference !== 0) {
        summary = `Krov daje oko ${difference} % ${k < 1 ? 'manje' : 'više'} od modela.`;
    }

    return {
        state: 'ready',
        k,
        kLabel: formatDecimal(k, 2, 2),
        summary,
        deviationBefore: percentText(c.deviation_before_pct.value),
        deviationAfter: percentText(c.deviation_after_pct.value),
        windowLabel:
            c.window_days === null
                ? '—'
                : `${c.window_days} ${plural(c.window_days, DAY_FORMS)}`,
        boundsLabel,
    };
}
