/**
 * The ids of the Detalji krova fields, so the page can focus the first
 * field with an error.
 */

import type {
    ConsumptionKind,
    DetailsErrors,
    OverrideKey,
} from '../../lib/details-form';
import type { RoofType } from '../../lib/roof-target';

export const roofTypeId = (roofType: RoofType): string =>
    `roof-type-${roofType}`;

export const CONSUMPTION_VALUE_ID = 'consumption-value';

export const monthId = (index: number): string => `consumption-month-${index}`;

export const CONNECTION_POWER_ID = 'connection-power';

export const phasesId = (phases: 1 | 3): string =>
    `connection-phases-${phases}`;

export const overrideId = (key: OverrideKey): string => `override-${key}`;

/** The fields in the order the form shows them. */
const FIELD_ORDER: readonly (keyof DetailsErrors)[] = [
    'roofType',
    'consumption',
    'connection',
    'phases',
    'kwp',
    'price_per_kwp',
    'usable_factor',
    'panel_wp_per_m2',
];

/** The id of the element to focus for the first field with an error. */
export function firstErrorFieldId(
    errors: DetailsErrors,
    consumptionKind: ConsumptionKind,
): string | null {
    const field = FIELD_ORDER.find((key) => errors[key] !== undefined);

    switch (field) {
        case undefined:
            return null;
        case 'roofType':
            return roofTypeId('flat');
        case 'consumption':
            return consumptionKind === 'kwh_monthly'
                ? monthId(0)
                : CONSUMPTION_VALUE_ID;
        case 'connection':
            return CONNECTION_POWER_ID;
        case 'phases':
            return phasesId(1);
        default:
            return overrideId(field);
    }
}
