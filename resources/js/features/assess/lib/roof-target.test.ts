import type * as GeoJSON from 'geojson';
import { describe, expect, it } from 'vite-plus/test';
import emapa from '@/fixtures/buildings-at.emapa.json';
import overture from '@/fixtures/buildings-at.overture.json';
import type { BuildingAtResponse } from '@/types/contracts';
import { SHOWCASE_REQUEST, showcaseTarget } from '../test-support/showcase';
import {
    formatPlaceName,
    resolveRoofTarget,
    roofTargetFromMap,
    roofTargetFromRequest,
    sameRoof,
    suggestBuildingType,
    suggestRoofType,
} from './roof-target';
import type { RoofTarget } from './roof-target';

const emapaBuilding = emapa as BuildingAtResponse;

const overtureBuilding = overture as BuildingAtResponse;

/** A small square somewhere else, as a closed ring. */
const OTHER_POLYGON: GeoJSON.Polygon = {
    type: 'Polygon',
    coordinates: [
        [
            [19.1, 42.1],
            [19.2, 42.1],
            [19.2, 42.2],
            [19.1, 42.2],
            [19.1, 42.1],
        ],
    ],
};

function overtureTarget(aspectDeg: number | null = null): RoofTarget {
    const target = roofTargetFromMap(
        { kind: 'building', building: overtureBuilding },
        aspectDeg,
    );

    if (target === null) {
        throw new Error('The Overture example gives no roof.');
    }

    return target;
}

describe('roofTargetFromMap', () => {
    it('takes the eMapa outline as the polygon to assess', () => {
        const t = roofTargetFromMap(
            { kind: 'building', building: emapaBuilding },
            null,
        )!;

        expect(t).toMatchObject({
            source: 'emapa',
            buildingId: null,
            emapaId: 173393,
            roofCode: 'g',
            aspectDeg: null,
            areaM2: 159.93,
            areaSrc: 'emapa',
            buildingClass: null,
        });
        // The user turned the arrow on the map.
        expect(
            roofTargetFromMap(
                { kind: 'building', building: emapaBuilding },
                70,
            )!.aspectDeg,
        ).toBe(70);
        expect(t.polygon?.type).toBe('Polygon');
        expect(t.parcel).toEqual({
            parcelNo: '2090/144',
            cadastralMunicipality: 'Podgorica III',
            municipality: 'Podgorica',
        });
        expect(Object.keys(t.sources)).toEqual(['emapa']);
        expect(t.outline).toHaveLength(6);
    });

    it('sends the Overture id together with the polygon of the selected part', () => {
        const b = overtureBuilding;
        const t = roofTargetFromMap({ kind: 'building', building: b }, null)!;

        expect(t).toMatchObject({
            source: 'overture',
            buildingId: b.building_id,
            polygon: b.geometry,
            emapaId: null,
            aspectDeg: null,
            areaSrc: 'voltis',
            numFloors: b.num_floors!.value,
            buildingClass: b.building_class,
        });
        expect(t.buildingId).toBe('ovt-showcase');
        expect(t.polygon).toEqual(overture.geometry);
        expect(t.outline).toEqual(overture.geometry.coordinates[0]);
    });

    it('keeps a drawn polygon and returns null without selection', () => {
        const polygon = SHOWCASE_REQUEST.polygon!;

        expect(roofTargetFromMap({ kind: 'drawn', polygon }, 10)).toMatchObject(
            {
                source: 'drawn',
                polygon,
                buildingId: null,
                areaM2: null,
                parcel: null,
                sources: {},
            },
        );
        expect(roofTargetFromMap(null, null)).toBeNull();
    });

    it('fills every field of a drawn roof', () => {
        const polygon = SHOWCASE_REQUEST.polygon!;

        expect(roofTargetFromMap({ kind: 'drawn', polygon }, 10)).toEqual({
            source: 'drawn',
            buildingId: null,
            emapaId: null,
            polygon,
            outline: polygon.coordinates[0],
            aspectDeg: 10,
            areaM2: null,
            areaSrc: null,
            numFloors: null,
            buildingClass: null,
            roofShape: null,
            roofCode: null,
            parcel: null,
            sources: {},
        });
    });

    it('reads the Overture roof shape, floors and sources', () => {
        expect(overtureTarget()).toMatchObject({
            roofShape: 'gabled',
            roofCode: null,
            numFloors: 4,
            buildingClass: 'apartments',
            areaM2: overture.area_m2.value,
            parcel: null,
        });
        expect(Object.keys(overtureTarget().sources)).toEqual([
            'overture',
            'voltis',
        ]);
    });

    it('keeps unknown area, floors and parcel as null, never as 0', () => {
        const bare: BuildingAtResponse = {
            ...emapaBuilding,
            area_m2: null,
            num_floors: null,
            parcel: null,
        };

        expect(
            roofTargetFromMap({ kind: 'building', building: bare }, null),
        ).toMatchObject({
            areaM2: null,
            areaSrc: null,
            numFloors: null,
            parcel: null,
        });
    });

    it('has no outline for a polygon without a ring', () => {
        const empty: GeoJSON.Polygon = { type: 'Polygon', coordinates: [] };

        expect(
            roofTargetFromMap({ kind: 'drawn', polygon: empty }, null),
        ).toMatchObject({ polygon: empty, outline: null });
    });
});

describe('formatPlaceName', () => {
    it('formats place names written in capitals', () => {
        expect(
            ['PODGORICA III', 'ŽABLJAK', 'BIJELO POLJE', 'Herceg Novi'].map(
                formatPlaceName,
            ),
        ).toEqual(['Podgorica III', 'Žabljak', 'Bijelo Polje', 'Herceg Novi']);
    });

    it.each([
        ['HERCEG-NOVI', 'Herceg-Novi'],
        ['HERCEG NOVI', 'Herceg Novi'],
        ['BIJELO  POLJE', 'Bijelo  Polje'],
        ['ĐURĐEVIĆA TARA', 'Đurđevića Tara'],
        ['NIKŠIĆ', 'Nikšić'],
        ['ČEVO', 'Čevo'],
        ['ĆEKLIĆI', 'Ćeklići'],
        ['ŠAVNIK-ŽABLJAK', 'Šavnik-Žabljak'],
        ['PODGORICA-III', 'Podgorica-III'],
        ['KOTOR II', 'Kotor II'],
        ['XIV', 'XIV'],
        [' BAR ', ' Bar '],
    ])('formats %j as %j', (name, formatted) => {
        expect(formatPlaceName(name)).toBe(formatted);
    });

    it.each([
        'Herceg NOVI',
        'Podgorica III',
        'podgorica',
        'Herceg-Novi',
        '2090/144',
        '',
        ' ',
        '-',
    ])('leaves %j as it is', (name) => {
        expect(formatPlaceName(name)).toBe(name);
    });
});

describe('roofTargetFromRequest', () => {
    it('rebuilds a roof from saved inputs', () => {
        expect(roofTargetFromRequest(SHOWCASE_REQUEST)).toMatchObject({
            source: 'emapa',
            emapaId: 173393,
            polygon: SHOWCASE_REQUEST.polygon,
            aspectDeg: null,
            areaM2: null,
        });
        expect(
            roofTargetFromRequest({ ...SHOWCASE_REQUEST, aspect_deg: 70 }),
        ).toMatchObject({ aspectDeg: 70 });
        expect(
            roofTargetFromRequest({ building_id: 'ovt-1', polygon: null }),
        ).toMatchObject({
            source: 'overture',
            buildingId: 'ovt-1',
            outline: null,
        });
        expect(
            roofTargetFromRequest({
                consumption: SHOWCASE_REQUEST.consumption,
            }),
        ).toBeNull();
    });

    it('takes the polygon and the outline of an Overture request', () => {
        const polygon = SHOWCASE_REQUEST.polygon!;

        expect(
            roofTargetFromRequest({ building_id: 'ovt-showcase', polygon }),
        ).toEqual({
            source: 'overture',
            buildingId: 'ovt-showcase',
            emapaId: null,
            polygon,
            outline: polygon.coordinates[0],
            aspectDeg: null,
            areaM2: null,
            areaSrc: null,
            numFloors: null,
            buildingClass: null,
            roofShape: null,
            roofCode: null,
            parcel: null,
            sources: {},
        });
    });

    it('prefers the eMapa id, then the Overture id, then the polygon', () => {
        const polygon = SHOWCASE_REQUEST.polygon!;

        expect(
            roofTargetFromRequest({
                emapa_building_id: 7,
                building_id: 'ovt-1',
                polygon,
            }),
        ).toMatchObject({ source: 'emapa', emapaId: 7 });
        expect(
            roofTargetFromRequest({
                emapa_building_id: null,
                building_id: 'ovt-1',
                polygon,
            }),
        ).toMatchObject({ source: 'overture', buildingId: 'ovt-1', polygon });
        expect(
            roofTargetFromRequest({
                emapa_building_id: null,
                building_id: null,
                polygon,
            }),
        ).toMatchObject({
            source: 'drawn',
            buildingId: null,
            emapaId: null,
            polygon,
            outline: polygon.coordinates[0],
        });
        expect(
            roofTargetFromRequest({
                emapa_building_id: null,
                building_id: null,
                polygon: null,
            }),
        ).toBeNull();
        expect(roofTargetFromRequest({})).toBeNull();
    });
});

describe('sameRoof', () => {
    const drawn = (polygon: GeoJSON.Polygon | null): RoofTarget => ({
        ...showcaseTarget(),
        source: 'drawn',
        emapaId: null,
        buildingId: null,
        polygon,
    });

    it('matches two roofs with the same eMapa id', () => {
        expect(sameRoof(showcaseTarget(), showcaseTarget())).toBe(true);
        expect(
            sameRoof(showcaseTarget(), {
                ...showcaseTarget(),
                polygon: OTHER_POLYGON,
            }),
        ).toBe(true);
        expect(
            sameRoof(showcaseTarget(), { ...showcaseTarget(), emapaId: 1 }),
        ).toBe(false);
    });

    it('matches the same Overture id even when the polygons differ', () => {
        expect(
            sameRoof(overtureTarget(), {
                ...overtureTarget(),
                polygon: OTHER_POLYGON,
            }),
        ).toBe(true);
        expect(
            sameRoof(overtureTarget(), { ...overtureTarget(), polygon: null }),
        ).toBe(true);
        expect(
            sameRoof(overtureTarget(), {
                ...overtureTarget(),
                buildingId: 'ovt-other',
            }),
        ).toBe(false);
    });

    it('compares two roofs without ids by their polygon', () => {
        const polygon = SHOWCASE_REQUEST.polygon!;

        expect(sameRoof(drawn(polygon), drawn(structuredClone(polygon)))).toBe(
            true,
        );
        expect(sameRoof(drawn(polygon), drawn(OTHER_POLYGON))).toBe(false);
    });

    it('never matches on two missing ids or two missing polygons', () => {
        expect(sameRoof(drawn(null), drawn(null))).toBe(false);
        expect(sameRoof(drawn(null), drawn(OTHER_POLYGON))).toBe(false);
    });

    it('tells an eMapa and an Overture building with one outline apart', () => {
        // Both examples carry the same outline.
        expect(overtureTarget().polygon).toEqual(showcaseTarget().polygon);
        expect(sameRoof(overtureTarget(), showcaseTarget())).toBe(false);
        expect(
            sameRoof(showcaseTarget(), drawn(showcaseTarget().polygon)),
        ).toBe(false);
    });

    it('matches nothing with a missing roof', () => {
        expect(sameRoof(null, null)).toBe(false);
        expect(sameRoof(showcaseTarget(), null)).toBe(false);
        expect(sameRoof(null, showcaseTarget())).toBe(false);
    });
});

describe('resolveRoofTarget', () => {
    it('lets the roof of the draft win over another building on the map', () => {
        const other = roofTargetFromMap(
            { kind: 'building', building: overtureBuilding },
            10,
        )!;

        expect(
            resolveRoofTarget({
                map: other,
                session: null,
                draft: SHOWCASE_REQUEST,
            }),
        ).toMatchObject({ source: 'emapa', emapaId: 173393, aspectDeg: null });
        expect(
            resolveRoofTarget({
                map: other,
                session: showcaseTarget(),
                draft: SHOWCASE_REQUEST,
            }),
        ).toEqual(showcaseTarget());
        expect(
            resolveRoofTarget({
                map: showcaseTarget(),
                session: null,
                draft: { ...SHOWCASE_REQUEST, aspect_deg: 70 },
            }),
        ).toMatchObject({ areaM2: 159.93, aspectDeg: 70 });

        const rotated = { ...showcaseTarget(), aspectDeg: 70 };

        expect(
            resolveRoofTarget({
                map: null,
                session: rotated,
                draft: SHOWCASE_REQUEST,
            }),
        ).toMatchObject({ aspectDeg: null });
        expect(
            resolveRoofTarget({
                map: null,
                session: rotated,
                draft: { roof_type: 'gable' },
            }),
        ).toBe(rotated);
        expect(
            resolveRoofTarget({
                map: other,
                session: showcaseTarget(),
                draft: {},
            }),
        ).toBe(other);
    });

    it('prefers the map over the session for the roof of the draft', () => {
        const onMap = { ...showcaseTarget(), aspectDeg: 20 };
        const inSession = { ...showcaseTarget(), aspectDeg: 40 };

        expect(
            resolveRoofTarget({
                map: onMap,
                session: inSession,
                draft: { emapa_building_id: 173393 },
            }),
        ).toBe(onMap);
    });

    it('keeps the side of the roof when the draft says nothing about it', () => {
        const rotated = { ...showcaseTarget(), aspectDeg: 70 };

        expect(
            resolveRoofTarget({
                map: null,
                session: rotated,
                draft: {
                    emapa_building_id: 173393,
                    polygon: SHOWCASE_REQUEST.polygon,
                    roof_type: 'gable',
                },
            }),
        ).toBe(rotated);
    });

    it('rebuilds the roof from the draft alone, with its side', () => {
        expect(
            resolveRoofTarget({
                map: null,
                session: null,
                draft: { ...SHOWCASE_REQUEST, aspect_deg: -45 },
            }),
        ).toEqual(
            roofTargetFromRequest({ ...SHOWCASE_REQUEST, aspect_deg: -45 }),
        );
    });

    it('has no roof without a map, a session and a draft', () => {
        expect(
            resolveRoofTarget({ map: null, session: null, draft: {} }),
        ).toBeNull();
    });

    it('matches an Overture draft to the building on the map', () => {
        const onMap = overtureTarget(10);

        expect(
            resolveRoofTarget({
                map: onMap,
                session: showcaseTarget(),
                draft: {
                    building_id: 'ovt-showcase',
                    emapa_building_id: null,
                    polygon: overtureBuilding.geometry,
                    aspect_deg: 10,
                },
            }),
        ).toBe(onMap);
    });
});

describe('suggestRoofType', () => {
    it.each([
        ['flat', 'flat'],
        ['gabled', 'gable'],
        ['skillion', 'mono'],
        ['hipped', null],
        [null, null],
    ])('suggests Overture %s → %s', (shape, type) => {
        expect(
            suggestRoofType({
                ...showcaseTarget(),
                source: 'overture',
                roofShape: shape,
            }),
        ).toBe(type);
    });

    it('suggests a gable roof for eMapa code g only', () => {
        expect(suggestRoofType(showcaseTarget())).toBe('gable');
        expect(
            suggestRoofType({ ...showcaseTarget(), roofCode: null }),
        ).toBeNull();
        expect(
            suggestRoofType({ ...showcaseTarget(), source: 'drawn' }),
        ).toBeNull();
    });

    it('reads each source only through its own field', () => {
        expect(
            suggestRoofType({ ...showcaseTarget(), roofCode: 'x' }),
        ).toBeNull();
        expect(
            suggestRoofType({
                ...showcaseTarget(),
                roofCode: null,
                roofShape: 'flat',
            }),
        ).toBeNull();
        expect(
            suggestRoofType({
                ...showcaseTarget(),
                source: 'overture',
                roofShape: null,
            }),
        ).toBeNull();
    });

    it.each(['constructor', 'toString', '__proto__'])(
        'does not take %s for a roof shape',
        (name) => {
            expect(
                suggestRoofType({
                    ...showcaseTarget(),
                    source: 'overture',
                    roofShape: name,
                }),
            ).toBeNull();
            expect(
                suggestRoofType({ ...showcaseTarget(), roofCode: name }),
            ).toBeNull();
        },
    );
});

describe('suggestBuildingType', () => {
    it('suggests an apartment building from the Overture class or 3 floors', () => {
        expect(suggestBuildingType({ ...showcaseTarget(), numFloors: 3 })).toBe(
            'apartment_building',
        );
        expect(
            suggestBuildingType({
                ...showcaseTarget(),
                numFloors: 1,
                buildingClass: 'apartments',
            }),
        ).toBe('apartment_building');
        expect(
            suggestBuildingType({
                ...showcaseTarget(),
                numFloors: 2,
                buildingClass: 'house',
            }),
        ).toBe('house');
        expect(
            suggestBuildingType({
                ...showcaseTarget(),
                numFloors: null,
                buildingClass: null,
            }),
        ).toBe('house');
    });

    it('suggests an apartment building for the Overture example', () => {
        expect(suggestBuildingType(overtureTarget())).toBe(
            'apartment_building',
        );
        expect(suggestBuildingType(showcaseTarget())).toBe('house');
    });
});
