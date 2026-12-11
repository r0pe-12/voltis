import { describe, expect, it } from 'vite-plus/test';
import params from '@/fixtures/parameters.json';
import type { ParametersResponse, SourceInfo } from '@/types/contracts';
import { findParameter, parameterSources } from './parameters';

const source: SourceInfo = {
    label: 'SPEC §6.1',
    url: 'docs/SPEC.md',
    date: null,
    needs_source: false,
};

function response(
    ...items: Partial<ParametersResponse['parameters'][number]>[]
): ParametersResponse {
    return {
        parameters: items.map((item) => ({
            key: 'usable_factor',
            value: 0.7,
            unit: 'fraction',
            valid_from: '2026-01-01',
            valid_to: null,
            source,
            ...item,
        })),
    };
}

describe('findParameter', () => {
    it('finds roof parameters', () => {
        // parameters.json is the real outcome of the P1 seed (Phase A, Task 6).
        expect(
            findParameter(params as ParametersResponse, 'usable_factor'),
        ).toEqual({ value: 0.7, needsSource: false });
        expect(
            findParameter(params as ParametersResponse, 'panel_wp_per_m2'),
        ).toEqual({ value: 225, needsSource: false });
        expect(
            findParameter(
                params as ParametersResponse,
                'assumed_building_height',
            ),
        ).toEqual({ value: 6, needsSource: true });
        expect(
            findParameter(params as ParametersResponse, 'nepostoji'),
        ).toBeNull();
    });

    it('keeps a parameter that has no value yet', () => {
        expect(
            findParameter(response({ value: null }), 'usable_factor'),
        ).toEqual({ value: null, needsSource: false });
    });

    it('keeps a value of zero', () => {
        expect(findParameter(response({ value: 0 }), 'usable_factor')).toEqual({
            value: 0,
            needsSource: false,
        });
    });

    it('does not find a parameter by a part of its key', () => {
        expect(
            findParameter(params as ParametersResponse, 'usable'),
        ).toBeNull();
        expect(findParameter(params as ParametersResponse, '')).toBeNull();
    });

    it.each([Number.NaN, Number.POSITIVE_INFINITY])(
        'has no value for %d',
        (value) => {
            expect(findParameter(response({ value }), 'usable_factor')).toEqual(
                { value: null, needsSource: false },
            );
        },
    );

    it('finds nothing in a response without a list', () => {
        expect(
            findParameter({} as ParametersResponse, 'usable_factor'),
        ).toBeNull();
        expect(parameterSources({} as ParametersResponse)).toEqual({});
    });
});

describe('parameterSources', () => {
    it('indexes parameter sources for badges', () => {
        const s = parameterSources(params as ParametersResponse);

        expect(s['param:usable_factor'].needs_source).toBe(false);
        expect(s['param:assumed_building_height'].needs_source).toBe(true);
        expect(Object.keys(s).every((k) => k.startsWith('param:'))).toBe(true);
    });

    it('has one entry for every parameter, with the source as it came', () => {
        const all = params as ParametersResponse;
        const s = parameterSources(all);

        expect(Object.keys(s)).toHaveLength(all.parameters.length);

        for (const parameter of all.parameters) {
            expect(s[`param:${parameter.key}`]).toBe(parameter.source);
        }
    });

    it('is empty without parameters', () => {
        expect(parameterSources({ parameters: [] })).toEqual({});
    });
});
