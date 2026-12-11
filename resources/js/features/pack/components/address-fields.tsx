import type { Address } from '../lib/form';
import { copy } from '../copy';
import { TextField } from './text-field';

/** Ulica | Broj, Poštanski broj | Mjesto in one fieldset. */
export function AddressFields({
    id,
    legend,
    value,
    onChange,
    hint,
    error,
}: {
    id: string;
    legend: string;
    value: Address;
    onChange: (value: Address) => void;
    hint?: string;
    /** Error of the postal code. */
    error?: string;
}) {
    const set =
        (key: keyof Address) =>
        (text: string): void =>
            onChange({ ...value, [key]: text });
    const hintId = hint === undefined ? undefined : `${id}-hint`;

    return (
        <fieldset
            aria-describedby={hintId}
            className="flex min-w-0 flex-col gap-3"
        >
            <legend className="mb-1 text-sm font-semibold text-ink-950">
                {legend}
            </legend>
            <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_7rem]">
                <TextField
                    id={`${id}-street`}
                    label={copy.personal.street}
                    value={value.street}
                    onChange={set('street')}
                    autoComplete="off"
                />
                <TextField
                    id={`${id}-house`}
                    label={copy.personal.houseNo}
                    value={value.houseNo}
                    onChange={set('houseNo')}
                    autoComplete="off"
                />
            </div>
            <div className="grid gap-3 sm:grid-cols-[9rem_minmax(0,1fr)]">
                <TextField
                    id={`${id}-postal`}
                    label={copy.personal.postalCode}
                    value={value.postalCode}
                    onChange={set('postalCode')}
                    inputMode="numeric"
                    maxLength={5}
                    autoComplete="off"
                    error={error}
                />
                <TextField
                    id={`${id}-place`}
                    label={copy.personal.place}
                    value={value.place}
                    onChange={set('place')}
                    autoComplete="off"
                />
            </div>
            {hint !== undefined && (
                <p id={hintId} className="text-xs text-ink-500">
                    {hint}
                </p>
            )}
        </fieldset>
    );
}
