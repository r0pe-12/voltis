import type * as GeoJSON from 'geojson';
import { describe, expect, it } from 'vite-plus/test';
import emapa from '@/fixtures/buildings-at.emapa.json';
import overture from '@/fixtures/buildings-at.overture.json';
import type { BuildingAtResponse } from '@/types/contracts';
import { polygonAreaM2 } from './geo';
import {
    candidateFromSelection,
    draftMatches,
    formatPlaceName,
    fromDrawnPolygon,
    roofTypeHint,
    selectionKey,
    toAssessDraft,
    toRoofCandidate,
} from './roof-candidate';
import type { RoofCandidate } from './roof-candidate';
import { rectangle, SHOWCASE_RING } from './test-utils/shapes';

const showcase: GeoJSON.Polygon = {
    type: 'Polygon',
    coordinates: [SHOWCASE_RING],
};

describe('toRoofCandidate', () => {
    it('reads the eMapa showcase building', () => {
        const c = toRoofCandidate(emapa as BuildingAtResponse);

        expect(c).toMatchObject({
            source: 'emapa',
            areaM2: { value: 159.93, unit: 'm²', src: 'emapa' },
            heightM: { value: 12, unit: 'm', src: 'emapa' },
            roofTypeHint: { type: 'gable', src: 'emapa' },
            parcel: {
                parcelNo: '2090/144',
                cadastralMunicipality: 'Podgorica III',
                municipality: 'Podgorica',
            },
            buildingId: null,
            emapaId: 173393,
        });
        expect(c.polygon.type).toBe('Polygon');
        expect(c.polygon.coordinates[0]).toHaveLength(6);
    });

    it('reads an Overture building', () => {
        const c = toRoofCandidate(overture as BuildingAtResponse);

        expect(c).toMatchObject({
            source: 'overture',
            emapaId: null,
            parcel: null,
        });
        expect(typeof c.buildingId).toBe('string');
        expect(c.areaM2.src).toBe('voltis');
        expect(c.areaM2.value).toBeGreaterThan(0);
        expect(c.heightM?.src).toBe('overture');
        expect(typeof c.roofDirectionDeg).toBe('number');
        expect(Object.keys(c.sources).sort()).toEqual(['overture', 'voltis']);
    });

    it('measures the outline when the area is missing', () => {
        const c = toRoofCandidate({
            ...(emapa as BuildingAtResponse),
            area_m2: null,
        });

        expect(c.areaM2.src).toBe('voltis');
        expect(Math.abs(c.areaM2.value - 159.93) / 159.93).toBeLessThan(0.01);
    });

    it('hides a missing height', () => {
        expect(
            toRoofCandidate({
                ...(overture as BuildingAtResponse),
                height_m: null,
            }).heightM,
        ).toBeNull();
    });

    it('keeps the values and sources of the response as they are', () => {
        const building = overture as BuildingAtResponse;
        const c = toRoofCandidate(building);

        expect(c.areaM2).toEqual(building.area_m2);
        expect(c.heightM).toEqual(building.height_m);
        expect(c.roofDirectionDeg).toBe(144);
        expect(c.roofTypeHint).toEqual({ type: 'gable', src: 'overture' });
        expect(c.buildingId).toBe('ovt-showcase');
        expect(c.polygon).toEqual(building.geometry);
        expect(c.sources).toEqual(building.sources);
    });

    it('has no ridge direction or type hint to offer when the response has none', () => {
        const c = toRoofCandidate({
            ...(overture as BuildingAtResponse),
            roof_direction_deg: null,
            roof_shape: null,
        });

        expect(c.roofDirectionDeg).toBeNull();
        expect(c.roofTypeHint).toBeNull();
    });

    it('measures the area with the unit and the source of our own method', () => {
        const c = toRoofCandidate({
            ...(emapa as BuildingAtResponse),
            area_m2: null,
        });

        expect(c.areaM2).toEqual({
            value: polygonAreaM2(showcase),
            unit: 'm²',
            src: 'voltis',
        });
    });

    it('measures the outline when the area is not a number', () => {
        const c = toRoofCandidate({
            ...(emapa as BuildingAtResponse),
            area_m2: { value: Number.NaN, unit: 'm²', src: 'emapa' },
        });

        expect(c.areaM2.src).toBe('voltis');
        expect(c.areaM2.value).toBe(polygonAreaM2(showcase));
    });

    it('hides a height that is not a number', () => {
        const c = toRoofCandidate({
            ...(overture as BuildingAtResponse),
            height_m: { value: Number.POSITIVE_INFINITY, src: 'overture' },
            roof_direction_deg: { value: Number.NaN, src: 'overture' },
        });

        expect(c.heightM).toBeNull();
        expect(c.roofDirectionDeg).toBeNull();
    });

    it('formats both place names of a parcel written in capitals', () => {
        const building = emapa as BuildingAtResponse;
        const c = toRoofCandidate({
            ...building,
            parcel: {
                id: null,
                parcel_no: '12/3',
                cadastral_municipality: 'ŽABLJAK I',
                municipality: 'HERCEG NOVI',
            },
        });

        expect(c.parcel).toEqual({
            parcelNo: '12/3',
            cadastralMunicipality: 'Žabljak I',
            municipality: 'Herceg Novi',
        });
    });

    it('survives a response without sources', () => {
        const { sources: _sources, ...rest } = emapa as BuildingAtResponse;
        const c = toRoofCandidate(rest as BuildingAtResponse);

        expect(c.sources).toEqual({});
    });
});

describe('fromDrawnPolygon', () => {
    it('measures a drawn roof itself', () => {
        const c = fromDrawnPolygon({
            type: 'Polygon',
            coordinates: [SHOWCASE_RING],
        });

        expect(c).toMatchObject({
            source: 'drawn',
            heightM: null,
            roofTypeHint: null,
            parcel: null,
            buildingId: null,
            emapaId: null,
        });
        expect(c.areaM2.src).toBe('voltis');
        expect(Math.abs(c.areaM2.value - 159.93) / 159.93).toBeLessThan(0.01);
    });

    it('carries the outline and nothing it cannot know', () => {
        const c = fromDrawnPolygon(showcase);

        expect(c.polygon).toBe(showcase);
        expect(c.areaM2.unit).toBe('m²');
        expect(c.roofDirectionDeg).toBeNull();
        expect(c.sources).toEqual({});
    });

    it('gives an outline without vertices no area instead of failing', () => {
        const c = fromDrawnPolygon({ type: 'Polygon', coordinates: [] });

        expect(c.areaM2).toEqual({ value: 0, unit: 'm²', src: 'voltis' });
    });

    it('gives an outline with broken coordinates no area', () => {
        const c = fromDrawnPolygon({
            type: 'Polygon',
            coordinates: [
                [
                    [19.27, 42.43],
                    [Number.NaN, 42.43],
                    [19.28, 42.44],
                    [19.27, 42.43],
                ],
            ],
        });

        expect(c.areaM2.value).toBe(0);
    });
});

describe('roofTypeHint', () => {
    const cases: [
        'emapa' | 'overture',
        string | null,
        string | null,
        RoofCandidate['roofTypeHint'],
    ][] = [
        ['emapa', 'g', null, { type: 'gable', src: 'emapa' }],
        ['emapa', 'x', null, null],
        ['overture', null, 'flat', { type: 'flat', src: 'overture' }],
        ['overture', null, 'gabled', { type: 'gable', src: 'overture' }],
        ['overture', null, 'skillion', { type: 'mono', src: 'overture' }],
        ['overture', null, 'hipped', null],
    ];

    it.each(cases)('hints %s %s/%s', (s, code, shape, hint) =>
        expect(roofTypeHint(s, code, shape)).toEqual(hint),
    );

    it.each<['emapa' | 'overture', string | null, string | null]>([
        ['emapa', null, null],
        ['overture', null, null],
        // Each source is read only through its own field.
        ['emapa', null, 'flat'],
        ['overture', 'g', null],
        // Names that live on Object.prototype are not roof shapes.
        ['overture', null, 'constructor'],
        ['overture', null, 'toString'],
    ])('has no hint for %s %s/%s', (s, code, shape) =>
        expect(roofTypeHint(s, code, shape)).toBeNull(),
    );
});

describe('formatPlaceName', () => {
    it.each([
        ['PODGORICA III', 'Podgorica III'],
        ['HERCEG NOVI', 'Herceg Novi'],
        ['ŽABLJAK', 'Žabljak'],
        ['Podgorica III', 'Podgorica III'],
    ])('formats %s', (a, b) => expect(formatPlaceName(a)).toBe(b));

    it.each([
        ['', ''],
        ['2090/144', '2090/144'],
        ['NIKŠIĆ', 'Nikšić'],
        ['ĐURĐEVIĆA TARA', 'Đurđevića Tara'],
        ['BIJELO  POLJE', 'Bijelo  Polje'],
        ['Herceg NOVI', 'Herceg NOVI'],
        ['podgorica', 'podgorica'],
    ])('formats %j as %j', (a, b) => expect(formatPlaceName(a)).toBe(b));
});

describe('toAssessDraft', () => {
    it('hands an eMapa roof over as a polygon with the aspect the user turned', () => {
        const c = toRoofCandidate(emapa as BuildingAtResponse);

        expect(toAssessDraft(c, 'gable', 60)).toEqual({
            building_id: null,
            emapa_building_id: 173393,
            polygon: c.polygon,
            roof_type: 'gable',
            aspect_deg: 60,
        });
    });

    it('leaves the aspect to the server when the user did not turn the arrow', () => {
        const c = toRoofCandidate(emapa as BuildingAtResponse);

        expect(toAssessDraft(c, 'gable', null)).toEqual({
            building_id: null,
            emapa_building_id: 173393,
            polygon: c.polygon,
            roof_type: 'gable',
            aspect_deg: null,
        });
    });

    it('hands an Overture roof over by id and drops the aspect of a flat roof', () => {
        const c = toRoofCandidate(overture as BuildingAtResponse);

        expect(toAssessDraft(c, 'flat', 10)).toEqual({
            building_id: c.buildingId,
            emapa_building_id: null,
            polygon: null,
            roof_type: 'flat',
            aspect_deg: null,
        });
    });

    // The chat, decision N5.
    it('hands the roof identity over without a type when none is chosen yet', () => {
        const c = toRoofCandidate(emapa as BuildingAtResponse);

        expect(toAssessDraft(c, null, 60)).toEqual({
            building_id: null,
            emapa_building_id: 173393,
            polygon: c.polygon,
            aspect_deg: 60,
        });
        expect(draftMatches(toAssessDraft(c, 'mono', null), c)).toBe(true);
    });

    it('writes exactly five keys, or four without a roof type', () => {
        const c = toRoofCandidate(emapa as BuildingAtResponse);

        expect(Object.keys(toAssessDraft(c, 'gable', 60)).sort()).toEqual([
            'aspect_deg',
            'building_id',
            'emapa_building_id',
            'polygon',
            'roof_type',
        ]);
        expect(Object.keys(toAssessDraft(c, null, 60)).sort()).toEqual([
            'aspect_deg',
            'building_id',
            'emapa_building_id',
            'polygon',
        ]);
    });

    it('hands a drawn roof over as its outline', () => {
        const c = fromDrawnPolygon(showcase);

        expect(toAssessDraft(c, 'mono', -30)).toEqual({
            building_id: null,
            emapa_building_id: null,
            polygon: showcase,
            roof_type: 'mono',
            aspect_deg: -30,
        });
    });

    // M13: the browser's own guess never reaches the request.
    it('never invents an aspect the user did not choose', () => {
        const candidates = [
            toRoofCandidate(emapa as BuildingAtResponse),
            toRoofCandidate(overture as BuildingAtResponse),
            fromDrawnPolygon(showcase),
        ];
        const types = ['flat', 'mono', 'gable', null] as const;

        for (const c of candidates) {
            for (const type of types) {
                expect(toAssessDraft(c, type, null).aspect_deg).toBeNull();
            }
        }
    });

    it('keeps an aspect of zero the user chose', () => {
        const c = toRoofCandidate(emapa as BuildingAtResponse);

        expect(toAssessDraft(c, 'gable', 0).aspect_deg).toBe(0);
        expect(toAssessDraft(c, 'mono', 180).aspect_deg).toBe(180);
        expect(toAssessDraft(c, 'gable', -177).aspect_deg).toBe(-177);
    });

    it.each([Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])(
        'leaves the aspect %d to the server',
        (aspect) => {
            const c = toRoofCandidate(emapa as BuildingAtResponse);

            expect(toAssessDraft(c, 'gable', aspect).aspect_deg).toBeNull();
        },
    );

    it('hands an Overture roof that lost its id over as its outline', () => {
        const c = toRoofCandidate({
            ...(overture as BuildingAtResponse),
            building_id: null,
        });
        const draft = toAssessDraft(c, 'gable', null);

        expect(draft).toEqual({
            building_id: null,
            emapa_building_id: null,
            polygon: c.polygon,
            roof_type: 'gable',
            aspect_deg: null,
        });
        expect(draftMatches(draft, c)).toBe(true);
    });
});

describe('candidateFromSelection', () => {
    it('reads a selected building and a drawn roof', () => {
        const building = emapa as BuildingAtResponse;

        expect(candidateFromSelection({ kind: 'building', building })).toEqual(
            toRoofCandidate(building),
        );
        expect(
            candidateFromSelection({ kind: 'drawn', polygon: showcase }),
        ).toEqual(fromDrawnPolygon(showcase));
    });
});

describe('selectionKey', () => {
    it('keys selections by building or outline', () => {
        const b = overture as BuildingAtResponse;

        expect(
            selectionKey({
                kind: 'building',
                building: emapa as BuildingAtResponse,
            }),
        ).toBe('emapa:173393');
        expect(selectionKey({ kind: 'building', building: b })).toBe(
            `overture:${b.building_id}`,
        );
        expect(
            selectionKey({
                kind: 'drawn',
                polygon: { type: 'Polygon', coordinates: [SHOWCASE_RING] },
            }),
        ).toBe(`drawn:${JSON.stringify([SHOWCASE_RING])}`);
    });

    it('tells two drawn roofs apart', () => {
        const a = rectangle([19.26, 42.44], 20, 10, 30);
        const b = rectangle([19.26, 42.44], 20, 10, 31);

        expect(selectionKey({ kind: 'drawn', polygon: a })).not.toBe(
            selectionKey({ kind: 'drawn', polygon: b }),
        );
    });

    it('tells buildings that lost their id apart by their outline', () => {
        const building = {
            ...(overture as BuildingAtResponse),
            building_id: null,
        };
        const other = {
            ...building,
            geometry: rectangle([19.26, 42.44], 20, 10, 30),
        };

        expect(selectionKey({ kind: 'building', building })).not.toBe(
            selectionKey({ kind: 'building', building: other }),
        );
    });
});

describe('draftMatches', () => {
    it('knows whether the draft belongs to the roof', () => {
        const e = toRoofCandidate(emapa as BuildingAtResponse);
        const o = toRoofCandidate(overture as BuildingAtResponse);

        expect(
            draftMatches({ emapa_building_id: 173393, roof_type: 'mono' }, e),
        ).toBe(true);
        expect(
            draftMatches(
                { building_id: o.buildingId, emapa_building_id: null },
                e,
            ),
        ).toBe(false);
        expect(
            draftMatches(
                { building_id: o.buildingId, emapa_building_id: null },
                o,
            ),
        ).toBe(true);
        expect(draftMatches({}, o)).toBe(false);
    });

    it('recognises every draft it wrote itself', () => {
        const candidates = [
            toRoofCandidate(emapa as BuildingAtResponse),
            toRoofCandidate(overture as BuildingAtResponse),
            fromDrawnPolygon(showcase),
        ];

        for (const c of candidates) {
            expect(draftMatches(toAssessDraft(c, null, null), c)).toBe(true);
            expect(draftMatches(toAssessDraft(c, 'flat', 12), c)).toBe(true);
        }
    });

    it('does not take the draft of another roof for its own', () => {
        const e = toRoofCandidate(emapa as BuildingAtResponse);
        const o = toRoofCandidate(overture as BuildingAtResponse);
        const d = fromDrawnPolygon(showcase);
        const elsewhere = fromDrawnPolygon(
            rectangle([19.26, 42.44], 20, 10, 0),
        );

        expect(draftMatches({}, e)).toBe(false);
        expect(draftMatches({}, d)).toBe(false);
        expect(draftMatches({ emapa_building_id: 1 }, e)).toBe(false);
        expect(draftMatches(toAssessDraft(o, 'gable', null), e)).toBe(false);
        expect(draftMatches(toAssessDraft(d, 'gable', null), o)).toBe(false);
        expect(draftMatches(toAssessDraft(d, 'gable', null), elsewhere)).toBe(
            false,
        );
        expect(draftMatches({ polygon: null }, d)).toBe(false);
        // An Overture id next to an eMapa id belongs to the eMapa building.
        expect(
            draftMatches(
                { building_id: o.buildingId, emapa_building_id: 173393 },
                o,
            ),
        ).toBe(false);
    });

    it('does not match a building without an id to a draft without one', () => {
        const e = toRoofCandidate({
            ...(emapa as BuildingAtResponse),
            emapa_id: null,
        });
        const o = toRoofCandidate({
            ...(overture as BuildingAtResponse),
            building_id: null,
        });
        const elsewhere = fromDrawnPolygon(
            rectangle([19.26, 42.44], 20, 10, 0),
        );

        expect(draftMatches(toAssessDraft(elsewhere, 'flat', null), e)).toBe(
            false,
        );
        expect(draftMatches(toAssessDraft(elsewhere, 'flat', null), o)).toBe(
            false,
        );
        expect(draftMatches(toAssessDraft(e, 'flat', null), e)).toBe(true);
    });
});
