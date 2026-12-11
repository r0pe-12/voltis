/**
 * What the assess flow keeps in `sessionStorage`, so a reload of `/procjena`
 * or `/procjena/{id}` loses nothing: the roof and the form of Detalji krova,
 * and the last assessment. Storage may be blocked, full or hold anything, so
 * every read and write is guarded and unreadable content counts as missing.
 */

import type { AssessResponse } from '@/types/contracts';
import type { ConsumptionKind, DetailsForm, OverrideKey } from './details-form';
import type { BuildingType, RoofTarget, RoofType } from './roof-target';

export type DetailsSession = { target: RoofTarget; form: DetailsForm | null };

const DETAILS_KEY = 'voltis-assess';

const ASSESSMENT_KEY = 'voltis-assess-result';

const VERSION = 1;

const MONTHS_IN_YEAR = 12;

const TARGET_SOURCES: readonly RoofTarget['source'][] = [
    'emapa',
    'overture',
    'drawn',
];

const ROOF_TYPES: readonly RoofType[] = ['flat', 'mono', 'gable'];

const BUILDING_TYPES: readonly BuildingType[] = [
    'house',
    'apartment_building',
    'other',
];

const CONSUMPTION_KINDS: readonly ConsumptionKind[] = [
    'kwh_year',
    'bill_monthly_eur',
    'kwh_monthly',
];

const OVERRIDE_KEYS: readonly OverrideKey[] = [
    'kwp',
    'price_per_kwp',
    'usable_factor',
    'panel_wp_per_m2',
];

type Stored = Record<string, unknown>;

function isRecord(value: unknown): value is Stored {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isOneOf<T>(options: readonly T[], value: unknown): value is T {
    return options.some((option) => option === value);
}

function isNullOr(type: 'string' | 'number', value: unknown): boolean {
    return value === null || typeof value === type;
}

function isPoint(value: unknown): boolean {
    return (
        Array.isArray(value) &&
        value.length >= 2 &&
        value.every((coordinate) => typeof coordinate === 'number')
    );
}

function isRing(value: unknown): boolean {
    return Array.isArray(value) && value.every(isPoint);
}

function isPolygon(value: unknown): boolean {
    return (
        isRecord(value) &&
        value.type === 'Polygon' &&
        Array.isArray(value.coordinates) &&
        value.coordinates.every(isRing)
    );
}

function isParcel(value: unknown): boolean {
    return (
        isRecord(value) &&
        typeof value.parcelNo === 'string' &&
        typeof value.cadastralMunicipality === 'string' &&
        typeof value.municipality === 'string'
    );
}

function isRoofTarget(value: unknown): value is RoofTarget {
    return (
        isRecord(value) &&
        isOneOf(TARGET_SOURCES, value.source) &&
        isNullOr('string', value.buildingId) &&
        isNullOr('number', value.emapaId) &&
        (value.polygon === null || isPolygon(value.polygon)) &&
        (value.outline === null || isRing(value.outline)) &&
        isNullOr('number', value.aspectDeg) &&
        isNullOr('number', value.areaM2) &&
        isNullOr('string', value.areaSrc) &&
        isNullOr('number', value.numFloors) &&
        isNullOr('string', value.buildingClass) &&
        isNullOr('string', value.roofShape) &&
        isNullOr('string', value.roofCode) &&
        (value.parcel === null || isParcel(value.parcel)) &&
        isRecord(value.sources)
    );
}

function isTextList(value: unknown, length: number): boolean {
    return (
        Array.isArray(value) &&
        value.length === length &&
        value.every((text) => typeof text === 'string')
    );
}

function isOverrideTexts(value: unknown): boolean {
    return (
        isRecord(value) &&
        OVERRIDE_KEYS.every((key) => typeof value[key] === 'string')
    );
}

function isDetailsForm(value: unknown): value is DetailsForm {
    return (
        isRecord(value) &&
        (value.roofType === null || isOneOf(ROOF_TYPES, value.roofType)) &&
        isNullOr('number', value.tiltDeg) &&
        typeof value.tiltTouched === 'boolean' &&
        isOneOf(CONSUMPTION_KINDS, value.consumptionKind) &&
        typeof value.consumptionText === 'string' &&
        isTextList(value.monthlyTexts, MONTHS_IN_YEAR) &&
        typeof value.connectionText === 'string' &&
        (value.phases === null || value.phases === 1 || value.phases === 3) &&
        typeof value.hasDiscount === 'boolean' &&
        isOneOf(BUILDING_TYPES, value.buildingType) &&
        isOverrideTexts(value.overrideTexts)
    );
}

/** The stored value of `key` when it was written by this version. */
function read(key: string): Stored | null {
    try {
        const raw = sessionStorage.getItem(key);

        if (raw === null) {
            return null;
        }

        const stored: unknown = JSON.parse(raw);

        return isRecord(stored) && stored.v === VERSION ? stored : null;
    } catch {
        return null;
    }
}

function write(key: string, value: Stored): void {
    try {
        sessionStorage.setItem(key, JSON.stringify({ v: VERSION, ...value }));
    } catch {
        // Blocked or full storage: the flow goes on without it.
    }
}

export function saveDetailsSession(state: DetailsSession): void {
    write(DETAILS_KEY, { target: state.target, form: state.form });
}

/**
 * The saved roof and form; null without a readable roof. A form that cannot
 * be read is dropped and the roof is kept.
 */
export function loadDetailsSession(): DetailsSession | null {
    const stored = read(DETAILS_KEY);

    if (stored === null || !isRoofTarget(stored.target)) {
        return null;
    }

    return {
        target: stored.target,
        form: isDetailsForm(stored.form) ? stored.form : null,
    };
}

/** Remembers the last assessment only. */
export function rememberAssessment(result: AssessResponse): void {
    write(ASSESSMENT_KEY, { result });
}

/**
 * Whether a stored value has the blocks of an assessment the result page
 * reads, so content of another shape is treated as missing.
 */
function isAssessment(value: unknown): value is Stored {
    return (
        isRecord(value) &&
        typeof value.id === 'string' &&
        typeof value.fetched_at === 'string' &&
        typeof value.stale === 'boolean' &&
        isRecord(value.inputs) &&
        isRecord(value.roof) &&
        isRecord(value.production) &&
        isRecord(value.recommendation) &&
        Array.isArray(value.recommendation.rules) &&
        (value.economics === null || isRecord(value.economics)) &&
        isRecord(value.sources)
    );
}

/** The remembered assessment when it is the one with this `id`. */
export function recallAssessment(id: string): AssessResponse | null {
    const result = read(ASSESSMENT_KEY)?.result;

    if (!isAssessment(result) || result.id !== id) {
        return null;
    }

    return result as unknown as AssessResponse;
}
