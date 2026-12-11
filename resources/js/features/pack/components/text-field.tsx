import type { ComponentProps, ReactNode } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

/** A labelled input with an optional hint and an error tied by aria-describedby. */
export function TextField({
    id,
    label,
    value,
    onChange,
    hint,
    error,
    icon,
    badge,
    className,
    ...inputProps
}: {
    id: string;
    label: string;
    value: string;
    onChange: (value: string) => void;
    hint?: string;
    error?: string;
    icon?: ReactNode;
    badge?: ReactNode;
    className?: string;
} & Omit<ComponentProps<'input'>, 'id' | 'value' | 'onChange'>) {
    const hintId = hint === undefined ? undefined : `${id}-hint`;
    const errorId = error === undefined ? undefined : `${id}-error`;
    const describedBy =
        [errorId, hintId].filter(Boolean).join(' ') || undefined;

    return (
        <div className={cn('flex min-w-0 flex-col gap-1.5', className)}>
            <div className="flex items-center gap-2">
                <Label
                    htmlFor={id}
                    className="text-sm font-medium text-ink-950"
                >
                    {label}
                </Label>
                {badge}
            </div>
            <div className="relative">
                {icon !== undefined && (
                    <span
                        aria-hidden
                        className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-500"
                    >
                        {icon}
                    </span>
                )}
                <Input
                    id={id}
                    value={value}
                    onChange={(event) => onChange(event.target.value)}
                    aria-invalid={error === undefined ? undefined : true}
                    aria-describedby={describedBy}
                    className={cn(
                        'h-11 bg-card text-base',
                        icon !== undefined && 'pl-9',
                    )}
                    {...inputProps}
                />
            </div>
            {error !== undefined && (
                <p
                    id={errorId}
                    className="text-xs font-medium text-destructive"
                >
                    {error}
                </p>
            )}
            {hint !== undefined && (
                <p id={hintId} className="text-xs text-ink-500">
                    {hint}
                </p>
            )}
        </div>
    );
}
