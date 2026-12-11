import { describe, expect, it } from 'vite-plus/test';
import { buildAssessRequest } from './request';
import { candidateOf, startAspect } from './roof';
import {
    EMAPA_BUILDING,
    OVERTURE_BUILDING,
    toPhase,
} from './test-support/fixtures';
import { SHOWCASE_REQUEST } from './test-support/showcase';

describe('buildAssessRequest', () => {
    it('builds the contract request for the showcase roof', () => {
        const start = startAspect(
            candidateOf({ kind: 'building', building: EMAPA_BUILDING }),
        );

        expect(buildAssessRequest(toPhase('assessing').context)).toEqual({
            ...SHOWCASE_REQUEST,
            aspect_deg: start,
        });
    });

    it('sends the side the user turned, and none for a flat roof', () => {
        const ctx = { ...toPhase('assessing').context, aspectDeg: 90 };

        expect(buildAssessRequest(ctx)).toMatchObject({
            aspect_deg: 90,
            tilt_deg: null,
        });
        expect(
            buildAssessRequest({ ...ctx, roofType: 'flat' }).aspect_deg,
        ).toBeNull();
    });

    // Orchestrator (t1g5): an Overture roof goes with its id and its outline.
    it('sends an Overture id with its outline', () => {
        const ctx = {
            ...toPhase('assessing').context,
            roofType: 'flat' as const,
            roof: {
                selection: {
                    kind: 'building' as const,
                    building: OVERTURE_BUILDING,
                },
                origin: 'map' as const,
            },
        };

        expect(buildAssessRequest(ctx)).toMatchObject({
            building_id: OVERTURE_BUILDING.building_id,
            emapa_building_id: null,
            polygon: OVERTURE_BUILDING.geometry,
            aspect_deg: null,
            roof_type: 'flat',
        });
    });

    it('refuses an incomplete conversation', () => {
        expect(() => buildAssessRequest(toPhase('phases').context)).toThrow(
            'Chat context is incomplete',
        );
        expect(() =>
            buildAssessRequest({
                ...toPhase('assessing').context,
                aspectDeg: null,
            }),
        ).toThrow('Chat context is incomplete');
    });
});
