import packJson from '@/fixtures/pack.json';
import type { PackResponse } from '@/types/contracts';
import type { PackFormState } from '../lib/form';
import { prefillForm } from '../lib/prefill';

export type DeepPartial<T> = T extends readonly unknown[]
    ? T
    : T extends object
      ? { [K in keyof T]?: DeepPartial<T[K]> }
      : T;

function isPlainObject(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function deepMerge(target: unknown, overrides: unknown): unknown {
    if (!isPlainObject(target) || !isPlainObject(overrides)) {
        return overrides;
    }

    const merged: Record<string, unknown> = { ...target };

    for (const [key, value] of Object.entries(overrides)) {
        merged[key] =
            value === undefined ? target[key] : deepMerge(target[key], value);
    }

    return merged;
}

/** pack.json (the showcase roof) with deep overrides. */
export function packFixture(
    overrides: DeepPartial<PackResponse> = {},
): PackResponse {
    return deepMerge(
        structuredClone(packJson as PackResponse),
        overrides,
    ) as PackResponse;
}

/** A form filled the way a user would fill it. */
export function filledForm(): PackFormState {
    const form = prefillForm(packFixture(), '2026-12-04', null);

    form.personal = {
        ...form.personal,
        lastName: 'Đurović',
        fatherName: 'Šćepan',
        firstName: 'Čedo',
        jmb: '0101990210005',
        phone: '067 123 456',
        email: 'ime@primjer.me',
        residence: {
            street: 'Ulica Slobode',
            houseNo: '12',
            postalCode: '81000',
            place: 'Podgorica',
        },
        objectAddress: {
            street: 'Aerodromska',
            houseNo: '22',
            postalCode: '81000',
            place: 'Podgorica',
        },
    };
    form.connection = {
        ...form.connection,
        meterNo: '12345678',
        billingPointNo: '700123',
    };

    return form;
}
