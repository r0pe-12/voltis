import type * as GeoJSON from 'geojson';
import type { MapState } from '@/stores/map';
import type {
    AssessRequest,
    BuildingAtResponse,
    SourceInfo,
    Sourced,
} from '@/types/contracts';
import type { RoofType } from './aspect';
import { polygonAreaM2 } from './geo';

export type MapSelection = NonNullable<MapState['selection']>;

/** The selected roof, whatever it came from: the one shape the map UI reads. */
export type RoofCandidate = {
    source: 'emapa' | 'overture' | 'drawn';
    polygon: GeoJSON.Polygon;
    areaM2: Sourced<number>;
    heightM: Sourced<number> | null;
    roofTypeHint: { type: RoofType; src: 'emapa' | 'overture' } | null;
    roofDirectionDeg: number | null;
    parcel: {
        parcelNo: string;
        cadastralMunicipality: string;
        municipality: string;
    } | null;
    /** Overture GERS id. */
    buildingId: string | null;
    emapaId: number | null;
    sources: Record<string, SourceInfo>;
};

const EMAPA_ROOF_CODES = new Map<string, RoofType>([['g', 'gable']]);

const OVERTURE_ROOF_SHAPES = new Map<string, RoofType>([
    ['flat', 'flat'],
    ['gabled', 'gable'],
    ['skillion', 'mono'],
]);

// L, C, D and M are left out: in a place name they far likelier spell a word.
const ROMAN_NUMERAL = /^[IVX]+$/;

// A hyphen ends a word as a space does: "PODGORICA-III".
const PLACE_NAME_WORD = /[^\s-]+/g;

function measuredArea(polygon: GeoJSON.Polygon): Sourced<number> {
    const area = polygonAreaM2(polygon);

    return {
        // A broken outline has no area; it must not show up as "NaN m²".
        value: Number.isFinite(area) && area > 0 ? area : 0,
        unit: 'm²',
        src: 'voltis',
    };
}

/** A value without a usable number is treated as missing. */
function usable(sourced: Sourced<number> | null): Sourced<number> | null {
    return Number.isFinite(sourced?.value) ? sourced : null;
}

function outlineKey(polygon: GeoJSON.Polygon): string {
    return JSON.stringify(polygon.coordinates);
}

/** Only a suggestion: the user always confirms the roof type (FR-3). */
export function roofTypeHint(
    source: 'emapa' | 'overture',
    roofCode: string | null,
    roofShape: string | null,
): RoofCandidate['roofTypeHint'] {
    const name = source === 'emapa' ? roofCode : roofShape;
    const known = source === 'emapa' ? EMAPA_ROOF_CODES : OVERTURE_ROOF_SHAPES;
    const type = name === null ? undefined : known.get(name);

    return type === undefined ? null : { type, src: source };
}

/** eMapa writes cadastral municipalities in capitals: "PODGORICA III". */
export function formatPlaceName(name: string): string {
    const allCapitals =
        name === name.toUpperCase() && name !== name.toLowerCase();

    if (!allCapitals) {
        return name;
    }

    return name.replace(PLACE_NAME_WORD, (word) =>
        ROMAN_NUMERAL.test(word)
            ? word
            : word.charAt(0) + word.slice(1).toLowerCase(),
    );
}

export function toRoofCandidate(building: BuildingAtResponse): RoofCandidate {
    const { parcel } = building;

    return {
        source: building.source,
        polygon: building.geometry,
        areaM2: usable(building.area_m2) ?? measuredArea(building.geometry),
        heightM: usable(building.height_m),
        roofTypeHint: roofTypeHint(
            building.source,
            building.roof_code,
            building.roof_shape,
        ),
        roofDirectionDeg: usable(building.roof_direction_deg)?.value ?? null,
        parcel: parcel
            ? {
                  parcelNo: parcel.parcel_no,
                  cadastralMunicipality: formatPlaceName(
                      parcel.cadastral_municipality,
                  ),
                  municipality: formatPlaceName(parcel.municipality),
              }
            : null,
        buildingId: building.building_id,
        emapaId: building.emapa_id,
        sources: building.sources ?? {},
    };
}

export function fromDrawnPolygon(polygon: GeoJSON.Polygon): RoofCandidate {
    return {
        source: 'drawn',
        polygon,
        areaM2: measuredArea(polygon),
        heightM: null,
        roofTypeHint: null,
        roofDirectionDeg: null,
        parcel: null,
        buildingId: null,
        emapaId: null,
        sources: {},
    };
}

export function candidateFromSelection(selection: MapSelection): RoofCandidate {
    return selection.kind === 'building'
        ? toRoofCandidate(selection.building)
        : fromDrawnPolygon(selection.polygon);
}

/**
 * Identity of the selected building or drawn outline. The parts of one
 * multi-part building share an id, so they share a key too.
 */
export function selectionKey(selection: MapSelection): string {
    if (selection.kind === 'drawn') {
        return `drawn:${outlineKey(selection.polygon)}`;
    }

    const { source, emapa_id, building_id, geometry } = selection.building;
    const id = source === 'emapa' ? emapa_id : building_id;

    // Without its id a building is still told apart by its outline.
    return `${source}:${id ?? outlineKey(geometry)}`;
}

/**
 * The part of the assessment request the map knows. The outline always goes
 * along, next to the id of the building it came from: one Overture id can
 * stand for several parts, and the outline says which one was chosen.
 * `userAspectDeg` is only the side the user turned or confirmed (M13): a side
 * computed in the browser never goes in, the server computes its own.
 */
export function toAssessDraft(
    candidate: RoofCandidate,
    roofType: RoofType | null,
    userAspectDeg: number | null,
): Partial<AssessRequest> {
    const aspectChosen =
        roofType !== 'flat' &&
        userAspectDeg !== null &&
        Number.isFinite(userAspectDeg);

    const draft: Partial<AssessRequest> = {
        building_id:
            candidate.source === 'overture' ? candidate.buildingId : null,
        emapa_building_id:
            candidate.source === 'emapa' ? candidate.emapaId : null,
        polygon: candidate.polygon,
        aspect_deg: aspectChosen ? userAspectDeg : null,
    };

    // No key at all, so a merge into the draft keeps the type already there.
    if (roofType !== null) {
        draft.roof_type = roofType;
    }

    return draft;
}

/**
 * Whether the draft was written for this roof (by the map or by the chat).
 * A building is matched by its id alone, so the draft of one part of a
 * multi-part building belongs to its other parts too; the outline decides
 * only where there is no id.
 */
export function draftMatches(
    draft: Partial<AssessRequest>,
    candidate: RoofCandidate,
): boolean {
    if (candidate.source === 'emapa' && candidate.emapaId !== null) {
        return draft.emapa_building_id === candidate.emapaId;
    }

    if (candidate.source === 'overture' && candidate.buildingId !== null) {
        return (
            draft.building_id === candidate.buildingId &&
            typeof draft.emapa_building_id !== 'number'
        );
    }

    return (
        draft.polygon !== null &&
        draft.polygon !== undefined &&
        outlineKey(draft.polygon) === outlineKey(candidate.polygon)
    );
}
