import { create } from 'zustand';
import type { AssessRequest, AssessResponse } from '@/types/contracts';

export type AssessmentState = {
    /** What the map, the chat and Detalji krova collected so far. */
    draft: Partial<AssessRequest>;
    result: AssessResponse | null;
    /** Shallow merge: a key in `patch` replaces the whole value. */
    setDraft(patch: Partial<AssessRequest>): void;
    setResult(result: AssessResponse | null): void;
    /** Clears both `draft` and `result`. */
    reset(): void;
};

export const useAssessmentStore = create<AssessmentState>()((set) => ({
    draft: {},
    result: null,
    setDraft: (patch) =>
        set((state) => ({ draft: { ...state.draft, ...patch } })),
    setResult: (result) => set({ result }),
    reset: () => set({ draft: {}, result: null }),
}));
