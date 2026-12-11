import { describe, expect, it } from 'vite-plus/test';
import parametersFixture from '@/fixtures/parameters.json';
import type { ParametersResponse } from '@/types/contracts';
import { tariffsPendingFor } from './tariffs';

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

describe('tariffsPendingFor', () => {
    it('offers the bill only when the converter has every tariff', () => {
        expect(tariffsPendingFor(params(), 11)).toBe(false);
        expect(tariffsPendingFor(params({ energy_price_vt: null }), 11)).toBe(
            true,
        );
        expect(
            tariffsPendingFor(params({ consumption_nt_share: null }), 11),
        ).toBe(true);
        expect(
            tariffsPendingFor(params({ network_losses_fee_nt: null }), 11),
        ).toBe(true);
    });

    it('checks the fixed fee for the connection step', () => {
        expect(
            tariffsPendingFor(params({ fixed_fee_monthly_le_16kw: null }), 11),
        ).toBe(true);
        expect(
            tariffsPendingFor(params({ fixed_fee_monthly_le_16kw: null }), 8),
        ).toBe(false);
        expect(tariffsPendingFor(params(), 40)).toBe(true);
    });

    // Seed P1: every tariff and fixed fee has a value.
    it('offers the bill with the shipped parameters', () =>
        expect(
            tariffsPendingFor(parametersFixture as ParametersResponse, 11),
        ).toBe(false));
});
