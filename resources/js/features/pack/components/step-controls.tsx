import { useState } from 'react';
import { Button } from '@/components/ui/button';
import type { PackStepKey } from '@/types/contracts';
import { copy } from '../copy';
import { todayIso } from '../lib/format';

/** Mark a step done on a date, or undo it. */
export function StepControls({
    stepKey,
    title,
    done,
    onToggle,
}: {
    stepKey: PackStepKey;
    title: string;
    done: boolean;
    onToggle: (key: PackStepKey, done: boolean, date: string | null) => void;
}) {
    const [date, setDate] = useState(() => todayIso(new Date()));
    const inputId = `pack-step-date-${stepKey}`;

    if (done) {
        return (
            <Button
                type="button"
                variant="outline"
                className="mt-2 min-h-11 self-start"
                aria-label={`${copy.steps.undo}: ${title}`}
                onClick={() => onToggle(stepKey, false, null)}
            >
                {copy.steps.undo}
            </Button>
        );
    }

    return (
        <div className="mt-2 flex flex-wrap items-end gap-2">
            <div className="flex flex-col gap-1">
                <label htmlFor={inputId} className="text-xs text-ink-600">
                    {copy.steps.date}
                </label>
                <input
                    id={inputId}
                    type="date"
                    value={date}
                    onChange={(event) => setDate(event.target.value)}
                    className="h-11 rounded-md border border-input bg-card px-3 text-sm text-ink-950"
                />
            </div>
            <Button
                type="button"
                variant="outline"
                className="min-h-11"
                aria-label={`${copy.steps.markDone}: ${title}`}
                onClick={() =>
                    onToggle(stepKey, true, date === '' ? null : date)
                }
            >
                {copy.steps.markDone}
            </Button>
        </div>
    );
}
