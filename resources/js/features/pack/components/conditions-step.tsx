import { AlertTriangle, Check, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { PackResponse } from '@/types/contracts';
import { copy } from '../copy';
import { monophaseWarning, packChecks } from '../lib/eligibility';
import { PackCard } from './pack-card';

/** Step 1: why the pack applies to this roof and what it contains. */
export function ConditionsStep({
    pack,
    simplifiedMaxKw,
}: {
    pack: PackResponse;
    simplifiedMaxKw: number | null;
}) {
    const warning = monophaseWarning(pack);

    return (
        <PackCard id="pack-conditions" title={copy.conditions.title}>
            <ul className="flex flex-col gap-3">
                {packChecks(pack, simplifiedMaxKw).map((check) => (
                    <li key={check.label} className="flex items-start gap-3">
                        <span
                            aria-hidden
                            className={cn(
                                'mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full',
                                check.ok
                                    ? 'bg-ink-950 text-white'
                                    : 'bg-sun-100 text-sun-700',
                            )}
                        >
                            {check.ok ? (
                                <Check className="size-3" strokeWidth={3} />
                            ) : (
                                <X className="size-3" strokeWidth={3} />
                            )}
                        </span>
                        <span className="text-sm text-ink-800">
                            {check.label}
                        </span>
                    </li>
                ))}
            </ul>
            {warning !== null && (
                <p
                    role="note"
                    className="flex items-start gap-3 rounded-lg bg-sun-100 p-3 text-sm text-ink-900"
                >
                    <AlertTriangle
                        aria-hidden
                        className="mt-0.5 size-4 shrink-0 text-sun-700"
                    />
                    {warning}
                </p>
            )}
            <p className="text-sm text-ink-600">{copy.conditions.contents}</p>
        </PackCard>
    );
}
