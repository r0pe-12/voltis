import { ArrowRight, TriangleAlert } from 'lucide-react';
import { useEffect, useId, useRef } from 'react';
import { cn } from '@/lib/utils';
import { copy } from '../../copy';
import type { ConsumptionKind } from '../../lib/details-form';
import { formatCompact } from '../../lib/numbers';
import type { BillBlock } from '../../lib/parameters';
import { CONSUMPTION_VALUE_ID, monthId } from './field-ids';
import {
    describedBy,
    FieldError,
    FieldHelp,
    inputClass,
    NumberField,
    SectionHeading,
    Segmented,
} from './form-parts';

const KINDS: readonly ConsumptionKind[] = [
    'kwh_year',
    'bill_monthly_eur',
    'kwh_monthly',
];

const KIND_OPTIONS = KINDS.map((kind) => ({
    value: kind,
    ...copy.consumption.kinds[kind],
}));

type ConsumptionFieldProps = {
    kind: ConsumptionKind;
    /** The yearly kWh or the monthly bill, by `kind`. */
    text: string;
    monthlyTexts: string[];
    error?: string;
    /** What stops the bill from being turned into kWh, or null. */
    billBlock: BillBlock | null;
    onKind: (kind: ConsumptionKind) => void;
    onText: (text: string) => void;
    onMonth: (index: number, text: string) => void;
};

/**
 * „Potrošnja struje": the yearly kWh, the monthly bill or 12 months of kWh.
 * With a bill the user can switch to kWh when the tariffs are not confirmed
 * or the server could not convert the bill; the yearly field then takes
 * the focus.
 */
export function ConsumptionField({
    kind,
    text,
    monthlyTexts,
    error,
    billBlock,
    onKind,
    onText,
    onMonth,
}: ConsumptionFieldProps) {
    const titleId = useId();
    const noteId = useId();
    const valueRef = useRef<HTMLInputElement>(null);
    const focusYearly = useRef(false);

    useEffect(() => {
        if (kind === 'kwh_year' && focusYearly.current) {
            focusYearly.current = false;
            valueRef.current?.focus();
        }
    }, [kind]);

    const isBill = kind === 'bill_monthly_eur';
    const showNote = isBill && billBlock !== null;
    const field = copy.consumption.fields[kind];

    return (
        <section aria-labelledby={titleId} className="flex flex-col gap-5">
            <SectionHeading
                id={titleId}
                title={copy.consumption.title}
                help={copy.consumption.help}
            />
            <Segmented
                value={kind}
                options={KIND_OPTIONS}
                labelledBy={titleId}
                onChange={onKind}
            />
            {kind === 'kwh_monthly' ? (
                <MonthlyInputs
                    texts={monthlyTexts}
                    error={error}
                    onMonth={onMonth}
                />
            ) : (
                <NumberField
                    key={kind}
                    id={CONSUMPTION_VALUE_ID}
                    inputRef={valueRef}
                    label={field.label}
                    unit={field.unit}
                    help={field.help}
                    error={error}
                    value={text}
                    onChange={onText}
                />
            )}
            {showNote && (
                <p
                    id={noteId}
                    className="flex items-start gap-2 rounded-md bg-warning-soft px-3 py-2.5 text-sm text-warning"
                >
                    <TriangleAlert
                        aria-hidden
                        className="mt-0.5 size-4 shrink-0"
                    />
                    {billBlock?.kind === 'connection'
                        ? copy.consumption.billAboveTiers(
                              formatCompact(billBlock.maxKw, 1),
                          )
                        : copy.consumption.billPending}
                </p>
            )}
            {isBill && (showNote || error !== undefined) && (
                <button
                    type="button"
                    onClick={() => {
                        focusYearly.current = true;
                        onKind('kwh_year');
                    }}
                    className="inline-flex min-h-11 w-fit items-center gap-2 rounded-md border border-border bg-card px-4 text-sm font-semibold text-ink-950 transition-colors duration-(--duration-fast) hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none motion-reduce:transition-none"
                >
                    {copy.consumption.useKwh}
                    <ArrowRight aria-hidden className="size-4" />
                </button>
            )}
        </section>
    );
}

function MonthlyInputs({
    texts,
    error,
    onMonth,
}: {
    texts: string[];
    error?: string;
    onMonth: (index: number, text: string) => void;
}) {
    const field = copy.consumption.fields.kwh_monthly;
    const titleId = useId();
    const helpId = useId();
    const errorId = useId();
    const invalid = error !== undefined;

    return (
        <div
            role="group"
            aria-labelledby={titleId}
            className="flex flex-col gap-1.5"
        >
            <span id={titleId} className="text-sm font-medium text-ink-950">
                {field.label}
            </span>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 sm:gap-3">
                {copy.months.map((month, index) => (
                    <div key={month.label} className="flex flex-col gap-1">
                        <label
                            htmlFor={monthId(index)}
                            className="font-mono text-xs text-ink-600"
                        >
                            {month.label}
                        </label>
                        <input
                            id={monthId(index)}
                            type="text"
                            inputMode="decimal"
                            autoComplete="off"
                            value={texts[index] ?? ''}
                            aria-invalid={invalid || undefined}
                            aria-describedby={describedBy(
                                helpId,
                                invalid && errorId,
                            )}
                            onChange={(event) =>
                                onMonth(index, event.target.value)
                            }
                            className={cn(inputClass, 'pr-3')}
                        />
                    </div>
                ))}
            </div>
            <FieldHelp id={helpId}>{field.help}</FieldHelp>
            {invalid && <FieldError id={errorId}>{error}</FieldError>}
        </div>
    );
}
