import { initialAspect } from '@/features/map/aspect';
import { candidateFromSelection } from '@/features/map/roof-candidate';
import type { RoofCandidate } from '@/features/map/roof-candidate';
import { mergeSources } from '@/features/map/sources';
import type { BuildingAtResponse } from '@/types/contracts';
import type { MapSelection, RoofCardData } from './types';

/** The map's view of a selected building or drawn outline. */
export function candidateOf(selection: MapSelection): RoofCandidate {
    return candidateFromSelection(selection);
}

/** The same building (id and outline) or the same drawn outline. */
export function sameSelection(
    a: MapSelection | null,
    b: MapSelection | null,
): boolean {
    if (a === null || b === null) {
        return false;
    }

    if (a.kind === 'drawn' || b.kind === 'drawn') {
        return (
            a.kind === 'drawn' &&
            b.kind === 'drawn' &&
            JSON.stringify(a.polygon) === JSON.stringify(b.polygon)
        );
    }

    return (
        (a.building.emapa_id ?? a.building.building_id) ===
            (b.building.emapa_id ?? b.building.building_id) &&
        JSON.stringify(a.building.geometry) ===
            JSON.stringify(b.building.geometry)
    );
}

/**
 * The side the arrow shows on a sloped roof before the user picks one (the
 * same for mono and gable). Shown and confirmed only, never written into
 * the map store on its own (M13).
 */
export function startAspect(candidate: RoofCandidate): number {
    return initialAspect(
        candidate.polygon,
        'gable',
        candidate.roofDirectionDeg,
    );
}

export function roofCardData(selection: MapSelection): RoofCardData {
    const candidate = candidateOf(selection);

    return {
        area: candidate.areaM2,
        aspect: { value: startAspect(candidate), unit: '°', src: 'voltis' },
        parcelNo: candidate.parcel?.parcelNo ?? null,
        sources: mergeSources(candidate.sources),
    };
}

export function highlightIdOf(building: BuildingAtResponse): string {
    return String(building.emapa_id ?? building.building_id);
}
