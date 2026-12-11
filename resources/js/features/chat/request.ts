import { toAssessDraft } from '@/features/map/roof-candidate';
import type { AssessRequest } from '@/types/contracts';
import { nextPhase } from './machine';
import { candidateOf } from './roof';
import type { ChatContext } from './types';

/**
 * The `POST /api/assess` request of a finished conversation. The roof side
 * comes only from `context.aspectDeg` (what the user confirmed or turned),
 * never from the map store at the moment of sending; the tilt is never asked.
 */
export function buildAssessRequest(context: ChatContext): AssessRequest {
    const {
        roof,
        roofType,
        aspectDeg,
        consumptionKind,
        connectionKw,
        phases,
        hasDiscount,
        buildingType,
    } = context;

    if (
        nextPhase(context) !== 'assessing' ||
        roof === null ||
        roofType === null ||
        consumptionKind === null ||
        connectionKw === null ||
        phases === null ||
        hasDiscount === null ||
        buildingType === null
    ) {
        throw new Error('Chat context is incomplete');
    }

    const draft = toAssessDraft(
        candidateOf(roof.selection),
        roofType,
        aspectDeg,
    );

    return {
        building_id: draft.building_id ?? null,
        emapa_building_id: draft.emapa_building_id ?? null,
        polygon: draft.polygon ?? null,
        roof_type: roofType,
        tilt_deg: null,
        aspect_deg: roofType === 'flat' ? null : aspectDeg,
        consumption: {
            kind: consumptionKind,
            value: context.consumptionValue,
            values: context.consumptionValues,
        },
        connection_kw: connectionKw,
        phases,
        has_discount: hasDiscount,
        building_type: buildingType,
        overrides: {
            kwp: null,
            price_per_kwp: null,
            usable_factor: null,
            panel_wp_per_m2: null,
        },
    };
}
