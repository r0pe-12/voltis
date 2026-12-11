import { Check, TriangleAlert } from 'lucide-react';
import { cn } from '@/lib/utils';

type ParameterStatusProps = {
    needsSource: boolean;
};

/**
 * Whether the team has confirmed a parameter's value (izvori-1440): a grey
 * „potvrđeno" pill with a check, or a dashed sun „nepotvrđeno" pill with a
 * warning sign. The word is always written out, so the state never rests
 * on colour alone.
 */
export function ParameterStatus({ needsSource }: ParameterStatusProps) {
    return (
        <span
            className={cn(
                'inline-flex h-[22px] shrink-0 items-center gap-1 rounded-full border px-2 font-mono text-[11px] leading-none whitespace-nowrap',
                needsSource
                    ? 'border-dashed border-sun-400 bg-warning-soft text-warning'
                    : 'border-transparent bg-muted text-muted-foreground',
            )}
        >
            {needsSource ? (
                <TriangleAlert aria-hidden className="size-3 shrink-0" />
            ) : (
                <Check aria-hidden className="size-3 shrink-0" />
            )}
            {needsSource ? 'nepotvrđeno' : 'potvrđeno'}
        </span>
    );
}
