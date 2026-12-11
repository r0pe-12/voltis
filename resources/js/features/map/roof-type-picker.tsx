import { Check } from 'lucide-react';
import { useId, useRef } from 'react';
import type { KeyboardEvent } from 'react';
import { cn } from '@/lib/utils';
import type { RoofType } from './aspect';
import type { RoofCandidate } from './roof-candidate';

type Option = { type: RoofType; name: string; short: string };

const OPTIONS: Option[] = [
    { type: 'flat', name: 'Ravan', short: 'Ravan' },
    { type: 'mono', name: 'Jednovodni', short: 'Jednovod.' },
    { type: 'gable', name: 'Dvovodni', short: 'Dvovodni' },
];

const HINT_LABEL: Record<'emapa' | 'overture', string> = {
    emapa: 'prema eMapi',
    overture: 'prema Overture',
};

const KEY_STEP: Record<string, 1 | -1> = {
    ArrowRight: 1,
    ArrowDown: 1,
    ArrowLeft: -1,
    ArrowUp: -1,
};

/** The roof drawn in section: walls in ink, the roof line in sun. */
function RoofIcon({ type }: { type: RoofType }) {
    const roof = {
        flat: 'M7 13H57',
        mono: 'M7 20.75L57 3.25',
        gable: 'M6 20L32 2L58 20',
    }[type];
    const walls = {
        flat: 'M12 34V13H52V34',
        mono: 'M12 34V19L52 5V34',
        gable: 'M12 34V18H52V34',
    }[type];

    return (
        <svg
            aria-hidden="true"
            viewBox="0 0 64 36"
            className="mx-auto h-9 w-16 shrink-0"
            fill="none"
        >
            <path d="M3 34H61" className="stroke-ink-300" strokeWidth={2} />
            <path
                d={roof}
                className="stroke-sun-500"
                strokeWidth={2}
                strokeLinejoin="round"
            />
            <path
                d={walls}
                className="stroke-ink-950"
                strokeWidth={3}
                strokeLinejoin="miter"
            />
        </svg>
    );
}

/**
 * „Tip krova": three cards, one of them chosen; the suggestion from eMapa or
 * Overture says so under its card. The arrow keys move the choice.
 * `compact` is the phone sheet: short names, no visible group label.
 */
export function RoofTypePicker({
    value,
    hint,
    onChange,
    compact = false,
}: {
    value: RoofType | null;
    hint: RoofCandidate['roofTypeHint'];
    onChange: (type: RoofType) => void;
    compact?: boolean;
}) {
    const labelId = useId();
    const groupRef = useRef<HTMLDivElement>(null);
    const focusable = value ?? OPTIONS[0].type;

    function onKeyDown(event: KeyboardEvent<HTMLButtonElement>): void {
        const step = KEY_STEP[event.key];

        if (step === undefined) {
            return;
        }

        event.preventDefault();

        const current = OPTIONS.findIndex(
            (option) => option.type === focusable,
        );
        // Without a choice the first key chooses the card it is on.
        const next =
            value === null
                ? current
                : (current + step + OPTIONS.length) % OPTIONS.length;

        onChange(OPTIONS[next].type);
        groupRef.current
            ?.querySelectorAll<HTMLButtonElement>('[role="radio"]')
            [next]?.focus();
    }

    return (
        <div>
            <p
                id={labelId}
                className={cn(
                    'text-sm font-semibold text-ink-950',
                    compact ? 'sr-only' : 'mb-2.5',
                )}
            >
                Tip krova
            </p>
            <div
                ref={groupRef}
                role="radiogroup"
                aria-labelledby={labelId}
                className="grid grid-cols-3 gap-2"
            >
                {OPTIONS.map((option) => {
                    const checked = value === option.type;
                    const suggested = hint?.type === option.type;

                    return (
                        <button
                            key={option.type}
                            type="button"
                            role="radio"
                            aria-checked={checked}
                            tabIndex={option.type === focusable ? 0 : -1}
                            onClick={() => onChange(option.type)}
                            onKeyDown={onKeyDown}
                            className={cn(
                                'relative flex min-w-0 cursor-pointer flex-col rounded-lg border text-left transition-colors duration-(--duration-fast) outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
                                compact
                                    ? 'h-24 px-2.5 pt-4.5 pb-2.5'
                                    : 'h-34 px-3 pt-6.5 pb-3',
                                checked
                                    ? 'border-ink-950 bg-accent inset-ring-1 inset-ring-ink-950'
                                    : 'border-ink-200 bg-card hover:border-ink-300 hover:bg-ink-50',
                            )}
                        >
                            <RoofIcon type={option.type} />
                            <span
                                className={cn(
                                    'mt-auto truncate font-semibold text-ink-950',
                                    compact ? 'text-sm' : 'text-base',
                                    // Clear of the check in the corner.
                                    compact && checked && 'pr-6',
                                )}
                            >
                                {compact ? (
                                    <>
                                        <span aria-hidden="true">
                                            {option.short}
                                        </span>
                                        <span className="sr-only">
                                            {option.name}
                                        </span>
                                    </>
                                ) : (
                                    option.name
                                )}
                            </span>
                            {suggested && hint !== null && (
                                <span
                                    className={cn(
                                        'truncate text-xs leading-4 text-sun-700',
                                        compact && 'sr-only',
                                    )}
                                >
                                    {HINT_LABEL[hint.src]}
                                </span>
                            )}
                            {checked && (
                                <span
                                    aria-hidden="true"
                                    className={cn(
                                        'absolute right-2.5 flex size-5 items-center justify-center rounded-full bg-ink-950 text-white',
                                        compact ? 'bottom-2.5' : 'top-2.5',
                                    )}
                                >
                                    <Check className="size-3" strokeWidth={3} />
                                </span>
                            )}
                        </button>
                    );
                })}
            </div>
        </div>
    );
}
