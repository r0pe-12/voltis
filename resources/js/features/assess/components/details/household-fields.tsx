import { ChevronDown } from 'lucide-react';
import { useId } from 'react';
import { cn } from '@/lib/utils';
import type { SourceInfo } from '@/types/contracts';
import { copy } from '../../copy';
import type { BuildingType } from '../../lib/roof-target';
import { SourceMark } from '../source-mark';
import { inputClass, Segmented } from './form-parts';

const BUILDING_TYPES: readonly BuildingType[] = [
    'house',
    'apartment_building',
    'other',
];

const DISCOUNT_OPTIONS = [
    { value: 'no', label: copy.household.discount.no },
    { value: 'yes', label: copy.household.discount.yes },
] as const;

type HouseholdFieldsProps = {
    hasDiscount: boolean;
    buildingType: BuildingType;
    sources: Record<string, SourceInfo>;
    onDiscount: (hasDiscount: boolean) => void;
    onBuildingType: (buildingType: BuildingType) => void;
};

function isBuildingType(value: string): value is BuildingType {
    return BUILDING_TYPES.some((type) => type === value);
}

/**
 * The discount on electricity, marked with the source of the discount
 * rate, and the kind of building.
 */
export function HouseholdFields({
    hasDiscount,
    buildingType,
    sources,
    onDiscount,
    onBuildingType,
}: HouseholdFieldsProps) {
    const discountLabelId = useId();
    const buildingTypeId = useId();

    return (
        <div className="grid gap-5 sm:grid-cols-2 sm:gap-4">
            <div className="flex flex-col gap-1.5">
                <div className="flex min-h-6 flex-wrap items-center gap-2">
                    <span
                        id={discountLabelId}
                        className="text-sm font-medium text-ink-950"
                    >
                        {copy.household.discount.label}
                    </span>
                    <SourceMark src="param:discount_rate_a" sources={sources} />
                </div>
                <Segmented
                    value={hasDiscount ? 'yes' : 'no'}
                    options={DISCOUNT_OPTIONS}
                    labelledBy={discountLabelId}
                    onChange={(value) => onDiscount(value === 'yes')}
                />
            </div>
            <div className="flex flex-col gap-1.5">
                <label
                    htmlFor={buildingTypeId}
                    className="flex min-h-6 items-center text-sm font-medium text-ink-950"
                >
                    {copy.household.buildingType.label}
                </label>
                <div className="relative">
                    <select
                        id={buildingTypeId}
                        value={buildingType}
                        onChange={(event) => {
                            if (isBuildingType(event.target.value)) {
                                onBuildingType(event.target.value);
                            }
                        }}
                        className={cn(
                            inputClass,
                            'cursor-pointer appearance-none pr-10',
                        )}
                    >
                        {BUILDING_TYPES.map((type) => (
                            <option key={type} value={type}>
                                {copy.household.buildingType.options[type]}
                            </option>
                        ))}
                    </select>
                    <ChevronDown
                        aria-hidden
                        className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-ink-600"
                    />
                </div>
            </div>
        </div>
    );
}
