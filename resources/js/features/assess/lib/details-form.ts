/**
 * The model of the Detalji krova form: what the user typed (as text, so
 * nothing is reformatted while typing), its validation and its conversion
 * to and from an `AssessRequest`.
 */

import type { AssessRequest } from '@/types/contracts';
import { copy } from '../copy';
import { formatInputNumber, parseLocaleNumber } from './numbers';
import { suggestBuildingType, suggestRoofType } from './roof-target';
import type { BuildingType, RoofTarget, RoofType } from './roof-target';

export type ConsumptionKind = 'kwh_year' | 'bill_monthly_eur' | 'kwh_monthly';

export type OverrideKey =
    | 'kwp'
    | 'price_per_kwp'
    | 'usable_factor'
    | 'panel_wp_per_m2';

export type DetailsForm = {
    roofType: RoofType | null;
    /**
     * The tilt on screen: the one the user picked (`tiltTouched`), else the
     * default of a sloped roof, which is shown but never sent.
     */
    tiltDeg: number | null;
    tiltTouched: boolean;
    consumptionKind: ConsumptionKind;
    /** The yearly kWh or the monthly bill, by `consumptionKind`. */
    consumptionText: string;
    /** 12 texts, January first. */
    monthlyTexts: string[];
    connectionText: string;
    phases: 1 | 3 | null;
    hasDiscount: boolean;
    buildingType: BuildingType;
    /** `usable_factor` is in percent. */
    overrideTexts: Record<OverrideKey, string>;
};

export type DetailsAction =
    | { type: 'roofType'; value: RoofType; defaultTiltSloped: number | null }
    | { type: 'tilt'; value: number }
    | { type: 'resetTilt'; defaultTiltSloped: number | null }
    | { type: 'defaults'; defaultTiltSloped: number | null }
    | {
          type: 'retarget';
          target: RoofTarget;
          roofType: RoofType | null;
          defaultTiltSloped: number | null;
      }
    | { type: 'consumptionKind'; value: ConsumptionKind }
    | { type: 'consumptionText'; value: string }
    | { type: 'monthText'; index: number; value: string }
    | { type: 'connectionText'; value: string }
    | { type: 'phases'; value: 1 | 3 }
    | { type: 'discount'; value: boolean }
    | { type: 'buildingType'; value: BuildingType }
    | { type: 'overrideText'; key: OverrideKey; value: string };

export type DetailsErrors = Partial<
    Record<
        'roofType' | 'consumption' | 'connection' | 'phases' | OverrideKey,
        string
    >
>;

const MONTHS_IN_YEAR = 12;

/** The range of the tilt slider, in degrees. */
const MIN_TILT_DEG = 0;

const MAX_TILT_DEG = 60;

/** The connection power is entered with at most this many decimals. */
const MAX_CONNECTION_DECIMALS = 2;

const MIN_PERCENT = 1;

const MAX_PERCENT = 100;

const OVERRIDE_KEYS: readonly OverrideKey[] = [
    'kwp',
    'price_per_kwp',
    'usable_factor',
    'panel_wp_per_m2',
];

const SPACES = /[  ]/g;

const DECIMALS_AFTER_COMMA = /,(\d*)$/;

const DIGITS_AROUND_DOT = /^-?(\d+)\.(\d+)$/;

function isSloped(roofType: RoofType | null): boolean {
    return roofType === 'mono' || roofType === 'gable';
}

/** The tilt shown while the user has not picked one. */
function untouchedTilt(
    roofType: RoofType | null,
    defaultTiltSloped: number | null,
): number | null {
    return isSloped(roofType) ? defaultTiltSloped : null;
}

function isBlank(text: string): boolean {
    return text.replace(SPACES, '') === '';
}

/**
 * How many digits `text` has after its decimal sign: `11,25` → 2, `11,` → 0,
 * `3.9555` → 4. A dot that groups thousands (`1.500`) is no decimal sign.
 */
function decimalDigits(text: string): number {
    const compact = text.replace(SPACES, '');
    const afterComma = DECIMALS_AFTER_COMMA.exec(compact);

    if (afterComma !== null) {
        return afterComma[1].length;
    }

    const aroundDot = DIGITS_AROUND_DOT.exec(compact);
    const value = parseLocaleNumber(compact);

    if (aroundDot === null || value === null) {
        return 0;
    }

    const groupsThousands =
        Math.abs(value) === Number(aroundDot[1] + aroundDot[2]);

    return groupsThousands ? 0 : aroundDot[2].length;
}

function positiveNumber(text: string): number | null {
    const value = parseLocaleNumber(text);

    return value !== null && value > 0 ? value : null;
}

/** The connection power in kW, or null for text the form does not accept. */
function connectionPower(text: string): number | null {
    return decimalDigits(text) > MAX_CONNECTION_DECIMALS
        ? null
        : positiveNumber(text);
}

/** The 12 monthly values, or null unless every month can be read. */
function readMonths(monthlyTexts: string[]): number[] | null {
    if (monthlyTexts.length !== MONTHS_IN_YEAR) {
        return null;
    }

    const values: number[] = [];

    for (const text of monthlyTexts) {
        const value = parseLocaleNumber(text);

        if (value === null) {
            return null;
        }

        values.push(value);
    }

    return values;
}

/** The 12 months of a valid entry: none negative and a sum above 0. */
function monthlyConsumption(monthlyTexts: string[]): number[] | null {
    const values = readMonths(monthlyTexts);

    if (values === null || values.some((value) => value < 0)) {
        return null;
    }

    return values.reduce((sum, value) => sum + value, 0) > 0 ? values : null;
}

function percentToFactor(percent: number): number {
    return percent / MAX_PERCENT;
}

function factorToPercent(factor: number): number {
    return factor * MAX_PERCENT;
}

/** The request value of an override text; null for an empty or bad one. */
function overrideValue(key: OverrideKey, text: string): number | null {
    const value = parseLocaleNumber(text);

    if (value === null) {
        return null;
    }

    return key === 'usable_factor' ? percentToFactor(value) : value;
}

function overrideError(key: OverrideKey, text: string): string | null {
    if (isBlank(text)) {
        return null;
    }

    const value = parseLocaleNumber(text);

    if (key === 'usable_factor') {
        return value !== null && value >= MIN_PERCENT && value <= MAX_PERCENT
            ? null
            : copy.advanced.errors.percent;
    }

    return value !== null && value > 0 ? null : copy.advanced.errors.positive;
}

/** The form for a roof nobody filled in yet. */
export function emptyDetailsForm(
    target: RoofTarget | null,
    defaultTiltSloped: number | null,
): DetailsForm {
    const roofType = target === null ? null : suggestRoofType(target);

    return {
        roofType,
        tiltDeg: untouchedTilt(roofType, defaultTiltSloped),
        tiltTouched: false,
        consumptionKind: 'kwh_year',
        consumptionText: '',
        monthlyTexts: Array.from({ length: MONTHS_IN_YEAR }, () => ''),
        connectionText: '',
        phases: null,
        hasDiscount: false,
        buildingType: target === null ? 'house' : suggestBuildingType(target),
        overrideTexts: {
            kwp: '',
            price_per_kwp: '',
            usable_factor: '',
            panel_wp_per_m2: '',
        },
    };
}

export function detailsFormReducer(
    form: DetailsForm,
    action: DetailsAction,
): DetailsForm {
    switch (action.type) {
        case 'roofType':
            return {
                ...form,
                roofType: action.value,
                tiltDeg: form.tiltTouched
                    ? form.tiltDeg
                    : untouchedTilt(action.value, action.defaultTiltSloped),
            };
        case 'tilt':
            if (!Number.isFinite(action.value)) {
                return form;
            }

            return {
                ...form,
                tiltDeg: Math.min(
                    MAX_TILT_DEG,
                    Math.max(MIN_TILT_DEG, Math.round(action.value)),
                ),
                tiltTouched: true,
            };
        case 'resetTilt':
            return {
                ...form,
                tiltDeg: untouchedTilt(form.roofType, action.defaultTiltSloped),
                tiltTouched: false,
            };
        case 'defaults':
            if (
                !isSloped(form.roofType) ||
                form.tiltTouched ||
                form.tiltDeg !== null
            ) {
                return form;
            }

            return { ...form, tiltDeg: action.defaultTiltSloped };
        case 'retarget': {
            const roofType = action.roofType ?? suggestRoofType(action.target);

            return {
                ...form,
                roofType,
                tiltDeg: untouchedTilt(roofType, action.defaultTiltSloped),
                tiltTouched: false,
                buildingType: suggestBuildingType(action.target),
            };
        }
        case 'consumptionKind':
            return { ...form, consumptionKind: action.value };
        case 'consumptionText':
            return { ...form, consumptionText: action.value };
        case 'monthText':
            if (
                !Number.isInteger(action.index) ||
                action.index < 0 ||
                action.index >= form.monthlyTexts.length
            ) {
                return form;
            }

            return {
                ...form,
                monthlyTexts: form.monthlyTexts.map((text, index) =>
                    index === action.index ? action.value : text,
                ),
            };
        case 'connectionText':
            // Typing stops at the last decimal the connection power takes.
            if (decimalDigits(action.value) > MAX_CONNECTION_DECIMALS) {
                return form;
            }

            return { ...form, connectionText: action.value };
        case 'phases':
            return { ...form, phases: action.value };
        case 'discount':
            return { ...form, hasDiscount: action.value };
        case 'buildingType':
            return { ...form, buildingType: action.value };
        case 'overrideText':
            return {
                ...form,
                overrideTexts: {
                    ...form.overrideTexts,
                    [action.key]: action.value,
                },
            };
    }
}

function consumptionFromRequest(
    consumption: AssessRequest['consumption'],
    form: DetailsForm,
): DetailsForm {
    if (consumption.kind === 'kwh_monthly') {
        const { values } = consumption;

        return {
            ...form,
            consumptionKind: consumption.kind,
            monthlyTexts:
                values?.length === MONTHS_IN_YEAR
                    ? values.map(formatInputNumber)
                    : form.monthlyTexts,
        };
    }

    return {
        ...form,
        consumptionKind: consumption.kind,
        consumptionText:
            consumption.value === null
                ? ''
                : formatInputNumber(consumption.value),
    };
}

function overridesFromRequest(
    overrides: AssessRequest['overrides'],
): DetailsForm['overrideTexts'] {
    const text = (value: number | null): string =>
        value === null ? '' : formatInputNumber(value);

    return {
        kwp: text(overrides.kwp),
        price_per_kwp: text(overrides.price_per_kwp),
        usable_factor: text(
            overrides.usable_factor === null
                ? null
                : factorToPercent(overrides.usable_factor),
        ),
        panel_wp_per_m2: text(overrides.panel_wp_per_m2),
    };
}

/**
 * The tilt of `form` after the draft was applied to it. A tilt in the draft
 * is one the user picked. `tilt_deg: null` means the user picked none: a
 * sloped roof keeps the default tilt of `base` on screen, a flat roof and a
 * tilt the user once picked in `base` show none (the server chooses it). A
 * draft that does not mention the tilt leaves the user's pick as it is.
 */
function tiltFromRequest(
    tiltDeg: number | null | undefined,
    roofType: RoofType | null,
    base: DetailsForm,
): Pick<DetailsForm, 'tiltDeg' | 'tiltTouched'> {
    if (typeof tiltDeg === 'number') {
        return { tiltDeg, tiltTouched: true };
    }

    if (tiltDeg === undefined && base.tiltTouched) {
        return { tiltDeg: base.tiltDeg, tiltTouched: true };
    }

    return {
        tiltDeg: isSloped(roofType) && !base.tiltTouched ? base.tiltDeg : null,
        tiltTouched: false,
    };
}

/**
 * `base` with every form field the draft holds written over it. The roof
 * itself (`building_id`, `emapa_building_id`, `polygon`, `aspect_deg`) is
 * no part of the form and is skipped.
 */
export function formFromRequest(
    draft: Partial<AssessRequest>,
    base: DetailsForm,
): DetailsForm {
    let form: DetailsForm = { ...base };

    if (draft.roof_type !== undefined) {
        form.roofType = draft.roof_type;
    }

    form = { ...form, ...tiltFromRequest(draft.tilt_deg, form.roofType, base) };

    if (draft.consumption !== undefined) {
        form = consumptionFromRequest(draft.consumption, form);
    }

    if (draft.connection_kw !== undefined) {
        form.connectionText = formatInputNumber(draft.connection_kw);
    }

    if (draft.phases !== undefined) {
        form.phases = draft.phases;
    }

    if (draft.has_discount !== undefined) {
        form.hasDiscount = draft.has_discount;
    }

    if (draft.building_type !== undefined) {
        form.buildingType = draft.building_type;
    }

    if (draft.overrides !== undefined) {
        form.overrideTexts = overridesFromRequest(draft.overrides);
    }

    return form;
}

function consumptionError(form: DetailsForm): string | null {
    const valid =
        form.consumptionKind === 'kwh_monthly'
            ? monthlyConsumption(form.monthlyTexts) !== null
            : positiveNumber(form.consumptionText) !== null;

    return valid ? null : copy.consumption.errors[form.consumptionKind];
}

/** The error text of every field the request cannot be built from. */
export function validateDetailsForm(form: DetailsForm): DetailsErrors {
    const errors: DetailsErrors = {};

    if (form.roofType === null) {
        errors.roofType = copy.roofType.error;
    }

    const consumption = consumptionError(form);

    if (consumption !== null) {
        errors.consumption = consumption;
    }

    if (connectionPower(form.connectionText) === null) {
        errors.connection = copy.connection.power.error;
    }

    if (form.phases === null) {
        errors.phases = copy.connection.phases.error;
    }

    for (const key of OVERRIDE_KEYS) {
        const error = overrideError(key, form.overrideTexts[key]);

        if (error !== null) {
            errors[key] = error;
        }
    }

    return errors;
}

function overridesToRequest(
    overrideTexts: DetailsForm['overrideTexts'],
): AssessRequest['overrides'] {
    return {
        kwp: overrideValue('kwp', overrideTexts.kwp),
        price_per_kwp: overrideValue(
            'price_per_kwp',
            overrideTexts.price_per_kwp,
        ),
        usable_factor: overrideValue(
            'usable_factor',
            overrideTexts.usable_factor,
        ),
        panel_wp_per_m2: overrideValue(
            'panel_wp_per_m2',
            overrideTexts.panel_wp_per_m2,
        ),
    };
}

/** The consumption as far as it can be read; undefined when it cannot. */
function readableConsumption(
    form: DetailsForm,
): AssessRequest['consumption'] | undefined {
    if (form.consumptionKind === 'kwh_monthly') {
        const values = readMonths(form.monthlyTexts);

        return values === null
            ? undefined
            : { kind: form.consumptionKind, value: null, values };
    }

    const value = parseLocaleNumber(form.consumptionText);

    return value === null
        ? undefined
        : { kind: form.consumptionKind, value, values: null };
}

/** The tilt and the side as sent: only what the user set (M13). */
function userOrientation(
    form: DetailsForm,
    target: RoofTarget | null,
): Pick<AssessRequest, 'tilt_deg' | 'aspect_deg'> {
    return {
        tilt_deg: form.tiltTouched ? form.tiltDeg : null,
        aspect_deg:
            target === null || form.roofType === 'flat'
                ? null
                : target.aspectDeg,
    };
}

function roofOfRequest(
    target: RoofTarget,
): Pick<AssessRequest, 'building_id' | 'emapa_building_id' | 'polygon'> {
    return {
        building_id: target.buildingId,
        emapa_building_id: target.emapaId,
        polygon: target.polygon,
    };
}

/**
 * The request for a form without errors (`validateDetailsForm`); a form with
 * errors throws rather than sending a made-up number. A tilt the user did
 * not pick and a side the user did not turn go as null, and a flat roof
 * sends no side.
 */
export function toAssessRequest(
    form: DetailsForm,
    target: RoofTarget,
): AssessRequest {
    const consumption = readableConsumption(form);
    const connectionKw = connectionPower(form.connectionText);
    const hasErrors = Object.keys(validateDetailsForm(form)).length > 0;

    if (
        hasErrors ||
        form.roofType === null ||
        form.phases === null ||
        consumption === undefined ||
        connectionKw === null
    ) {
        throw new Error('An assess request needs a form without errors.');
    }

    return {
        ...roofOfRequest(target),
        roof_type: form.roofType,
        ...userOrientation(form, target),
        consumption,
        connection_kw: connectionKw,
        phases: form.phases,
        has_discount: form.hasDiscount,
        building_type: form.buildingType,
        overrides: overridesToRequest(form.overrideTexts),
    };
}

/**
 * The form as a draft for `useAssessmentStore.setDraft`. `setDraft` merges
 * shallowly, so a field that cannot be read is set to undefined and the
 * tilt and the side to null: the draft never keeps a value the form no
 * longer shows. Without a roof the roof keys are left out.
 */
export function toDraft(
    form: DetailsForm,
    target: RoofTarget | null,
): Partial<AssessRequest> {
    return {
        ...(target === null ? {} : roofOfRequest(target)),
        roof_type: form.roofType ?? undefined,
        ...userOrientation(form, target),
        consumption: readableConsumption(form),
        connection_kw: parseLocaleNumber(form.connectionText) ?? undefined,
        phases: form.phases ?? undefined,
        has_discount: form.hasDiscount,
        building_type: form.buildingType,
        overrides: overridesToRequest(form.overrideTexts),
    };
}
