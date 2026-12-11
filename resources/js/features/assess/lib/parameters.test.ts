import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import parameters from '@/fixtures/parameters.json';
import { ApiError, apiGet } from '@/lib/api';
import { parameters as parametersRoute } from '@/routes/api';
import type { ParametersResponse } from '@/types/contracts';
import {
    TARIFF_KEYS,
    billBlock,
    indexParameters,
    resetParametersCache,
    tariffsPending,
    useParameters,
} from './parameters';
import type { ParameterIndex } from './parameters';

vi.mock('@/lib/api', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/lib/api')>()),
    apiGet: vi.fn(),
    apiPost: vi.fn(),
}));

const FEES = {
    fixed_fee_monthly_le_8kw: 2,
    fixed_fee_monthly_le_16kw: 3,
    fixed_fee_monthly_le_34_5kw: 4,
};

/** Every tariff and every fixed fee tier has a value. */
const confirmed: ParameterIndex = {
    sources: {},
    values: {
        ...Object.fromEntries(TARIFF_KEYS.map((key) => [key, 0.1])),
        ...FEES,
    },
};

function without(key: string): ParameterIndex {
    return { sources: {}, values: { ...confirmed.values, [key]: null } };
}

function missing(key: string): ParameterIndex {
    const values = { ...confirmed.values };

    delete values[key];

    return { sources: {}, values };
}

beforeEach(() => {
    vi.mocked(apiGet).mockReset();
    resetParametersCache();
});

describe('indexParameters', () => {
    it('indexes parameter sources and values', () => {
        const index = indexParameters(parameters as ParametersResponse);

        expect(index.sources['param:price_per_kwp'].needs_source).toBe(false);
        expect(
            index.sources['param:assumed_building_height'].needs_source,
        ).toBe(true);
        expect(index.values.default_tilt_sloped).toBe(30);
        expect(index.values.usable_factor).toBe(0.7);
        expect(index.values.nepostoji).toBeUndefined();
    });

    it('keeps the source of every parameter under its param key', () => {
        const response = parameters as ParametersResponse;
        const index = indexParameters(response);

        expect(Object.keys(index.sources)).toHaveLength(
            response.parameters.length,
        );

        for (const item of response.parameters) {
            expect(index.sources[`param:${item.key}`]).toEqual(item.source);
            expect(index.values[item.key]).toBe(item.value);
        }
    });

    it('keeps a parameter without a value as null, not as zero', () => {
        const [first] = (parameters as ParametersResponse).parameters;
        const index = indexParameters({
            parameters: [{ ...first, key: 'price_per_kwp', value: null }],
        });

        expect(index.values.price_per_kwp).toBeNull();
        expect(index.sources['param:price_per_kwp']).toEqual(first.source);
    });

    it('indexes an empty response as an empty index', () => {
        expect(indexParameters({ parameters: [] })).toEqual({
            sources: {},
            values: {},
        });
    });
});

describe('useParameters', () => {
    it('fetches parameters once and survives a failure', async () => {
        vi.mocked(apiGet).mockRejectedValueOnce(new ApiError(500, 'x'));

        const { result } = renderHook(() => useParameters());

        await waitFor(() => expect(result.current.status).toBe('failed'));
        expect(result.current.index).toEqual({ sources: {}, values: {} });

        renderHook(() => useParameters());
        expect(apiGet).toHaveBeenCalledTimes(1);
    });

    it('is loading with an empty index, then ready with the parameters', async () => {
        vi.mocked(apiGet).mockResolvedValue(parameters);

        const { result } = renderHook(() => useParameters());

        expect(result.current).toEqual({
            index: { sources: {}, values: {} },
            status: 'loading',
        });

        await waitFor(() => expect(result.current.status).toBe('ready'));
        expect(result.current.index).toEqual(
            indexParameters(parameters as ParametersResponse),
        );
        expect(apiGet).toHaveBeenCalledWith(parametersRoute.url());
        expect(parametersRoute.url()).toBe('/api/parameters');
    });

    it('shares one request between hooks and serves later ones from it', async () => {
        vi.mocked(apiGet).mockResolvedValue(parameters);

        const first = renderHook(() => useParameters());
        const second = renderHook(() => useParameters());

        await waitFor(() => expect(first.result.current.status).toBe('ready'));
        await waitFor(() => expect(second.result.current.status).toBe('ready'));

        const later = renderHook(() => useParameters());

        await waitFor(() => expect(later.result.current.status).toBe('ready'));
        expect(later.result.current.index).toBe(first.result.current.index);
        expect(apiGet).toHaveBeenCalledTimes(1);
    });

    it('fetches again after the cache is reset', async () => {
        vi.mocked(apiGet).mockRejectedValueOnce(new TypeError('offline'));

        const failed = renderHook(() => useParameters());

        await waitFor(() =>
            expect(failed.result.current.status).toBe('failed'),
        );

        resetParametersCache();
        vi.mocked(apiGet).mockResolvedValue(parameters);

        const { result } = renderHook(() => useParameters());

        await waitFor(() => expect(result.current.status).toBe('ready'));
        expect(result.current.index.values.price_per_kwp).toBe(1300);
        expect(apiGet).toHaveBeenCalledTimes(2);
    });

    it('fails with an empty index for a response that is no parameter list', async () => {
        vi.mocked(apiGet).mockResolvedValue(undefined);

        const { result } = renderHook(() => useParameters());

        await waitFor(() => expect(result.current.status).toBe('failed'));
        expect(result.current.index).toEqual({ sources: {}, values: {} });
    });
});

describe('billBlock', () => {
    it('blocks a connection above the largest fixed fee tier, not the tariffs', () => {
        expect(billBlock(confirmed, 40)).toEqual({
            kind: 'connection',
            maxKw: 34.5,
        });
        expect(billBlock(without('fixed_fee_monthly_le_8kw'), 40)).toEqual({
            kind: 'connection',
            maxKw: 34.5,
        });
        expect(
            billBlock(indexParameters(parameters as ParametersResponse), 40),
        ).toEqual({ kind: 'connection', maxKw: 34.5 });
    });

    it('blocks on the tariffs while a value the converter reads is missing', () => {
        expect(billBlock(without('vat_rate'), 40)).toEqual({ kind: 'tariffs' });
        expect(billBlock(without('fixed_fee_monthly_le_16kw'), 11)).toEqual({
            kind: 'tariffs',
        });
        expect(billBlock({ sources: {}, values: {} }, null)).toEqual({
            kind: 'tariffs',
        });
    });

    it('does not block a connection a tier covers', () => {
        expect(billBlock(confirmed, null)).toBeNull();
        expect(billBlock(confirmed, 6.9)).toBeNull();
        expect(billBlock(confirmed, 34.5)).toBeNull();
    });
});

describe('tariffsPending', () => {
    it('waits for every tariff the bill converter needs', () => {
        expect(
            tariffsPending(
                indexParameters(parameters as ParametersResponse),
                11,
            ),
        ).toBe(false);

        expect(tariffsPending(confirmed, 11)).toBe(false);
        expect(tariffsPending(without('vat_rate'), 11)).toBe(true);
        expect(tariffsPending(without('network_losses_fee_nt'), 11)).toBe(true);
        expect(tariffsPending(without('consumption_nt_share'), 11)).toBe(true);
        expect(tariffsPending(without('fixed_fee_monthly_le_16kw'), 11)).toBe(
            true,
        );
        expect(tariffsPending(without('fixed_fee_monthly_le_16kw'), 6)).toBe(
            false,
        );
        expect(tariffsPending(confirmed, 34.5)).toBe(false);
        expect(tariffsPending(confirmed, 40)).toBe(true);
        expect(tariffsPending(without('fixed_fee_monthly_le_8kw'), null)).toBe(
            true,
        );
    });

    it('names exactly the keys the bill converter reads', () => {
        expect(TARIFF_KEYS).toEqual([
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
        ]);
    });

    it.each(TARIFF_KEYS)('is pending while %s has no value', (key) => {
        expect(tariffsPending(without(key), 11)).toBe(true);
        expect(tariffsPending(missing(key), 11)).toBe(true);
        expect(tariffsPending(without(key), null)).toBe(true);
    });

    it('is pending for an empty index', () => {
        const empty: ParameterIndex = { sources: {}, values: {} };

        expect(tariffsPending(empty, 11)).toBe(true);
        expect(tariffsPending(empty, null)).toBe(true);
    });

    it('is pending without any fixed fee tier', () => {
        const noTiers: ParameterIndex = {
            sources: {},
            values: Object.fromEntries(TARIFF_KEYS.map((key) => [key, 0.1])),
        };

        expect(tariffsPending(noTiers, 11)).toBe(true);
        expect(tariffsPending(noTiers, null)).toBe(true);
    });

    it('needs every fixed fee tier until the connection power is entered', () => {
        expect(tariffsPending(confirmed, null)).toBe(false);
        expect(tariffsPending(without('fixed_fee_monthly_le_16kw'), null)).toBe(
            true,
        );
        expect(
            tariffsPending(without('fixed_fee_monthly_le_34_5kw'), null),
        ).toBe(true);
    });

    it('reads the tier of the entered connection power only', () => {
        expect(tariffsPending(confirmed, 8)).toBe(false);
        expect(tariffsPending(without('fixed_fee_monthly_le_8kw'), 8)).toBe(
            true,
        );
        expect(tariffsPending(without('fixed_fee_monthly_le_8kw'), 8.1)).toBe(
            false,
        );
        expect(tariffsPending(without('fixed_fee_monthly_le_16kw'), 16)).toBe(
            true,
        );
        expect(tariffsPending(without('fixed_fee_monthly_le_16kw'), 16.1)).toBe(
            false,
        );
        expect(tariffsPending(missing('fixed_fee_monthly_le_16kw'), 11)).toBe(
            false,
        );
    });

    it('reads 34_5 as the 34,5 kW limit', () => {
        expect(tariffsPending(without('fixed_fee_monthly_le_34_5kw'), 34)).toBe(
            true,
        );
        expect(
            tariffsPending(without('fixed_fee_monthly_le_34_5kw'), 34.5),
        ).toBe(true);
        expect(tariffsPending(confirmed, 34.6)).toBe(true);
        expect(tariffsPending(confirmed, 35)).toBe(true);
    });

    it('ignores keys that only look like a fixed fee tier', () => {
        const lookalikes: ParameterIndex = {
            sources: {},
            values: {
                ...confirmed.values,
                fixed_fee_monthly_le_100: null,
                fixed_fee_monthly_le_kw: null,
                other_fixed_fee_monthly_le_50kw: null,
            },
        };

        expect(tariffsPending(lookalikes, null)).toBe(false);
        expect(tariffsPending(lookalikes, 40)).toBe(true);
    });

    it('treats a zero tariff as a value', () => {
        const zero: ParameterIndex = {
            sources: {},
            values: {
                ...confirmed.values,
                oie_fee: 0,
                fixed_fee_monthly_le_16kw: 0,
            },
        };

        expect(tariffsPending(zero, 11)).toBe(false);
        expect(tariffsPending(zero, null)).toBe(false);
    });
});
