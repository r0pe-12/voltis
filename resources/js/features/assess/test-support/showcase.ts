/**
 * The showcase roof of the Phase A examples for the tests of the assess
 * flow: eMapa building 173393 in Podgorica, its request and its assessment.
 * Every call returns its own copy, so a test cannot change another one.
 */

import assessRequest from '@/fixtures/assess.request.json';
import assess from '@/fixtures/assess.json';
import emapaBuilding from '@/fixtures/buildings-at.emapa.json';
import type {
    AssessRequest,
    AssessResponse,
    BuildingAtResponse,
} from '@/types/contracts';
import { roofTargetFromMap } from '../lib/roof-target';
import type { RoofTarget } from '../lib/roof-target';

/** Every level optional; an array is given whole. */
export type DeepPartial<T> = T extends readonly unknown[]
    ? T
    : T extends object
      ? { [K in keyof T]?: DeepPartial<T[K]> }
      : T;

type Rule = AssessResponse['recommendation']['rules'][number];

type RuleTexts = Omit<Rule, 'id' | 'fired'>;

/** The texts of the rules on the design screen `procjena-1440.png`. */
const SCREEN_RULES: ReadonlyMap<string, RuleTexts> = new Map([
    [
        'R1',
        {
            title: 'Snaga prati godišnju potrošnju',
            explanation: '5.000 kWh ÷ 1.280 kWh po kWp ≈ 3,9 kWp.',
            basis: 'naše zaključivanje iz čl. 68',
        },
    ],
    [
        'R2',
        {
            title: 'Krov ograničava snagu',
            explanation:
                'Još ne možemo provjeriti: najveća snaga krova zavisi od dva parametra koja tim nije potvrdio.',
            basis: 'geometrija',
        },
    ],
    [
        'R3',
        {
            title: 'Priključna snaga ograničava',
            explanation:
                'Ne važi: 3,9 kW je manje od priključne snage (11 kW).',
            basis: 'Zakon o OIE čl. 62 st. 1',
        },
    ],
    [
        'R4',
        {
            title: 'Do 16 kW: neto mjerenje',
            explanation:
                'Pojednostavljeni postupak; CEDIS odlučuje u roku od 30 dana.',
            basis: 'čl. 62, 64, 66, 68',
        },
    ],
    [
        'R10',
        {
            title: 'Možeš dobiti paket dokumenata',
            explanation: 'Snaga je do 16 kW i objekat je u Crnoj Gori.',
            basis: 'čl. 62 st. 4; 153-DEV t. 2',
        },
    ],
]);

/** `fired` of R1…R12, as in the example of `pvgis-assess`. */
const FIRED = [
    true,
    false,
    false,
    true,
    false,
    false,
    false,
    false,
    true,
    true,
    false,
    false,
];

/**
 * The 12 rules of the showcase assessment. R1–R4 and R10 carry the texts of
 * the design screen, the other rules a placeholder.
 */
export const SHOWCASE_RULES: Rule[] = FIRED.map((fired, index) => {
    const id = `R${index + 1}`;
    const placeholder = `Pravilo ${id}`;

    return {
        id,
        fired,
        ...(SCREEN_RULES.get(id) ?? {
            title: placeholder,
            explanation: placeholder,
            basis: placeholder,
        }),
    };
});

/** `@/fixtures/assess.request.json` as it is: nothing the user did not set. */
export const SHOWCASE_REQUEST: AssessRequest = structuredClone(
    assessRequest,
) as AssessRequest;

/** The showcase roof as selected on the map, with no side turned. */
export function showcaseTarget(): RoofTarget {
    const target = roofTargetFromMap(
        {
            kind: 'building',
            building: structuredClone(emapaBuilding) as BuildingAtResponse,
        },
        null,
    );

    if (target === null) {
        throw new Error('The eMapa example gives no roof.');
    }

    return target;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Merges objects level by level; anything else, also an array, replaces. */
function mergeDeep(base: unknown, overrides: unknown): unknown {
    if (!isPlainObject(base) || !isPlainObject(overrides)) {
        return overrides;
    }

    const merged: Record<string, unknown> = { ...base };

    for (const [key, value] of Object.entries(overrides)) {
        if (value !== undefined) {
            merged[key] = mergeDeep(base[key], value);
        }
    }

    return merged;
}

/**
 * `@/fixtures/assess.json` with `SHOWCASE_RULES`, and `overrides` merged
 * over it level by level (an array replaces the whole array).
 */
export function showcaseAssessment(
    overrides: DeepPartial<AssessResponse> = {},
): AssessResponse {
    const base = structuredClone(assess) as AssessResponse;

    base.recommendation.rules = structuredClone(SHOWCASE_RULES);

    return mergeDeep(base, structuredClone(overrides)) as AssessResponse;
}
