import type { ReactNode } from 'react';
import { copy } from '../../copy';
import type { RoofType } from '../../lib/roof-target';
import { roofTypeId } from './field-ids';
import { ChoiceCard, describedBy, FieldError } from './form-parts';

const ROOF_TYPES: readonly RoofType[] = ['flat', 'mono', 'gable'];

const ERROR_ID = 'roof-type-error';

const lineProps = {
    fill: 'none',
    strokeWidth: 3,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
} as const;

/** The little drawing of each roof type: posts, roof and panels. */
const PICTURES: Record<RoofType, ReactNode> = {
    flat: (
        <svg viewBox="0 0 56 40" className="h-10 w-14">
            <path
                d="M10 34V14H46V34"
                className="stroke-ink-950"
                {...lineProps}
            />
            <path d="M40 14L46 9" className="stroke-sun-500" {...lineProps} />
            <path d="M6 34H50" className="stroke-ink-300" strokeWidth={1.5} />
        </svg>
    ),
    mono: (
        <svg viewBox="0 0 56 40" className="h-10 w-14">
            <path
                d="M10 34V22L46 10V34"
                className="stroke-ink-950"
                {...lineProps}
            />
            <path d="M6 34H50" className="stroke-ink-300" strokeWidth={1.5} />
        </svg>
    ),
    gable: (
        <svg viewBox="0 0 56 40" className="h-10 w-14">
            <path
                d="M12 34V21H44V34"
                className="stroke-ink-950"
                {...lineProps}
            />
            <path
                d="M7 22L28 8L49 22"
                className="stroke-sun-500"
                {...lineProps}
            />
            <path d="M6 34H50" className="stroke-ink-300" strokeWidth={1.5} />
        </svg>
    ),
};

type RoofTypePickerProps = {
    value: RoofType | null;
    onChange: (value: RoofType) => void;
    error?: string;
};

/** „Tip krova": flat, mono or gable, as a radio group of picture cards. */
export function RoofTypePicker({
    value,
    onChange,
    error,
}: RoofTypePickerProps) {
    const invalid = error !== undefined;

    return (
        <fieldset className="flex min-w-0 flex-col gap-3">
            <legend className="mb-3 p-0 text-base font-semibold text-ink-950">
                {copy.roofType.title}
            </legend>
            <div className="grid grid-cols-3 gap-2 sm:gap-3">
                {ROOF_TYPES.map((roofType) => {
                    const option = copy.roofType.options[roofType];

                    return (
                        <ChoiceCard
                            key={roofType}
                            id={roofTypeId(roofType)}
                            name="roof-type"
                            checked={value === roofType}
                            label={option.label}
                            short={option.short}
                            hint={option.hint}
                            picture={PICTURES[roofType]}
                            describedBy={describedBy(invalid && ERROR_ID)}
                            invalid={invalid}
                            onSelect={() => onChange(roofType)}
                        />
                    );
                })}
            </div>
            {invalid && <FieldError id={ERROR_ID}>{error}</FieldError>}
        </fieldset>
    );
}
