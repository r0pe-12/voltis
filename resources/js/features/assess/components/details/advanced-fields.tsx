import { ChevronDown } from 'lucide-react';
import { useId, useState } from 'react';
import { cn } from '@/lib/utils';
import { copy } from '../../copy';
import type { DetailsErrors, OverrideKey } from '../../lib/details-form';
import { formatInputNumber } from '../../lib/numbers';
import type { ParameterIndex } from '../../lib/parameters';
import { overrideId } from './field-ids';
import { NumberField, SectionCard } from './form-parts';

const OVERRIDE_KEYS: readonly OverrideKey[] = [
    'kwp',
    'price_per_kwp',
    'usable_factor',
    'panel_wp_per_m2',
];

type AdvancedFieldsProps = {
    texts: Record<OverrideKey, string>;
    errors: DetailsErrors;
    index: ParameterIndex;
    onChange: (key: OverrideKey, value: string) => void;
};

/**
 * The user's own values, closed until asked for; open by itself while one
 * of them has an error. An empty price means the price of the parameters.
 */
export function AdvancedFields({
    texts,
    errors,
    index,
    onChange,
}: AdvancedFieldsProps) {
    const [open, setOpen] = useState(false);
    const panelId = useId();
    const hasErrors = OVERRIDE_KEYS.some((key) => errors[key] !== undefined);
    const expanded = open || hasErrors;
    const price = index.values.price_per_kwp;
    const pricePlaceholder =
        typeof price === 'number' ? formatInputNumber(price) : undefined;

    return (
        <div className="flex flex-col gap-3">
            <button
                type="button"
                aria-expanded={expanded}
                aria-controls={panelId}
                onClick={() => setOpen(!expanded)}
                className="inline-flex min-h-11 w-fit items-center gap-2 rounded-md px-1 text-sm font-semibold text-ink-950 underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
                <ChevronDown
                    aria-hidden
                    className={cn(
                        'size-4 transition-transform duration-(--duration-fast) motion-reduce:transition-none',
                        expanded && 'rotate-180',
                    )}
                />
                {copy.advanced.toggle}
            </button>
            {expanded && (
                <div id={panelId}>
                    <SectionCard className="grid gap-5 sm:grid-cols-2 sm:gap-x-4">
                        {OVERRIDE_KEYS.map((key) => {
                            const field = copy.advanced.fields[key];
                            const help =
                                key === 'price_per_kwp' &&
                                pricePlaceholder !== undefined
                                    ? copy.advanced.priceHelp(pricePlaceholder)
                                    : field.help;

                            return (
                                <NumberField
                                    key={key}
                                    id={overrideId(key)}
                                    label={field.label}
                                    unit={field.unit}
                                    help={help}
                                    error={errors[key]}
                                    value={texts[key]}
                                    placeholder={
                                        key === 'price_per_kwp'
                                            ? pricePlaceholder
                                            : undefined
                                    }
                                    onChange={(value) => onChange(key, value)}
                                />
                            );
                        })}
                    </SectionCard>
                </div>
            )}
        </div>
    );
}
