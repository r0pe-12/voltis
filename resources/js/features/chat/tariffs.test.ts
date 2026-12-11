import { describe, expect, it } from 'vite-plus/test';
import parametersFixture from '@/fixtures/parameters.json';
import type { ParametersResponse } from '@/types/contracts';
import { billBlockFor } from './tariffs';

// Test data, not a constant of the chat.
const billKeys = [
    'energy_price_vt',
    'energy_price_nt',
    'network_fee_vt',
    'network_fee_nt',
    'network_losses_fee_vt',
    'network_losses_fee_nt',
    'oie_fee',
    'oie_free_kwh_month',
    'vat_rate',
    'consumption_nt_share',
];

const params = (
    overrides: Record<string, number | null> = {},
): ParametersResponse =>
    ({
        parameters: Object.entries({
            ...Object.fromEntries(billKeys.map((k) => [k, 0.1])),
            fixed_fee_monthly_le_8kw: 2,
            fixed_fee_monthly_le_16kw: 3,
            fixed_fee_monthly_le_34_5kw: 4,
            ...overrides,
        }).map(([key, value]) => ({
            key,
            value,
            unit: null,
            valid_from: '2026-01-01',
            valid_to: null,
            source: { label: key, url: null, date: null, needs_source: false },
        })),
    }) as ParametersResponse;

describe('billBlockFor', () => {
    it('offers the bill only when the converter has every tariff', () => {
        expect(billBlockFor(params(), 11)).toBeNull();
        expect(billBlockFor(params({ energy_price_vt: null }), 11)).toEqual({
            kind: 'tariffs',
        });
        expect(
            billBlockFor(params({ consumption_nt_share: null }), 11),
        ).toEqual({ kind: 'tariffs' });
        expect(
            billBlockFor(params({ network_losses_fee_nt: null }), 11),
        ).toEqual({ kind: 'tariffs' });
    });

    it('checks the fixed fee for the connection step', () => {
        expect(
            billBlockFor(params({ fixed_fee_monthly_le_16kw: null }), 11),
        ).toEqual({ kind: 'tariffs' });
        expect(
            billBlockFor(params({ fixed_fee_monthly_le_16kw: null }), 8),
        ).toBeNull();
        expect(billBlockFor(params(), 40)).toEqual({
            kind: 'connection',
            maxKw: 34.5,
        });
    });

    // Seed P1: every tariff and fixed fee has a value.
    it('offers the bill with the shipped parameters', () =>
        expect(
            billBlockFor(parametersFixture as ParametersResponse, 11),
        ).toBeNull());
});
