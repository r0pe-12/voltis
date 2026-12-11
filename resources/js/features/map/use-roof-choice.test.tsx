import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vite-plus/test';
import emapaFixture from '@/fixtures/buildings-at.emapa.json';
import { useAssessmentStore } from '@/stores/assessment';
import { useMapStore } from '@/stores/map';
import type { BuildingAtResponse } from '@/types/contracts';
import { toRoofCandidate } from './roof-candidate';
import { useRoofChoice } from './use-roof-choice';

const emapa = emapaFixture as BuildingAtResponse;
const e = toRoofCandidate(emapa);

function renderChoice() {
    return renderHook(() => useRoofChoice(e));
}

function expectComputedSide(aspectDeg: number): void {
    expect(aspectDeg).toBeGreaterThanOrEqual(53);
    expect(aspectDeg).toBeLessThanOrEqual(55);
}

beforeEach(() => {
    useMapStore.setState({ selection: null, aspectDeg: null });
    useAssessmentStore.getState().reset();
});

describe('useRoofChoice', () => {
    it('computes the side until the user turns the arrow', () => {
        const { result } = renderChoice();

        expect(result.current.roofType).toBe('gable');
        expectComputedSide(result.current.aspectDeg);
        expect(result.current.aspectSrc).toBe('voltis');
        expect(useMapStore.getState().aspectDeg).toBeNull();
    });

    it('hands over no aspect when the user did not turn the arrow', () => {
        const { result } = renderChoice();

        act(() => result.current.handOver());

        expect(useAssessmentStore.getState().draft).toEqual({
            building_id: null,
            emapa_building_id: 173393,
            polygon: e.polygon,
            roof_type: 'gable',
            aspect_deg: null,
        });
    });

    it('hands over the turned aspect', () => {
        const { result } = renderChoice();

        act(() => result.current.turn(60));

        expect(useMapStore.getState().aspectDeg).toBe(60);
        expect(result.current.aspectSrc).toBe('user');

        act(() => result.current.handOver());
        expect(useAssessmentStore.getState().draft.aspect_deg).toBe(60);

        act(() => result.current.resetAspect());

        expect(useMapStore.getState().aspectDeg).toBeNull();
        expect(result.current.aspectSrc).toBe('voltis');
        expectComputedSide(result.current.aspectDeg);
    });

    it('keeps the other draft fields when handing over', () => {
        useAssessmentStore.getState().setDraft({ connection_kw: 11 });
        const { result } = renderChoice();

        act(() => result.current.handOver());

        expect(useAssessmentStore.getState().draft.connection_kw).toBe(11);
    });

    it('takes the roof type the chat wrote for the same roof', () => {
        useAssessmentStore
            .getState()
            .setDraft({ emapa_building_id: 173393, roof_type: 'mono' });
        const { result } = renderChoice();

        expect(result.current.roofType).toBe('mono');
    });

    it('ignores a draft written for another roof', () => {
        useAssessmentStore.getState().setDraft({
            building_id: 'ovt-x',
            emapa_building_id: null,
            roof_type: 'flat',
        });
        const { result } = renderChoice();

        expect(result.current.roofType).toBe('gable');
    });

    it('recomputes the shown side when the roof type changes', () => {
        const { result } = renderChoice();

        act(() => result.current.chooseRoofType('flat'));

        expect(result.current.roofType).toBe('flat');
        expect(result.current.aspectDeg).toBe(0);
        expect(useAssessmentStore.getState().draft.aspect_deg).toBeNull();
    });
});
