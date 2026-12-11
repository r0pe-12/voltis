/**
 * The roof the assess flow works on: picked on the map (an eMapa or an
 * Overture building, or a drawn polygon) or rebuilt from a saved request.
 */

import type * as GeoJSON from 'geojson';
import type { MapState } from '@/stores/map';
import type {
    AssessRequest,
    BuildingAtResponse,
    SourceInfo,
} from '@/types/contracts';

export type RoofType = 'flat' | 'mono' | 'gable';

export type BuildingType = 'house' | 'apartment_building' | 'other';

export type RoofTarget = {
    source: 'emapa' | 'overture' | 'drawn';
    buildingId: string | null;
    emapaId: number | null;
    polygon: GeoJSON.Polygon | null;
    /** The first ring of the polygon, as `[lng, lat]` points. */
    outline: [number, number][] | null;
    /**
     * Only a side the user explicitly turned or confirmed on the map
     * (source `user`); null = the server computes it.
     */
    aspectDeg: number | null;
    areaM2: number | null;
    areaSrc: string | null;
    numFloors: number | null;
    buildingClass: string | null;
    roofShape: string | null;
    roofCode: string | null;
    parcel: {
        parcelNo: string;
        cadastralMunicipality: string;
        municipality: string;
    } | null;
    sources: Record<string, SourceInfo>;
};

export type MapSelection = MapState['selection'];

/** A word of Roman numeral letters only, such as the `III` of a K.O. */
const ROMAN_NUMERAL = /^[IVXLC]+$/;

/** A word of a place name: text between spaces and hyphens. */
const PLACE_NAME_WORD = /[^\s-]+/g;

const NAME_LOCALE = 'sr-Latn-ME';

const EMAPA_ROOF_CODES: ReadonlyMap<string, RoofType> = new Map([
    ['g', 'gable'],
]);

const OVERTURE_ROOF_SHAPES: ReadonlyMap<string, RoofType> = new Map([
    ['flat', 'flat'],
    ['gabled', 'gable'],
    ['skillion', 'mono'],
]);

const APARTMENTS_CLASS = 'apartments';

/** From this many floors up a building is taken for an apartment building. */
const APARTMENT_BUILDING_FLOORS = 3;

/**
 * eMapa writes place names in capitals: `PODGORICA III` → `Podgorica III`,
 * `HERCEG-NOVI` → `Herceg-Novi`. Roman numerals stay as they are, and so does
 * text that is not all capitals.
 */
export function formatPlaceName(text: string): string {
    const allCapitals =
        text === text.toLocaleUpperCase(NAME_LOCALE) &&
        text !== text.toLocaleLowerCase(NAME_LOCALE);

    if (!allCapitals) {
        return text;
    }

    return text.replace(PLACE_NAME_WORD, (word) =>
        ROMAN_NUMERAL.test(word)
            ? word
            : word.charAt(0) + word.slice(1).toLocaleLowerCase(NAME_LOCALE),
    );
}

function outlineOf(polygon: GeoJSON.Polygon | null): [number, number][] | null {
    const ring = polygon?.coordinates[0];

    if (ring === undefined) {
        return null;
    }

    return ring.map(([lng, lat]) => [lng, lat]);
}

/** A roof of which only the polygon and the side are known. */
function bareTarget(
    source: RoofTarget['source'],
    polygon: GeoJSON.Polygon | null,
    aspectDeg: number | null,
): RoofTarget {
    return {
        source,
        buildingId: null,
        emapaId: null,
        polygon,
        outline: outlineOf(polygon),
        aspectDeg,
        areaM2: null,
        areaSrc: null,
        numFloors: null,
        buildingClass: null,
        roofShape: null,
        roofCode: null,
        parcel: null,
        sources: {},
    };
}

function buildingTarget(
    building: BuildingAtResponse,
    aspectDeg: number | null,
): RoofTarget {
    const { parcel } = building;
    const isEmapa = building.source === 'emapa';

    return {
        ...bareTarget(building.source, building.geometry, aspectDeg),
        buildingId: isEmapa ? null : building.building_id,
        emapaId: isEmapa ? building.emapa_id : null,
        areaM2: building.area_m2?.value ?? null,
        areaSrc: building.area_m2?.src ?? null,
        numFloors: building.num_floors?.value ?? null,
        buildingClass: building.building_class,
        roofShape: building.roof_shape,
        roofCode: building.roof_code,
        parcel:
            parcel === null
                ? null
                : {
                      parcelNo: parcel.parcel_no,
                      cadastralMunicipality: formatPlaceName(
                          parcel.cadastral_municipality,
                      ),
                      municipality: formatPlaceName(parcel.municipality),
                  },
        sources: building.sources,
    };
}

/**
 * The roof selected on the map; `aspectDeg` is `useMapStore.aspectDeg`.
 * A building carries its id together with the polygon of the selected part.
 */
export function roofTargetFromMap(
    selection: MapSelection,
    aspectDeg: number | null,
): RoofTarget | null {
    if (selection === null) {
        return null;
    }

    if (selection.kind === 'drawn') {
        return bareTarget('drawn', selection.polygon, aspectDeg);
    }

    return buildingTarget(selection.building, aspectDeg);
}

/**
 * The roof of a draft or of the inputs of an assessment, when neither the
 * map nor the session knows it: only its ids, polygon and side.
 */
export function roofTargetFromRequest(
    request: Partial<AssessRequest>,
): RoofTarget | null {
    const emapaId = request.emapa_building_id ?? null;
    const buildingId = request.building_id ?? null;
    const polygon = request.polygon ?? null;
    const aspectDeg = request.aspect_deg ?? null;

    if (emapaId !== null) {
        return { ...bareTarget('emapa', polygon, aspectDeg), emapaId };
    }

    if (buildingId !== null) {
        return { ...bareTarget('overture', polygon, aspectDeg), buildingId };
    }

    if (polygon !== null) {
        return bareTarget('drawn', polygon, aspectDeg);
    }

    return null;
}

/**
 * Whether two targets are the same roof: the same eMapa id or the same
 * Overture id, and for two roofs without any id the same polygon. A missing
 * id or a missing polygon never matches.
 */
export function sameRoof(a: RoofTarget | null, b: RoofTarget | null): boolean {
    if (a === null || b === null) {
        return false;
    }

    if (a.emapaId !== null && a.emapaId === b.emapaId) {
        return true;
    }

    if (a.buildingId !== null && a.buildingId === b.buildingId) {
        return true;
    }

    const hasId = (target: RoofTarget): boolean =>
        target.emapaId !== null || target.buildingId !== null;

    if (hasId(a) || hasId(b) || a.polygon === null || b.polygon === null) {
        return false;
    }

    return JSON.stringify(a.polygon) === JSON.stringify(b.polygon);
}

/**
 * The roof Detalji krova works on. The roof of the draft wins over another
 * building on the map (back from "Izmijeni podatke" of an older assessment);
 * what the map or the session knows about that same roof is kept. A draft
 * that names a side (`aspect_deg`, also null) decides the side.
 */
export function resolveRoofTarget({
    map,
    session,
    draft,
}: {
    map: RoofTarget | null;
    session: RoofTarget | null;
    draft: Partial<AssessRequest>;
}): RoofTarget | null {
    const fromDraft = roofTargetFromRequest(draft);

    if (fromDraft === null) {
        return map ?? session;
    }

    const base =
        [map, session].find((known) => sameRoof(known, fromDraft)) ?? fromDraft;

    if (draft.aspect_deg === undefined || draft.aspect_deg === base.aspectDeg) {
        return base;
    }

    return { ...base, aspectDeg: draft.aspect_deg };
}

/**
 * Only a suggestion, for a draft without `roof_type`: the user always
 * confirms the roof type. Each source is read through its own field.
 */
export function suggestRoofType(target: RoofTarget): RoofType | null {
    if (target.source === 'emapa') {
        return target.roofCode === null
            ? null
            : (EMAPA_ROOF_CODES.get(target.roofCode) ?? null);
    }

    if (target.source === 'overture') {
        return target.roofShape === null
            ? null
            : (OVERTURE_ROOF_SHAPES.get(target.roofShape) ?? null);
    }

    return null;
}

/** Only a suggestion (SPEC §7): the user confirms it in the form. */
export function suggestBuildingType(target: RoofTarget): BuildingType {
    const manyFloors =
        target.numFloors !== null &&
        target.numFloors >= APARTMENT_BUILDING_FLOORS;

    return target.buildingClass === APARTMENTS_CLASS || manyFloors
        ? 'apartment_building'
        : 'house';
}
