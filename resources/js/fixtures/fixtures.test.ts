import { describe, expect, it } from 'vite-plus/test';
import type {
    AssessRequest,
    AssessResponse,
    BuildingAtResponse,
    DailyResponse,
    ForecastResponse,
    GeocodeResponse,
    MagicLinkResponse,
    PackRecord,
    PackResponse,
    PacksResponse,
    PackStoreRequest,
    PackUpdateRequest,
    ParametersResponse,
    ProductionPreviewResponse,
    ProductionRequest,
    RoofResponse,
    RoofsResponse,
    RoofStoreRequest,
    ShowcaseResponse,
} from '@/types/contracts';
import assessRequest from './assess.request.json';
import assess from './assess.json';
import buildingsAtEmapa from './buildings-at.emapa.json';
import buildingsAtOverture from './buildings-at.overture.json';
import daily from './daily.json';
import forecast from './forecast.json';
import geocode from './geocode.json';
import magicLink from './magic-link.json';
import packRecord from './pack-record.json';
import pack from './pack.json';
import packs from './packs.json';
import parameters from './parameters.json';
import productionPreview from './production-preview.json';
import productionRequest from './production.request.json';
import roofRequest from './roof.request.json';
import roof from './roof.json';
import roofs from './roofs.json';
import showcase from './showcase.json';

/**
 * A JSON import keeps no string, number or boolean literals, so every
 * literal in a contract type is widened before the comparison. The exact
 * shape is checked against the backend by the Pest contract helper.
 */
type Widen<T> = T extends string
    ? string
    : T extends number
      ? number
      : T extends boolean
        ? boolean
        : T extends readonly (infer Item)[]
          ? Widen<Item>[]
          : T extends object
            ? { [Key in keyof T]: Widen<T[Key]> }
            : T;

const checkedFixtures = {
    'assess.request.json': assessRequest satisfies Widen<AssessRequest>,
    'assess.json': assess satisfies Widen<AssessResponse>,
    'buildings-at.emapa.json':
        buildingsAtEmapa satisfies Widen<BuildingAtResponse>,
    'buildings-at.overture.json':
        buildingsAtOverture satisfies Widen<BuildingAtResponse>,
    'daily.json': daily satisfies Widen<DailyResponse>,
    'forecast.json': forecast satisfies Widen<ForecastResponse>,
    'geocode.json': geocode satisfies Widen<GeocodeResponse>,
    'magic-link.json': magicLink satisfies Widen<MagicLinkResponse>,
    'pack-record.json': packRecord satisfies Widen<PackRecord>,
    'pack.json': pack satisfies Widen<PackResponse>,
    'packs.json': packs satisfies Widen<PacksResponse>,
    'parameters.json': parameters satisfies Widen<ParametersResponse>,
    'production-preview.json':
        productionPreview satisfies Widen<ProductionPreviewResponse>,
    'production.request.json':
        productionRequest satisfies Widen<ProductionRequest>,
    'roof.request.json': roofRequest satisfies Widen<RoofStoreRequest>,
    'roof.json': roof satisfies Widen<RoofResponse>,
    'roofs.json': roofs satisfies Widen<RoofsResponse>,
    'showcase.json': showcase satisfies Widen<ShowcaseResponse>,
};

/** The stream plans cast these JSON imports straight to their contract types. */
const castFixtures = [
    roof as RoofResponse,
    roofs as RoofsResponse,
    assess as AssessResponse,
    pack as PackResponse,
];

/** The request bodies the cedis-pack contract tests send. */
const packStoreRequest = {
    assessment_id: packRecord.assessment_id,
} satisfies PackStoreRequest;

const packUpdateRequest = {
    step_status: { submit_request: 'done' },
    dates: { submit_request: '2026-12-04' },
} satisfies PackUpdateRequest;

/** Every JSON example in this folder; each one needs its `satisfies` line. */
const fixtureFiles = Object.keys(import.meta.glob('./*.json'))
    .map((path) => path.slice(2))
    .sort();

describe('contract fixtures', () => {
    it('match their contract types', () => {
        expect(Object.keys(checkedFixtures).sort()).toEqual(fixtureFiles);

        for (const fixture of Object.values(checkedFixtures)) {
            expect(fixture).toBeTypeOf('object');
        }

        expect(castFixtures).toHaveLength(4);
    });

    it('describe the pack requests of the cedis-pack contract tests', () => {
        expect(packStoreRequest.assessment_id).toBe(assess.id);
        expect(packUpdateRequest.step_status.submit_request).toBe('done');
    });
});
