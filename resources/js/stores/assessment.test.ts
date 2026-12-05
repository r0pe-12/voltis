import { beforeEach, describe, expect, it } from 'vite-plus/test';
import assess from '@/fixtures/assess.json';
import type { AssessResponse } from '@/types/contracts';
import { useAssessmentStore } from './assessment';

const result = assess as unknown as AssessResponse;

beforeEach(() => {
    useAssessmentStore.getState().reset();
});

describe('useAssessmentStore', () => {
    it('starts with an empty draft and no result', () => {
        expect(useAssessmentStore.getState()).toMatchObject({
            draft: {},
            result: null,
        });
    });

    it('merges a draft patch shallowly', () => {
        useAssessmentStore.getState().setDraft({
            roof_type: 'gable',
            consumption: { kind: 'kwh_year', value: 5000, values: null },
        });
        useAssessmentStore.getState().setDraft({
            connection_kw: 11,
            consumption: { kind: 'bill_monthly_eur', value: 40, values: null },
        });

        expect(useAssessmentStore.getState().draft).toEqual({
            roof_type: 'gable',
            connection_kw: 11,
            consumption: { kind: 'bill_monthly_eur', value: 40, values: null },
        });
    });

    it('resets both the draft and the result', () => {
        useAssessmentStore.getState().setDraft({ phases: 3 });
        useAssessmentStore.getState().setResult(result);
        expect(useAssessmentStore.getState().result).toBe(result);

        useAssessmentStore.getState().reset();

        expect(useAssessmentStore.getState()).toMatchObject({
            draft: {},
            result: null,
        });
    });
});
