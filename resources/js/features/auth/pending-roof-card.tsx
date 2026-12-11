import type { JSX } from 'react';
import { formatNumber } from '@/lib/format';

type PendingRoofCardProps = {
    kwp: number;
    kwhYear: number;
};

/** `3.9` → `3,9`, `10` → `10`: one decimal only when the size has one. */
function formatKwp(kwp: number): string {
    return formatNumber(
        kwp,
        Number.isInteger(Math.round(kwp * 10) / 10) ? 0 : 1,
    );
}

/**
 * The roof the user is about to save, from the assessment they just made;
 * shown over the login illustration (prijava-*, from `lg`).
 */
export function PendingRoofCard({
    kwp,
    kwhYear,
}: PendingRoofCardProps): JSX.Element {
    return (
        <div className="rounded-lg border border-ink-700 bg-ink-900/80 p-5 text-white backdrop-blur-sm">
            <p className="font-mono text-[0.6875rem] leading-[0.875rem] tracking-[0.0625rem] text-white/60">
                KROV KOJI ČUVAŠ
            </p>
            <p className="mt-1.5 text-[1.0625rem] leading-[1.375rem] font-semibold">
                Tvoj krov
            </p>
            <p className="mt-1.5 font-mono text-xs leading-4 text-white/80">
                {`${formatKwp(kwp)} kWp · ${formatNumber(kwhYear)} kWh godišnje · PVGIS`}
            </p>
        </div>
    );
}
