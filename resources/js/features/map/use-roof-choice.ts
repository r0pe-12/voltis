import { useAssessmentStore } from '@/stores/assessment';
import { useMapStore } from '@/stores/map';
import { initialAspect, normalizeAspect } from './aspect';
import type { RoofType } from './aspect';
import { draftMatches, toAssessDraft } from './roof-candidate';
import type { RoofCandidate } from './roof-candidate';

export type RoofChoice = {
    /** Chosen on the map or by the chat for this roof, else the suggestion. */
    roofType: RoofType | null;
    /** The side the arrow shows: the user's, else the computed one. */
    aspectDeg: number;
    aspectSrc: 'voltis' | 'user';
    chooseRoofType: (type: RoofType) => void;
    turn: (aspect: number) => void;
    resetAspect: () => void;
    /** Writes the roof into the assessment draft, once it has a roof type. */
    handOver: () => void;
};

/**
 * The one place that decides what goes into the assessment draft (M13): the
 * roof type lives in the draft, the side only when the user turned it. A side
 * computed here is only shown; the server computes its own.
 */
export function useRoofChoice(candidate: RoofCandidate | null): RoofChoice {
    const draft = useAssessmentStore((state) => state.draft);
    const userAspect = useMapStore((state) => state.aspectDeg);

    const draftType =
        candidate !== null && draftMatches(draft, candidate)
            ? (draft.roof_type ?? null)
            : null;
    const roofType = draftType ?? candidate?.roofTypeHint?.type ?? null;
    const aspectDeg =
        userAspect ??
        (candidate === null
            ? 0
            : initialAspect(
                  candidate.polygon,
                  roofType ?? 'gable',
                  candidate.roofDirectionDeg,
              ));

    return {
        roofType,
        aspectDeg,
        aspectSrc: userAspect === null ? 'voltis' : 'user',
        chooseRoofType: (type) => {
            if (candidate === null) {
                return;
            }

            useAssessmentStore
                .getState()
                .setDraft(
                    toAssessDraft(
                        candidate,
                        type,
                        useMapStore.getState().aspectDeg,
                    ),
                );
        },
        turn: (aspect) => {
            useMapStore.getState().setAspect(normalizeAspect(aspect));
        },
        resetAspect: () => {
            useMapStore.getState().setAspect(null);
        },
        handOver: () => {
            if (candidate === null || roofType === null) {
                return;
            }

            useAssessmentStore
                .getState()
                .setDraft(
                    toAssessDraft(
                        candidate,
                        roofType,
                        useMapStore.getState().aspectDeg,
                    ),
                );
        },
    };
}
