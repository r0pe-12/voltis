import { describe, expect, it } from 'vite-plus/test';
import fixture from '@/fixtures/parameters.json';
import type { SourceInfo } from '@/types/contracts';
import {
    buildParameterRows,
    formatParameterNumber,
    type ParameterItem,
    type ParameterRow,
} from './parameter-rows';

const PVGIS_URL =
    'https://joint-research-centre.ec.europa.eu/photovoltaic-geographical-information-system-pvgis_en';

const pvgis: SourceInfo = {
    label: 'PVGIS 5.3',
    url: PVGIS_URL,
    date: '2026-11-26',
    needs_source: false,
};

const teamRule: SourceInfo = {
    label: 'SPEC §6.5',
    url: 'docs/SPEC.md',
    date: '2026-12-04',
    needs_source: false,
};

function item(
    key: string,
    value: number | null,
    unit: string | null,
    source: SourceInfo = pvgis,
): ParameterItem {
    return {
        key,
        value,
        unit,
        valid_from: '2026-01-01',
        valid_to: null,
        source,
    };
}

function withNeedsSource(needsSource: boolean): SourceInfo {
    return { ...pvgis, needs_source: needsSource };
}

function row(rows: ParameterRow[], id: string): ParameterRow | undefined {
    return rows.find((candidate) => candidate.id === id);
}

describe('formatParameterNumber', () => {
    it('drops trailing zeros and floating point noise', () => {
        expect(formatParameterNumber(14.000000000000002)).toBe('14');
        expect(formatParameterNumber(0.739)).toBe('0,739');
        expect(formatParameterNumber(14.2857, 2)).toBe('14,29');
        expect(formatParameterNumber(1300)).toBe('1.300');
        expect(formatParameterNumber(0.009565)).toBe('0,0096');
        expect(formatParameterNumber(-0.0029 * 100, 2)).toMatch(/^[-−]0,29$/);
    });
});

describe('buildParameterRows', () => {
    it('formats single values like the design', () => {
        const rows = buildParameterRows([
            item('system_loss', 0.14, 'fraction'),
            item('albedo', 0.2, 'fraction'),
            item('price_per_kwp', 1300, 'EUR/kWp', withNeedsSource(false)),
            item('assumed_building_height', 6, 'm', withNeedsSource(true)),
            item('emission_factor_ifi', 0.739, 'kg/kWh'),
            item('nt_share_sunday', 0.142857, 'fraction'),
            item('gamma_pdc', -0.0029, '1/°C'),
            item('prosumer_max_kw', 50, 'kW'),
        ]);

        expect(row(rows, 'system_loss')).toEqual({
            id: 'system_loss',
            label: 'Gubici sistema',
            keys: ['system_loss'],
            value: '14 %',
            sourceLabel: 'PVGIS 5.3',
            sourceUrl: PVGIS_URL,
            date: '2026-11-26',
            needsSource: false,
        });
        expect(row(rows, 'albedo')?.value).toBe('0,2');
        expect(row(rows, 'price_per_kwp')).toMatchObject({
            value: 'oko 1.300 €',
            needsSource: false,
        });
        expect(row(rows, 'assumed_building_height')).toMatchObject({
            value: '6 m',
            needsSource: true,
        });
        expect(row(rows, 'emission_factor')?.value).toBe('0,739 kg/kWh');
        expect(row(rows, 'nt_share_sunday')?.value).toBe('14,29 %');
        expect(row(rows, 'gamma_pdc')?.value).toMatch(/^[-−]0,29 %\/°C$/);
        expect(row(rows, 'prosumer_max_kw')).toMatchObject({
            label: 'Gornja granica neto obračuna',
            value: '50 kW',
        });
    });

    it('joins pairs into one row', () => {
        const rows = buildParameterRows([
            item('calibration_k_min', 0.6, null, teamRule),
            item('calibration_k_max', 1.1, null, teamRule),
            item('calibration_min_days', 14, 'days'),
            item('calibration_max_days', 30, 'days'),
            item('discount_rate_a', 0.38, 'fraction', withNeedsSource(false)),
            item('discount_rate_b', 0.215, 'fraction', withNeedsSource(true)),
        ]);

        expect(row(rows, 'calibration_k')).toMatchObject({
            value: '0,6–1,1',
            sourceLabel: 'naše pravilo',
            sourceUrl: null,
            keys: ['calibration_k_min', 'calibration_k_max'],
        });
        expect(row(rows, 'calibration_window')?.value).toBe('14–30 dana');
        expect(row(rows, 'discount')).toMatchObject({
            value: '38 % i 21,5 %',
            needsSource: true,
        });
    });

    it('shows a missing value as null and marks it unconfirmed', () => {
        const epcg: SourceInfo = {
            label: 'EPCG cjenovnik',
            url: 'https://www.epcg.com/cijene',
            date: null,
            needs_source: true,
        };

        const rows = buildParameterRows([
            item('energy_price_vt', null, 'EUR/kWh', epcg),
            item('energy_price_nt', 0.1, 'EUR/kWh', epcg),
        ]);

        expect(row(rows, 'energy_price')).toMatchObject({
            value: null,
            needsSource: true,
            sourceLabel: 'EPCG cjenovnik',
        });
    });

    it('groups the fixed fee by connection power', () => {
        const rows = buildParameterRows([
            item(
                'fixed_fee_monthly_le_8kw',
                0.6916,
                'EUR/mj',
                withNeedsSource(false),
            ),
            item(
                'fixed_fee_monthly_le_16kw',
                1.3832,
                'EUR/mj',
                withNeedsSource(false),
            ),
            item(
                'fixed_fee_monthly_le_34_5kw',
                2.9824,
                'EUR/mj',
                withNeedsSource(false),
            ),
        ]);

        expect(rows).toHaveLength(1);
        expect(row(rows, 'fixed_fee_monthly')).toMatchObject({
            value: '0,6916 / 1,3832 / 2,9824 € mjesečno',
            keys: [
                'fixed_fee_monthly_le_8kw',
                'fixed_fee_monthly_le_16kw',
                'fixed_fee_monthly_le_34_5kw',
            ],
            needsSource: false,
        });
        expect(row(rows, 'fixed_fee_monthly_le_8kw')).toBeUndefined();
    });

    it('formats limits and orientation yields', () => {
        const rows = buildParameterRows([
            item('oie_free_kwh_month', 300, 'kWh/mj'),
            item('discount_max_kwh_period', 500, 'kWh'),
            item('orientation_yield_optimum', 1411, 'kWh/kWp'),
            item('orientation_yield_north_30', 767, 'kWh/kWp'),
            item('vat_rate', null, 'fraction'),
            item('consumption_nt_share', null, 'fraction'),
        ]);

        expect(row(rows, 'oie_free_kwh_month')?.value).toBe('300 kWh mjesečno');
        expect(row(rows, 'discount_max_kwh_period')?.value).toBe(
            '500 kWh mjesečno',
        );
        expect(row(rows, 'orientation_yield_optimum')).toMatchObject({
            value: '1.411 kWh/kWp',
            label: 'Prinos po kWp, optimalan nagib i strana',
        });
        expect(row(rows, 'orientation_yield_north_30')?.value).toBe(
            '767 kWh/kWp',
        );
        expect(row(rows, 'vat_rate')).toMatchObject({
            value: null,
            label: 'PDV na struju',
        });
        expect(row(rows, 'consumption_nt_share')?.label).toBe(
            'Udio potrošnje po nižoj tarifi',
        );
    });

    it('joins different source labels', () => {
        const regagen: SourceInfo = {
            label: 'REGAGEN',
            url: 'https://regagen.co.me',
            date: null,
            needs_source: false,
        };
        const regagenDecision: SourceInfo = {
            ...regagen,
            label: 'REGAGEN odluka 2026',
        };

        const rows = buildParameterRows([
            item('network_fee_vt', 0.039178, 'EUR/kWh', regagen),
            item('network_fee_nt', 0.019589, 'EUR/kWh', regagenDecision),
            item('network_losses_fee_vt', 0.01913, 'EUR/kWh', regagen),
            item('network_losses_fee_nt', 0.009565, 'EUR/kWh', regagen),
        ]);

        expect(row(rows, 'network_fee')?.sourceLabel).toBe(
            'REGAGEN · REGAGEN odluka 2026',
        );
        expect(
            rows.filter((candidate) =>
                candidate.id.startsWith('network_losses_fee'),
            ),
        ).toHaveLength(1);
        expect(row(rows, 'network_losses_fee')).toMatchObject({
            value: '0,0191 / 0,0096 €/kWh',
            sourceLabel: 'REGAGEN',
        });
    });

    it('never hides a parameter', () => {
        const rows = buildParameterRows([
            item('emapa.hs.g', null, null, withNeedsSource(true)),
            item('calibration_k_min', 0.6, null),
        ]);

        expect(row(rows, 'calibration_k')).toBeUndefined();
        expect(row(rows, 'calibration_k_min')).toMatchObject({
            label: 'calibration_k_min',
            value: '0,6',
        });
        expect(row(rows, 'emapa.hs.g')).toMatchObject({
            value: null,
            needsSource: true,
        });
        expect(rows.map((candidate) => candidate.id)).toEqual([
            'calibration_k_min',
            'emapa.hs.g',
        ]);
    });

    it('puts fallback rows after the table rows, with their unit', () => {
        const rows = buildParameterRows([
            item('zeta_limit', 12.5, 'kW'),
            item('system_loss', 0.14, 'fraction'),
            item('alpha_share', 0.25, 'fraction'),
        ]);

        expect(rows.map((candidate) => candidate.id)).toEqual([
            'system_loss',
            'alpha_share',
            'zeta_limit',
        ]);
        expect(row(rows, 'zeta_limit')).toMatchObject({
            label: 'zeta_limit',
            keys: ['zeta_limit'],
            value: '12,5 kW',
        });
        expect(row(rows, 'alpha_share')?.value).toBe('0,25');
    });

    it('shows one team rule label for keys from different spec sections', () => {
        const rows = buildParameterRows([
            item('calibration_min_days', 14, 'days', teamRule),
            item('calibration_max_days', 30, 'days', {
                ...teamRule,
                label: 'SPEC §6.1',
            }),
        ]);

        expect(row(rows, 'calibration_window')?.sourceLabel).toBe(
            'naše pravilo',
        );
    });

    it('shows a repeated key once, with its first value', () => {
        const rows = buildParameterRows([
            item('albedo', 0.2, 'fraction'),
            item('albedo', 0.3, 'fraction'),
            item('new_key', 1, null),
            item('new_key', 2, null),
        ]);

        expect(rows.map((candidate) => candidate.id)).toEqual([
            'albedo',
            'new_key',
        ]);
        expect(row(rows, 'albedo')?.value).toBe('0,2');
        expect(row(rows, 'new_key')?.value).toBe('1');
    });

    it('keeps the design order', () => {
        const rows = buildParameterRows([
            item('discount_rate_b', 0.215, 'fraction'),
            item('discount_rate_a', 0.38, 'fraction'),
            item('albedo', 0.2, 'fraction'),
            item('system_loss', 0.14, 'fraction'),
        ]);

        expect(rows.map((candidate) => candidate.id)).toEqual([
            'system_loss',
            'albedo',
            'discount',
        ]);
    });

    it('covers every key of the parameters fixture exactly once', () => {
        const rows = buildParameterRows(fixture.parameters);
        const fixtureKeys = fixture.parameters.map(
            (parameter) => parameter.key,
        );
        const rowKeys = rows.flatMap((candidate) => candidate.keys);

        expect(fixture.parameters).toHaveLength(46);
        expect(new Set(rowKeys).size).toBe(rowKeys.length);
        expect([...rowKeys].sort()).toEqual([...fixtureKeys].sort());
    });

    it('gives every fixture key a Montenegrin label', () => {
        const rows = buildParameterRows(fixture.parameters);

        expect(rows).toHaveLength(38);

        for (const candidate of rows) {
            expect(candidate.keys).not.toContain(candidate.label);
            expect(candidate.label).not.toMatch(/^[a-z0-9_.]+$/);
        }
    });
});
