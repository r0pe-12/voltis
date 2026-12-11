/**
 * The building blocks the Detalji krova sections share: a card, a section
 * heading, a number field with its unit, a segmented control and a picture
 * card of a radio group.
 */

import { Check } from 'lucide-react';
import { motion } from 'motion/react';
import type { ReactNode, Ref } from 'react';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { cn } from '@/lib/utils';
import { EASE_OUT, useReducedMotionPreference } from '../../lib/motion';

/** `--duration-fast` in seconds. */
const FAST_SECONDS = 0.15;

/** A white card around one or more sections of the form. */
export function SectionCard({
    children,
    className,
}: {
    children: ReactNode;
    className?: string;
}) {
    return (
        <div
            className={cn(
                'flex flex-col gap-5 rounded-xl border border-border bg-card p-4 sm:p-6',
                className,
            )}
        >
            {children}
        </div>
    );
}

/** The title and help text of a section. */
export function SectionHeading({
    id,
    title,
    help,
    helpId,
    as: Heading = 'h2',
}: {
    id?: string;
    title: string;
    help?: string;
    helpId?: string;
    as?: 'h2' | 'legend';
}) {
    return (
        <Heading id={id} className="flex flex-col gap-1 p-0">
            <span className="text-base font-semibold text-ink-950">
                {title}
            </span>
            {help !== undefined && (
                <span id={helpId} className="text-xs text-ink-600">
                    {help}
                </span>
            )}
        </Heading>
    );
}

/** The ids a field's `aria-describedby` lists, without the missing ones. */
export function describedBy(
    ...ids: (string | false | null | undefined)[]
): string | undefined {
    const present = ids.filter(
        (id): id is string => typeof id === 'string' && id !== '',
    );

    return present.length === 0 ? undefined : present.join(' ');
}

export function FieldHelp({ id, children }: { id: string; children: string }) {
    return (
        <p id={id} className="text-xs text-ink-600">
            {children}
        </p>
    );
}

export function FieldError({ id, children }: { id: string; children: string }) {
    return (
        <p id={id} className="text-xs font-medium text-destructive">
            {children}
        </p>
    );
}

type NumberFieldProps = {
    id: string;
    label: string;
    unit: string;
    value: string;
    help?: string;
    error?: string;
    placeholder?: string;
    inputRef?: Ref<HTMLInputElement>;
    onChange: (value: string) => void;
};

/**
 * A decimal number as typed, with its unit on the right. The text is never
 * reformatted while the user types.
 */
export function NumberField({
    id,
    label,
    unit,
    value,
    help,
    error,
    placeholder,
    inputRef,
    onChange,
}: NumberFieldProps) {
    const unitId = `${id}-unit`;
    const helpId = `${id}-help`;
    const errorId = `${id}-error`;

    return (
        <div className="flex flex-col gap-1.5">
            <label htmlFor={id} className="text-sm font-medium text-ink-950">
                {label}
            </label>
            <div className="relative">
                <input
                    ref={inputRef}
                    id={id}
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    value={value}
                    placeholder={placeholder}
                    aria-invalid={error === undefined ? undefined : true}
                    aria-describedby={describedBy(
                        unitId,
                        help !== undefined && helpId,
                        error !== undefined && errorId,
                    )}
                    onChange={(event) => onChange(event.target.value)}
                    className={inputClass}
                />
                <span
                    id={unitId}
                    aria-hidden
                    className="pointer-events-none absolute inset-y-0 right-3 flex items-center font-mono text-xs text-ink-500"
                >
                    {unit}
                </span>
            </div>
            {help !== undefined && <FieldHelp id={helpId}>{help}</FieldHelp>}
            {error !== undefined && (
                <FieldError id={errorId}>{error}</FieldError>
            )}
        </div>
    );
}

export const inputClass =
    'h-11 w-full rounded-md border border-input bg-card pr-12 pl-3 text-base text-ink-950 tabular-nums transition-colors duration-(--duration-fast) outline-none placeholder:text-ink-400 hover:border-ink-400 focus-visible:border-sun-500 focus-visible:ring-2 focus-visible:ring-ring/30 aria-invalid:border-destructive motion-reduce:transition-none';

type SegmentOption<T extends string> = {
    value: T;
    label: string;
    /** A shorter label for the phone; the full label stays for readers. */
    short?: string;
    id?: string;
};

type SegmentedProps<T extends string> = {
    value: T | null;
    options: readonly SegmentOption<T>[];
    labelledBy: string;
    describedBy?: string;
    invalid?: boolean;
    onChange: (value: T) => void;
};

/** A single choice of a few options (Radix toggle group, radio roles). */
export function Segmented<T extends string>({
    value,
    options,
    labelledBy,
    describedBy: description,
    invalid = false,
    onChange,
}: SegmentedProps<T>) {
    return (
        <ToggleGroup
            type="single"
            spacing={1}
            value={value ?? ''}
            aria-labelledby={labelledBy}
            aria-describedby={description}
            aria-invalid={invalid || undefined}
            onValueChange={(next) => {
                const option = options.find((item) => item.value === next);

                if (option !== undefined) {
                    onChange(option.value);
                }
            }}
            className={cn(
                'h-11 w-full rounded-lg bg-muted p-1',
                invalid && 'ring-1 ring-destructive',
            )}
        >
            {options.map((option) => (
                <ToggleGroupItem
                    key={option.value}
                    id={option.id}
                    value={option.value}
                    className="relative h-9 min-w-0 flex-1 rounded-md px-2 text-sm font-medium text-ink-600 transition-colors duration-(--duration-fast) after:absolute after:inset-x-0 after:-inset-y-1 hover:bg-transparent hover:text-ink-950 focus-visible:ring-2 focus-visible:ring-ring data-[state=on]:bg-card data-[state=on]:font-semibold data-[state=on]:text-ink-950 data-[state=on]:shadow-sm motion-reduce:transition-none"
                >
                    {option.short === undefined ? (
                        option.label
                    ) : (
                        <>
                            <span className="max-sm:sr-only">
                                {option.label}
                            </span>
                            <span aria-hidden className="sm:hidden">
                                {option.short}
                            </span>
                        </>
                    )}
                </ToggleGroupItem>
            ))}
        </ToggleGroup>
    );
}

type ChoiceCardProps = {
    id: string;
    name: string;
    checked: boolean;
    label: string;
    /** A shorter label for the phone; the full label stays for readers. */
    short?: string;
    hint: string;
    picture: ReactNode;
    describedBy?: string;
    invalid?: boolean;
    onSelect: () => void;
};

/**
 * A card of a radio group: a native radio with a picture, a name and a
 * hint. The chosen card is `sun-100` with an `ink-950` frame and a tick.
 */
export function ChoiceCard({
    id,
    name,
    checked,
    label,
    short,
    hint,
    picture,
    describedBy: description,
    invalid = false,
    onSelect,
}: ChoiceCardProps) {
    const reduceMotion = useReducedMotionPreference();

    return (
        <label
            htmlFor={id}
            className={cn(
                'relative flex h-31 cursor-pointer flex-col justify-between rounded-lg border px-2 py-3 transition-colors duration-(--duration-fast) has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring motion-reduce:transition-none sm:h-34 sm:px-3',
                checked
                    ? 'border-ink-950 bg-sun-100 ring-1 ring-ink-950 ring-inset'
                    : 'border-border bg-card hover:border-ink-300',
                invalid && !checked && 'border-destructive',
            )}
        >
            <input
                id={id}
                type="radio"
                name={name}
                checked={checked}
                aria-describedby={description}
                aria-invalid={invalid || undefined}
                onChange={onSelect}
                className="sr-only"
            />
            <span aria-hidden className="flex h-12 items-center pt-2">
                {picture}
            </span>
            <span className="flex items-end justify-between gap-1">
                <span className="flex min-w-0 flex-col gap-0.5">
                    {short === undefined ? (
                        <span className="truncate text-sm font-semibold text-ink-950 sm:text-base">
                            {label}
                        </span>
                    ) : (
                        <>
                            <span className="truncate text-sm font-semibold text-ink-950 max-sm:sr-only sm:text-base">
                                {label}
                            </span>
                            <span
                                aria-hidden
                                className="truncate text-sm font-semibold text-ink-950 sm:hidden"
                            >
                                {short}
                            </span>
                        </>
                    )}
                    <span
                        className={cn(
                            'truncate text-xs max-sm:hidden',
                            checked ? 'text-sun-700' : 'text-ink-500',
                        )}
                    >
                        {hint}
                    </span>
                </span>
                {checked && (
                    <motion.span
                        aria-hidden
                        initial={reduceMotion ? false : { scale: 0.6 }}
                        animate={{ scale: 1 }}
                        transition={{ duration: FAST_SECONDS, ease: EASE_OUT }}
                        className="mb-px flex size-5 shrink-0 items-center justify-center rounded-full bg-ink-950 text-white"
                    >
                        <Check className="size-3" strokeWidth={3} />
                    </motion.span>
                )}
            </span>
        </label>
    );
}
