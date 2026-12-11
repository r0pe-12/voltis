import { describe, expect, it } from 'vite-plus/test';
import emapa from '@/fixtures/buildings-at.emapa.json';
import overture from '@/fixtures/buildings-at.overture.json';
import parameters from '@/fixtures/parameters.json';
import type {
    BuildingAtResponse,
    ParametersResponse,
    SourceInfo,
} from '@/types/contracts';
import { copy } from '../copy';
import { showcaseTarget } from '../test-support/showcase';
import { indexParameters } from './parameters';
import type { ParameterIndex } from './parameters';
import { roofTargetFromMap } from './roof-target';
import type { RoofTarget } from './roof-target';
import { USER_SOURCE, roofSources } from './sources';

const index = indexParameters(parameters as ParametersResponse);

const EMPTY_INDEX: ParameterIndex = { sources: {}, values: {} };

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

function source(label: string): SourceInfo {
    return { label, url: null, date: null, needs_source: false };
}

describe('roofSources', () => {
    it('describes roof numbers with the real building sources', () => {
        const all = roofSources(showcaseTarget(), index);

        expect(all.emapa).toEqual((emapa as BuildingAtResponse).sources.emapa);
        expect(all['param:panel_wp_per_m2']).toEqual(
            index.sources['param:panel_wp_per_m2'],
        );
        expect(all.user).toBe(USER_SOURCE);
        expect(all.voltis).toBeUndefined();

        const fromApi = (overture as BuildingAtResponse).sources.voltis;

        expect(roofSources(overtureTarget(), index).voltis).toEqual(fromApi);
    });

    it('describes the user source with the text of the map flow', () => {
        expect(USER_SOURCE).toEqual({
            label: 'Tvoj izbor na mapi',
            url: null,
            date: null,
            needs_source: false,
        });
        expect(USER_SOURCE.label).toBe(copy.sources.user);
    });

    it('adds nothing but the user source to what the API said', () => {
        const target = showcaseTarget();

        expect(Object.keys(roofSources(target, index)).sort()).toEqual(
            [
                'user',
                ...Object.keys(index.sources),
                ...Object.keys(target.sources),
            ].sort(),
        );
        expect(roofSources(target, EMPTY_INDEX)).toEqual({
            user: USER_SOURCE,
            emapa: target.sources.emapa,
        });
    });

    it('gives only the user source for a drawn roof without parameters', () => {
        const drawn = roofTargetFromMap(
            { kind: 'drawn', polygon: showcaseTarget().polygon! },
            null,
        );

        expect(roofSources(drawn!, EMPTY_INDEX)).toEqual({ user: USER_SOURCE });
    });

    it('lets a source of the API response override the browser and the parameters', () => {
        const fromBuilding = source('Zgrada');
        const target: RoofTarget = {
            ...showcaseTarget(),
            sources: {
                user: fromBuilding,
                'param:panel_wp_per_m2': fromBuilding,
            },
        };
        const all = roofSources(target, index);

        expect(all.user).toBe(fromBuilding);
        expect(all['param:panel_wp_per_m2']).toBe(fromBuilding);
        expect(all['param:price_per_kwp']).toEqual(
            index.sources['param:price_per_kwp'],
        );
    });

    it('lets a parameter source named user override the browser text', () => {
        const fromParameters = source('Parametar');

        expect(
            roofSources(showcaseTarget(), {
                sources: { user: fromParameters },
                values: {},
            }).user,
        ).toBe(fromParameters);
    });

    it('changes neither the target nor the index', () => {
        const target = showcaseTarget();
        const before = structuredClone({ target, index });

        roofSources(target, index);

        expect({ target, index }).toEqual(before);
    });
});
