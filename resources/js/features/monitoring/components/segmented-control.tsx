import { motion } from 'motion/react';
import { useId } from 'react';
import { cn } from '@/lib/utils';
import { EASE_OUT, useReducedMotionPreference } from '../motion';

type SegmentedControlProps<T extends string | number> = {
    options: { value: T; label: string; disabled?: boolean }[];
    value: T;
    onChange: (value: T) => void;
    label: string;
};

/** Two or more tabs with a sliding background under the chosen one. */
export function SegmentedControl<T extends string | number>({
    options,
    value,
    onChange,
    label,
}: SegmentedControlProps<T>) {
    const layoutId = useId();
    const reduceMotion = useReducedMotionPreference();

    return (
        <div
            role="tablist"
            aria-label={label}
            className="inline-flex shrink-0 rounded-md bg-ink-100 p-1"
        >
            {options.map((option) => {
                const selected = option.value === value;

                return (
                    <button
                        key={option.value}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        disabled={option.disabled}
                        onClick={() => onChange(option.value)}
                        className={cn(
                            'relative rounded-[6px] px-4 py-1.5 text-sm font-medium transition-colors disabled:opacity-40',
                            selected
                                ? 'text-ink-950'
                                : 'text-ink-500 hover:text-ink-800',
                        )}
                    >
                        {selected && (
                            <motion.span
                                layoutId={layoutId}
                                className="absolute inset-0 rounded-[6px] bg-white shadow-sm"
                                transition={
                                    reduceMotion
                                        ? { duration: 0 }
                                        : { duration: 0.25, ease: EASE_OUT }
                                }
                            />
                        )}
                        <span className="relative">{option.label}</span>
                    </button>
                );
            })}
        </div>
    );
}
