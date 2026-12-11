import { describe, expect, it } from 'vite-plus/test';
import overture from '@/fixtures/buildings-at.overture.json';
import type { BuildingAtResponse } from '@/types/contracts';
import { SHOWCASE_REQUEST, showcaseTarget } from '../test-support/showcase';
import {
    detailsFormReducer,
    emptyDetailsForm,
    formFromRequest,
    toAssessRequest,
    toDraft,
    validateDetailsForm,
} from './details-form';
import type { DetailsForm } from './details-form';
import { resolveRoofTarget, roofTargetFromMap } from './roof-target';
import type { RoofTarget } from './roof-target';

const filled = (): DetailsForm => ({
    ...emptyDetailsForm(showcaseTarget(), 30),
    roofType: 'gable',
    tiltDeg: 30,
    consumptionText: '5.000',
    connectionText: '11',
    phases: 3,
});

const MONTHS = [
    '246',
    '273',
    '409',
    '468',
    '533',
    '569',
    '620',
    '578',
    '460',
    '374',
    '244',
    '219',
];

const NO_OVERRIDES = {
    kwp: '',
    price_per_kwp: '',
    usable_factor: '',
    panel_wp_per_m2: '',
};

function overtureTarget(): RoofTarget {
    const target = roofTargetFromMap(
        { kind: 'building', building: overture as BuildingAtResponse },
        null,
    );

    if (target === null) {
        throw new Error('The Overture example gives no roof.');
    }

    return target;
}

describe('emptyDetailsForm', () => {
    it('starts from the roof: suggested type, default tilt, nothing typed', () => {
        expect(emptyDetailsForm(showcaseTarget(), 30)).toEqual({
            roofType: 'gable',
            tiltDeg: 30,
            tiltTouched: false,
            consumptionKind: 'kwh_year',
            consumptionText: '',
            monthlyTexts: Array(12).fill(''),
            connectionText: '',
            phases: null,
            hasDiscount: false,
            buildingType: 'house',
            overrideTexts: NO_OVERRIDES,
        });
    });

    it('has no tilt before the parameters arrive or without a sloped roof', () => {
        expect(emptyDetailsForm(showcaseTarget(), null).tiltDeg).toBeNull();
        expect(emptyDetailsForm(null, 30)).toMatchObject({
            roofType: null,
            tiltDeg: null,
            buildingType: 'house',
        });
        expect(
            emptyDetailsForm({ ...overtureTarget(), roofShape: 'flat' }, 30),
        ).toMatchObject({
            roofType: 'flat',
            tiltDeg: null,
            buildingType: 'apartment_building',
        });
    });
});

describe('toAssessRequest and toDraft', () => {
    it('builds the showcase request without the default tilt or a side the user did not set', () => {
        // The default tilt is shown, the user did not touch it.
        expect(filled().tiltDeg).toBe(30);
        expect(toAssessRequest(filled(), showcaseTarget())).toEqual(
            SHOWCASE_REQUEST,
        );
        expect(toDraft(filled(), showcaseTarget())).toMatchObject({
            tilt_deg: null,
            aspect_deg: null,
            emapa_building_id: 173393,
        });
    });

    it('sends the tilt and the side only when the user set them', () => {
        const touched = detailsFormReducer(filled(), {
            type: 'tilt',
            value: 30,
        });
        const rotated = { ...showcaseTarget(), aspectDeg: 70 };

        expect(toAssessRequest(touched, rotated)).toMatchObject({
            tilt_deg: 30,
            aspect_deg: 70,
        });
        expect(toDraft(touched, rotated)).toMatchObject({
            tilt_deg: 30,
            aspect_deg: 70,
        });
        expect(toAssessRequest(filled(), rotated)).toMatchObject({
            tilt_deg: null,
            aspect_deg: 70,
        });
    });

    it('does not send the map aspect or a default tilt for a flat roof', () => {
        const form = detailsFormReducer(filled(), {
            type: 'resetTilt',
            defaultTiltSloped: 30,
        });
        const flat = detailsFormReducer(form, {
            type: 'roofType',
            value: 'flat',
            defaultTiltSloped: 30,
        });
        const rotated = { ...showcaseTarget(), aspectDeg: 70 };

        expect(toAssessRequest(flat, rotated)).toMatchObject({
            roof_type: 'flat',
            tilt_deg: null,
            aspect_deg: null,
        });
        expect(toDraft(flat, rotated)).toMatchObject({
            roof_type: 'flat',
            tilt_deg: null,
            aspect_deg: null,
        });
    });

    it('sends bill and monthly consumption', () => {
        const bill = {
            ...filled(),
            consumptionKind: 'bill_monthly_eur' as const,
            consumptionText: '45,50',
        };

        expect(toAssessRequest(bill, showcaseTarget()).consumption).toEqual({
            kind: 'bill_monthly_eur',
            value: 45.5,
            values: null,
        });

        const months = [...MONTHS];
        const monthly = {
            ...filled(),
            consumptionKind: 'kwh_monthly' as const,
            monthlyTexts: months,
        };

        expect(toAssessRequest(monthly, showcaseTarget()).consumption).toEqual({
            kind: 'kwh_monthly',
            value: null,
            values: months.map(Number),
        });
    });

    it('converts overrides, usable factor from percent', () => {
        const form = {
            ...filled(),
            overrideTexts: {
                kwp: '5',
                price_per_kwp: '',
                usable_factor: '60',
                panel_wp_per_m2: '200',
            },
        };

        expect(toAssessRequest(form, showcaseTarget()).overrides).toEqual({
            kwp: 5,
            price_per_kwp: null,
            usable_factor: 0.6,
            panel_wp_per_m2: 200,
        });
    });

    it('reads numbers written the Montenegrin way', () => {
        const form = {
            ...filled(),
            consumptionText: '5.000',
            connectionText: '3,9',
            overrideTexts: {
                kwp: '3,9',
                price_per_kwp: '1.300',
                usable_factor: '62,5',
                panel_wp_per_m2: '',
            },
        };
        const request = toAssessRequest(form, showcaseTarget());

        expect(request.consumption.value).toBe(5000);
        expect(request.connection_kw).toBe(3.9);
        expect(request.overrides).toEqual({
            kwp: 3.9,
            price_per_kwp: 1300,
            usable_factor: 0.625,
            panel_wp_per_m2: null,
        });
    });

    it('sends the Overture id together with the polygon of the selected part', () => {
        const request = toAssessRequest(filled(), overtureTarget());

        expect(request.building_id).toBe('ovt-showcase');
        expect(request.polygon).toEqual(overture.geometry);
        expect(request.emapa_building_id).toBeNull();
        expect(toDraft(filled(), overtureTarget())).toMatchObject({
            building_id: 'ovt-showcase',
            emapa_building_id: null,
            polygon: overture.geometry,
        });
    });

    it('sends only the polygon of a drawn roof', () => {
        const polygon = SHOWCASE_REQUEST.polygon!;
        const drawn = roofTargetFromMap({ kind: 'drawn', polygon }, -30)!;

        expect(toAssessRequest(filled(), drawn)).toMatchObject({
            building_id: null,
            emapa_building_id: null,
            polygon,
            aspect_deg: -30,
        });
    });

    it('sends discount, phases and the kind of building as chosen', () => {
        const form: DetailsForm = {
            ...filled(),
            phases: 1,
            hasDiscount: true,
            buildingType: 'apartment_building',
        };

        expect(toAssessRequest(form, showcaseTarget())).toMatchObject({
            phases: 1,
            has_discount: true,
            building_type: 'apartment_building',
        });
    });

    it('refuses to build a request from a form with errors', () => {
        expect(() =>
            toAssessRequest(
                { ...filled(), consumptionText: '' },
                showcaseTarget(),
            ),
        ).toThrow();
        expect(() =>
            toAssessRequest({ ...filled(), roofType: null }, showcaseTarget()),
        ).toThrow();
        expect(() =>
            toAssessRequest({ ...filled(), phases: null }, showcaseTarget()),
        ).toThrow();
    });

    it('mirrors a complete form into the draft', () => {
        expect(toDraft(filled(), showcaseTarget())).toEqual(SHOWCASE_REQUEST);
    });

    it('puts only what can be read into the draft', () => {
        const draft = toDraft(
            {
                ...emptyDetailsForm(showcaseTarget(), 30),
                roofType: null,
                consumptionText: '5.00',
                connectionText: '11,',
                overrideTexts: { ...NO_OVERRIDES, kwp: 'abc' },
            },
            showcaseTarget(),
        );

        expect(draft).toEqual({
            building_id: null,
            emapa_building_id: 173393,
            polygon: SHOWCASE_REQUEST.polygon,
            tilt_deg: null,
            aspect_deg: null,
            consumption: { kind: 'kwh_year', value: 5, values: null },
            has_discount: false,
            building_type: 'house',
            overrides: SHOWCASE_REQUEST.overrides,
        });
        expect(draft.roof_type).toBeUndefined();
        expect(draft.connection_kw).toBeUndefined();
        expect(draft.phases).toBeUndefined();
    });

    it('clears a value from the draft once it can no longer be read', () => {
        // setDraft merges shallowly: a missing key would keep the old value.
        const cleared = toDraft(
            { ...filled(), consumptionText: '', connectionText: 'abc' },
            showcaseTarget(),
        );
        const merged = { ...SHOWCASE_REQUEST, ...cleared };

        expect(merged.consumption).toBeUndefined();
        expect(merged.connection_kw).toBeUndefined();
        expect(merged.roof_type).toBe('gable');
    });

    it('puts monthly consumption into the draft only with all 12 months', () => {
        const monthly: DetailsForm = {
            ...filled(),
            consumptionKind: 'kwh_monthly',
            monthlyTexts: [...MONTHS],
        };

        expect(toDraft(monthly, showcaseTarget()).consumption).toEqual({
            kind: 'kwh_monthly',
            value: null,
            values: MONTHS.map(Number),
        });

        const missing = [...MONTHS];
        missing[4] = '';

        expect(
            toDraft({ ...monthly, monthlyTexts: missing }, showcaseTarget())
                .consumption,
        ).toBeUndefined();
    });

    it('leaves the roof out of the draft without a roof', () => {
        const draft = toDraft(filled(), null);

        expect(draft).toMatchObject({
            roof_type: 'gable',
            tilt_deg: null,
            aspect_deg: null,
            connection_kw: 11,
        });
        expect(draft).not.toHaveProperty('building_id');
        expect(draft).not.toHaveProperty('emapa_building_id');
        expect(draft).not.toHaveProperty('polygon');
    });
});

describe('detailsFormReducer', () => {
    it('keeps a tilt the user picked when the roof type changes', () => {
        const picked = detailsFormReducer(filled(), {
            type: 'tilt',
            value: 20,
        });

        expect(
            detailsFormReducer(picked, {
                type: 'roofType',
                value: 'flat',
                defaultTiltSloped: 30,
            }).tiltDeg,
        ).toBe(20);
        expect(
            detailsFormReducer(filled(), { type: 'tilt', value: 75.4 }).tiltDeg,
        ).toBe(60);
    });

    it('applies the default sloped tilt when parameters arrive', () => {
        const noDefault = {
            ...emptyDetailsForm(showcaseTarget(), null),
            roofType: 'gable' as const,
        };

        expect(
            detailsFormReducer(noDefault, {
                type: 'defaults',
                defaultTiltSloped: 30,
            }).tiltDeg,
        ).toBe(30);
    });

    it('resets the roof type for another building but keeps household data', () => {
        const other = {
            ...showcaseTarget(),
            buildingId: 'x',
            emapaId: null,
            polygon: null,
            source: 'overture' as const,
            roofShape: 'flat',
        };
        const next = detailsFormReducer(filled(), {
            type: 'retarget',
            target: other,
            roofType: null,
            defaultTiltSloped: 30,
        });

        expect(next).toMatchObject({
            roofType: 'flat',
            tiltDeg: null,
            tiltTouched: false,
            consumptionText: '5.000',
            connectionText: '11',
            phases: 3,
        });

        const fromMap = detailsFormReducer(filled(), {
            type: 'retarget',
            target: other,
            roofType: 'mono',
            defaultTiltSloped: 30,
        });

        expect(fromMap).toMatchObject({
            roofType: 'mono',
            tiltDeg: 30,
            consumptionText: '5.000',
        });
    });

    it('forgets the old roof type and tilt for a roof without a suggestion', () => {
        const picked = detailsFormReducer(filled(), {
            type: 'tilt',
            value: 20,
        });
        const drawn = roofTargetFromMap(
            { kind: 'drawn', polygon: SHOWCASE_REQUEST.polygon! },
            null,
        )!;
        const next = detailsFormReducer(picked, {
            type: 'retarget',
            target: drawn,
            roofType: null,
            defaultTiltSloped: 30,
        });

        expect(next).toMatchObject({
            roofType: null,
            tiltDeg: null,
            tiltTouched: false,
        });
        expect(validateDetailsForm(next).roofType).toBe('Izaberi tip krova.');
    });

    it('suggests the kind of building again for another roof', () => {
        const next = detailsFormReducer(
            { ...filled(), hasDiscount: true },
            {
                type: 'retarget',
                target: overtureTarget(),
                roofType: null,
                defaultTiltSloped: 30,
            },
        );

        expect(next).toMatchObject({
            roofType: 'gable',
            buildingType: 'apartment_building',
            hasDiscount: true,
        });
    });

    it('sets the tilt by the roof type while the user has not picked one', () => {
        const flat = detailsFormReducer(filled(), {
            type: 'roofType',
            value: 'flat',
            defaultTiltSloped: 30,
        });

        expect(flat).toMatchObject({
            roofType: 'flat',
            tiltDeg: null,
            tiltTouched: false,
        });
        expect(
            detailsFormReducer(flat, {
                type: 'roofType',
                value: 'mono',
                defaultTiltSloped: 30,
            }),
        ).toMatchObject({ roofType: 'mono', tiltDeg: 30, tiltTouched: false });
        expect(
            detailsFormReducer(flat, {
                type: 'roofType',
                value: 'gable',
                defaultTiltSloped: null,
            }).tiltDeg,
        ).toBeNull();
    });

    it('rounds a picked tilt and keeps it between 0 and 60', () => {
        const tilt = (value: number) =>
            detailsFormReducer(filled(), { type: 'tilt', value });

        expect(tilt(19.6)).toMatchObject({ tiltDeg: 20, tiltTouched: true });
        expect(tilt(-5).tiltDeg).toBe(0);
        expect(tilt(0).tiltDeg).toBe(0);
        expect(tilt(60).tiltDeg).toBe(60);
        expect(tilt(61).tiltDeg).toBe(60);
    });

    it('ignores a tilt that is no number', () => {
        const form = filled();

        expect(detailsFormReducer(form, { type: 'tilt', value: NaN })).toBe(
            form,
        );
        expect(
            detailsFormReducer(form, { type: 'tilt', value: Infinity }),
        ).toBe(form);
    });

    it('goes back to the tilt of the roof type on reset', () => {
        const picked = detailsFormReducer(filled(), {
            type: 'tilt',
            value: 20,
        });

        expect(
            detailsFormReducer(picked, {
                type: 'resetTilt',
                defaultTiltSloped: 30,
            }),
        ).toMatchObject({ tiltDeg: 30, tiltTouched: false });

        const flat = detailsFormReducer(picked, {
            type: 'roofType',
            value: 'flat',
            defaultTiltSloped: 30,
        });

        expect(
            detailsFormReducer(flat, {
                type: 'resetTilt',
                defaultTiltSloped: 30,
            }),
        ).toMatchObject({ tiltDeg: null, tiltTouched: false });
    });

    it('applies the default tilt only to an untouched sloped roof without one', () => {
        const defaults = (form: DetailsForm) =>
            detailsFormReducer(form, {
                type: 'defaults',
                defaultTiltSloped: 30,
            });
        const picked = detailsFormReducer(filled(), {
            type: 'tilt',
            value: 20,
        });
        const flat = { ...filled(), roofType: 'flat' as const, tiltDeg: null };
        const untyped = { ...filled(), roofType: null, tiltDeg: null };
        const shown = { ...filled(), tiltDeg: 25 };

        expect(defaults(picked)).toBe(picked);
        expect(defaults(flat)).toBe(flat);
        expect(defaults(untyped)).toBe(untyped);
        expect(defaults(shown)).toBe(shown);
    });

    it('sets one field at a time', () => {
        const form = filled();

        expect(
            detailsFormReducer(form, {
                type: 'consumptionKind',
                value: 'bill_monthly_eur',
            }),
        ).toEqual({ ...form, consumptionKind: 'bill_monthly_eur' });
        expect(
            detailsFormReducer(form, {
                type: 'consumptionText',
                value: '4.200',
            }),
        ).toEqual({ ...form, consumptionText: '4.200' });
        expect(detailsFormReducer(form, { type: 'phases', value: 1 })).toEqual({
            ...form,
            phases: 1,
        });
        expect(
            detailsFormReducer(form, { type: 'discount', value: true }),
        ).toEqual({ ...form, hasDiscount: true });
        expect(
            detailsFormReducer(form, { type: 'buildingType', value: 'other' }),
        ).toEqual({ ...form, buildingType: 'other' });
        expect(
            detailsFormReducer(form, {
                type: 'overrideText',
                key: 'usable_factor',
                value: '60',
            }),
        ).toEqual({
            ...form,
            overrideTexts: { ...NO_OVERRIDES, usable_factor: '60' },
        });
        expect(form).toEqual(filled());
    });

    it('sets one month and ignores a month that does not exist', () => {
        const form = filled();
        const next = detailsFormReducer(form, {
            type: 'monthText',
            index: 6,
            value: '620',
        });

        expect(next.monthlyTexts).toEqual([
            '',
            '',
            '',
            '',
            '',
            '',
            '620',
            '',
            '',
            '',
            '',
            '',
        ]);
        expect(form.monthlyTexts[6]).toBe('');
        expect(
            detailsFormReducer(form, {
                type: 'monthText',
                index: 12,
                value: '1',
            }),
        ).toBe(form);
        expect(
            detailsFormReducer(form, {
                type: 'monthText',
                index: -1,
                value: '1',
            }),
        ).toBe(form);
        expect(
            detailsFormReducer(form, {
                type: 'monthText',
                index: 1.5,
                value: '1',
            }),
        ).toBe(form);
    });

    it.each(['11,', '11,2', '11,25', '3.9', '11', '', '1.500', 'abc'])(
        'takes %j as the connection power while typing',
        (value) => {
            expect(
                detailsFormReducer(filled(), { type: 'connectionText', value })
                    .connectionText,
            ).toBe(value);
        },
    );

    it.each(['11,255', '11,250', '3.9555', '0.125', '0,001', ' 11,255 '])(
        'does not take %j: the connection power has at most 2 decimals',
        (value) => {
            const form = filled();

            expect(
                detailsFormReducer(form, { type: 'connectionText', value }),
            ).toBe(form);
        },
    );
});

describe('validateDetailsForm', () => {
    it('reports every invalid field', () => {
        const errors = validateDetailsForm({
            ...emptyDetailsForm(showcaseTarget(), 30),
            roofType: null,
            consumptionText: '0',
            connectionText: 'abc',
            overrideTexts: {
                kwp: '-1',
                price_per_kwp: '',
                usable_factor: '150',
                panel_wp_per_m2: '',
            },
        });

        expect(errors).toEqual({
            roofType: 'Izaberi tip krova.',
            consumption: 'Upiši godišnju potrošnju u kWh, broj veći od 0.',
            connection: 'Upiši priključnu snagu u kW, broj veći od 0.',
            phases: 'Izaberi vrstu priključka.',
            kwp: 'Upiši broj veći od 0.',
            usable_factor: 'Upiši procenat od 1 do 100.',
        });
        expect(validateDetailsForm(filled())).toEqual({});
    });

    it('rejects a monthly entry with an empty month', () => {
        const months = Array(12).fill('300');
        months[4] = '';

        expect(
            validateDetailsForm({
                ...filled(),
                consumptionKind: 'kwh_monthly',
                monthlyTexts: months,
            }).consumption,
        ).toBe('Upiši potrošnju za svih 12 mjeseci; zbir mora biti veći od 0.');
    });

    it('names the consumption error by the way it was entered', () => {
        const consumption = (
            consumptionKind: DetailsForm['consumptionKind'],
            consumptionText: string,
        ) =>
            validateDetailsForm({
                ...filled(),
                consumptionKind,
                consumptionText,
            }).consumption;

        expect(consumption('kwh_year', '')).toBe(
            'Upiši godišnju potrošnju u kWh, broj veći od 0.',
        );
        expect(consumption('kwh_year', '-5')).toBe(
            'Upiši godišnju potrošnju u kWh, broj veći od 0.',
        );
        expect(consumption('kwh_year', '5.000 kWh')).toBe(
            'Upiši godišnju potrošnju u kWh, broj veći od 0.',
        );
        expect(consumption('bill_monthly_eur', '0')).toBe(
            'Upiši iznos računa u eurima, broj veći od 0.',
        );
        expect(consumption('bill_monthly_eur', '')).toBe(
            'Upiši iznos računa u eurima, broj veći od 0.',
        );
        expect(consumption('bill_monthly_eur', '45,50')).toBeUndefined();
        expect(consumption('kwh_year', '0,5')).toBeUndefined();
    });

    it('checks all 12 months and their sum', () => {
        const monthly = (monthlyTexts: string[]) =>
            validateDetailsForm({
                ...filled(),
                consumptionKind: 'kwh_monthly',
                consumptionText: '',
                monthlyTexts,
            }).consumption;
        const error =
            'Upiši potrošnju za svih 12 mjeseci; zbir mora biti veći od 0.';
        const withMonth = (index: number, text: string) => {
            const months = [...MONTHS];
            months[index] = text;

            return months;
        };

        expect(monthly([...MONTHS])).toBeUndefined();
        expect(monthly(withMonth(7, '0'))).toBeUndefined();
        expect(monthly(withMonth(0, '1.246,5'))).toBeUndefined();
        expect(monthly(Array(12).fill('0'))).toBe(error);
        expect(monthly(Array(12).fill(''))).toBe(error);
        expect(monthly(withMonth(7, '-10'))).toBe(error);
        expect(monthly(withMonth(11, 'abc'))).toBe(error);
        expect(monthly(MONTHS.slice(0, 11))).toBe(error);
        expect(monthly([...MONTHS, '100'])).toBe(error);
    });

    it('does not read the yearly field for a monthly entry', () => {
        expect(
            validateDetailsForm({
                ...filled(),
                consumptionKind: 'kwh_monthly',
                consumptionText: 'abc',
                monthlyTexts: [...MONTHS],
            }),
        ).toEqual({});
    });

    it.each(['11', '11,2', '11,25', '3.9', '3,90', '0,5', '1.500', ' 11 '])(
        'accepts %j as the connection power',
        (connectionText) => {
            expect(
                validateDetailsForm({ ...filled(), connectionText }).connection,
            ).toBeUndefined();
        },
    );

    it.each([
        '11,255',
        '11,250',
        '3.9555',
        '0.125',
        '0',
        '-11',
        '',
        '11,',
        'abc',
    ])('rejects %j as the connection power', (connectionText) => {
        expect(
            validateDetailsForm({ ...filled(), connectionText }).connection,
        ).toBe('Upiši priključnu snagu u kW, broj veći od 0.');
    });

    it('accepts empty overrides and checks the filled ones', () => {
        const overrides = (overrideTexts: Partial<typeof NO_OVERRIDES>) =>
            validateDetailsForm({
                ...filled(),
                overrideTexts: { ...NO_OVERRIDES, ...overrideTexts },
            });

        expect(overrides({})).toEqual({});
        expect(overrides({ kwp: ' ', usable_factor: ' ' })).toEqual({});
        expect(
            overrides({
                kwp: '3,9',
                price_per_kwp: '1.300',
                usable_factor: '62,5',
                panel_wp_per_m2: '210',
            }),
        ).toEqual({});
        expect(overrides({ usable_factor: '1' })).toEqual({});
        expect(overrides({ usable_factor: '100' })).toEqual({});
        expect(
            overrides({
                kwp: '0',
                price_per_kwp: 'abc',
                panel_wp_per_m2: '-1',
            }),
        ).toEqual({
            kwp: 'Upiši broj veći od 0.',
            price_per_kwp: 'Upiši broj veći od 0.',
            panel_wp_per_m2: 'Upiši broj veći od 0.',
        });
        expect(overrides({ usable_factor: '0' }).usable_factor).toBe(
            'Upiši procenat od 1 do 100.',
        );
        expect(overrides({ usable_factor: '0,9' }).usable_factor).toBe(
            'Upiši procenat od 1 do 100.',
        );
        expect(overrides({ usable_factor: '100,5' }).usable_factor).toBe(
            'Upiši procenat od 1 do 100.',
        );
        expect(overrides({ usable_factor: 'abc' }).usable_factor).toBe(
            'Upiši procenat od 1 do 100.',
        );
    });
});

describe('formFromRequest', () => {
    it('round-trips a request through the form', () => {
        const form = formFromRequest(
            SHOWCASE_REQUEST,
            emptyDetailsForm(showcaseTarget(), 30),
        );

        expect(form.consumptionText).toBe('5.000');
        expect(form.tiltTouched).toBe(false);
        expect(toAssessRequest(form, showcaseTarget())).toEqual(
            SHOWCASE_REQUEST,
        );

        const chosen = { ...SHOWCASE_REQUEST, tilt_deg: 20, aspect_deg: 70 };
        const target = resolveRoofTarget({
            map: showcaseTarget(),
            session: null,
            draft: chosen,
        })!;

        expect(
            toAssessRequest(
                formFromRequest(chosen, emptyDetailsForm(target, 30)),
                target,
            ),
        ).toEqual(chosen);
    });

    it('keeps the eMapa id out of the form', () => {
        expect(
            formFromRequest(
                { emapa_building_id: 1, building_id: 'x', roof_type: 'flat' },
                filled(),
            ),
        ).toEqual({ ...filled(), roofType: 'flat', tiltDeg: null });
    });

    it('changes nothing for a draft that holds only the roof', () => {
        const base = detailsFormReducer(filled(), { type: 'tilt', value: 20 });

        expect(
            formFromRequest(
                {
                    building_id: null,
                    emapa_building_id: 173393,
                    polygon: SHOWCASE_REQUEST.polygon,
                    aspect_deg: 70,
                },
                base,
            ),
        ).toEqual(base);
        expect(formFromRequest({}, base)).toEqual(base);
    });

    it('keeps a tilt the user picked when the draft does not mention the tilt', () => {
        // After a reload the draft is empty and the form comes from the session.
        const base = detailsFormReducer(filled(), { type: 'tilt', value: 20 });

        expect(formFromRequest({ roof_type: 'mono' }, base)).toMatchObject({
            roofType: 'mono',
            tiltDeg: 20,
            tiltTouched: true,
        });
        expect(formFromRequest({ roof_type: 'flat' }, base)).toMatchObject({
            roofType: 'flat',
            tiltDeg: 20,
            tiltTouched: true,
        });
    });

    it('sends the tilt the user picked after a reload with an empty draft', () => {
        const saved = detailsFormReducer(filled(), { type: 'tilt', value: 20 });
        const form = formFromRequest({}, saved);

        expect(form).toMatchObject({ tiltDeg: 20, tiltTouched: true });
        expect(toAssessRequest(form, showcaseTarget()).tilt_deg).toBe(20);
    });

    it('takes a tilt of the draft as picked by the user', () => {
        expect(
            formFromRequest({ roof_type: 'flat', tilt_deg: 15 }, filled()),
        ).toMatchObject({ roofType: 'flat', tiltDeg: 15, tiltTouched: true });
        expect(formFromRequest({ tilt_deg: 0 }, filled())).toMatchObject({
            tiltDeg: 0,
            tiltTouched: true,
        });
    });

    it('shows no tilt as the default that the draft does not send', () => {
        const picked = detailsFormReducer(filled(), {
            type: 'tilt',
            value: 20,
        });

        // The default tilt of a sloped roof stays on screen.
        expect(formFromRequest({ tilt_deg: null }, filled())).toMatchObject({
            tiltDeg: 30,
            tiltTouched: false,
        });
        // A flat roof has no default tilt: the server picks the best one.
        expect(
            formFromRequest({ roof_type: 'flat', tilt_deg: null }, filled()),
        ).toMatchObject({ tiltDeg: null, tiltTouched: false });
        // A tilt the user once picked is not the default.
        expect(formFromRequest({ tilt_deg: null }, picked)).toMatchObject({
            tiltDeg: null,
            tiltTouched: false,
        });
    });

    it('prints the numbers of a request the Montenegrin way', () => {
        const form = formFromRequest(
            {
                consumption: {
                    kind: 'bill_monthly_eur',
                    value: 45.5,
                    values: null,
                },
                connection_kw: 3.9,
                phases: 1,
                has_discount: true,
                building_type: 'other',
                overrides: {
                    kwp: 3.9,
                    price_per_kwp: 1300,
                    usable_factor: 0.6,
                    panel_wp_per_m2: null,
                },
            },
            filled(),
        );

        expect(form).toMatchObject({
            consumptionKind: 'bill_monthly_eur',
            consumptionText: '45,5',
            connectionText: '3,9',
            phases: 1,
            hasDiscount: true,
            buildingType: 'other',
            overrideTexts: {
                kwp: '3,9',
                price_per_kwp: '1.300',
                usable_factor: '60',
                panel_wp_per_m2: '',
            },
        });
        expect(validateDetailsForm(form)).toEqual({});
    });

    it('fills the 12 months of a monthly request', () => {
        const values = MONTHS.map(Number);
        const form = formFromRequest(
            { consumption: { kind: 'kwh_monthly', value: null, values } },
            filled(),
        );

        expect(form).toMatchObject({
            consumptionKind: 'kwh_monthly',
            monthlyTexts: MONTHS,
            consumptionText: '5.000',
        });
        expect(toAssessRequest(form, showcaseTarget()).consumption).toEqual({
            kind: 'kwh_monthly',
            value: null,
            values,
        });
    });

    it('leaves a field empty rather than printing a missing number as 0', () => {
        const form = formFromRequest(
            {
                consumption: { kind: 'kwh_year', value: null, values: null },
            },
            filled(),
        );

        expect(form.consumptionText).toBe('');
        expect(
            formFromRequest(
                {
                    consumption: {
                        kind: 'kwh_monthly',
                        value: null,
                        values: null,
                    },
                },
                filled(),
            ).monthlyTexts,
        ).toEqual(Array(12).fill(''));
    });

    it('does not change the form it starts from', () => {
        const base = filled();

        formFromRequest(
            { ...SHOWCASE_REQUEST, tilt_deg: 20, connection_kw: 5 },
            base,
        );

        expect(base).toEqual(filled());
    });
});
