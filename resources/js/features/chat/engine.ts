/**
 * Runs the conversation: reads the snapshot from `useChatStore`, reduces
 * an event, writes the snapshot back and carries out the effects on the
 * map, the assessment draft, the network and the page.
 */

import { AssessFailure } from '@/features/assess';
import { toAssessDraft } from '@/features/map/roof-candidate';
import { ApiError } from '@/lib/api';
import { map, pack } from '@/routes';
import { result as assessResult } from '@/routes/assess';
import { useAssessmentStore } from '@/stores/assessment';
import { useChatStore } from '@/stores/chat';
import { useMapStore } from '@/stores/map';
import type { AssessRequest } from '@/types/contracts';
import { realDeps } from './deps';
import type { ChatDeps } from './deps';
import { reduce } from './machine';
import { buildAssessRequest } from './request';
import { candidateOf } from './roof';
import { readSnapshot, writeSnapshot } from './transcript';
import type { ChatContext, ChatEffect, ChatEvent, ChatSurface } from './types';

export type ChatEngine = {
    dispatch(event: ChatEvent): void;
    open(surface: ChatSurface): void;
};

function statusOf(error: unknown): number | null {
    return error instanceof ApiError ? error.status : null;
}

export function createChatEngine(deps: ChatDeps): ChatEngine {
    /** Requests in flight; they outlive an Inertia visit, not a reload. */
    const running = new Set<number>();

    function track<T>(id: number, promise: Promise<T>): Promise<T> {
        running.add(id);

        return promise.finally(() => running.delete(id));
    }

    function currentSurface(): ChatSurface {
        const surface = useChatStore.getState().context.surface;

        return surface === 'hero' ? 'hero' : 'sidebar';
    }

    function dispatch(event: ChatEvent): void {
        const before = readSnapshot(
            useChatStore.getState(),
            event.type === 'open' ? event.surface : currentSurface(),
        );
        const { snapshot, effects } = reduce(before, event);

        if (snapshot !== before) {
            writeSnapshot(snapshot);
        }

        for (const effect of effects) {
            run(effect, snapshot.context);
        }
    }

    function run(effect: ChatEffect, context: ChatContext): void {
        const mapStore = useMapStore.getState();

        switch (effect.type) {
            case 'geocode':
                void track(effect.id, deps.searchPlaces(effect.query)).then(
                    (candidates) =>
                        dispatch({
                            type: 'geocoded',
                            id: effect.id,
                            candidates,
                        }),
                    (error: unknown) =>
                        dispatch({
                            type: 'geocode_failed',
                            id: effect.id,
                            status: statusOf(error),
                        }),
                );

                return;
            case 'fetch_building':
                void track(
                    effect.id,
                    deps.fetchBuildingAt(effect.lat, effect.lng),
                ).then(
                    (building) =>
                        dispatch({
                            type: 'building_found',
                            id: effect.id,
                            building,
                        }),
                    (error: unknown) =>
                        dispatch(
                            statusOf(error) === 404
                                ? { type: 'building_missing', id: effect.id }
                                : {
                                      type: 'building_failed',
                                      id: effect.id,
                                      status: statusOf(error),
                                  },
                        ),
                );

                return;
            case 'fly_to':
                mapStore.flyTo(effect.lng, effect.lat);

                return;
            case 'select_roof':
                mapStore.select(effect.building);
                // M13: the side of the old building never moves to the new one.
                useMapStore.getState().setAspect(null);
                useMapStore.getState().highlight(effect.highlightId);

                return;
            case 'restore_map':
                if (effect.selection.kind === 'building') {
                    mapStore.select(effect.selection.building);
                } else {
                    mapStore.finishDrawing(effect.selection.polygon);
                }

                useMapStore.getState().setAspect(effect.aspectDeg);

                return;
            case 'set_aspect':
                mapStore.setAspect(effect.deg);

                return;
            case 'set_draft': {
                const assessment = useAssessmentStore.getState();

                // `undefined` clears the type of the old roof in the shallow merge (N5).
                assessment.setDraft(
                    context.roof === null
                        ? { roof_type: undefined }
                        : {
                              ...toAssessDraft(
                                  candidateOf(context.roof.selection),
                                  effect.roofType,
                                  context.aspectDeg,
                              ),
                              roof_type: effect.roofType ?? undefined,
                          },
                );

                return;
            }
            case 'start_drawing':
                mapStore.startDrawing();

                return;
            case 'load_parameters':
                void track(
                    effect.id,
                    deps.loadTariffsPending(effect.connectionKw),
                ).then(
                    (tariffsPending) =>
                        dispatch({
                            type: 'parameters',
                            id: effect.id,
                            tariffsPending,
                        }),
                    () =>
                        dispatch({
                            type: 'parameters',
                            id: effect.id,
                            tariffsPending: true,
                        }),
                );

                return;
            case 'assess': {
                let request: AssessRequest;

                try {
                    request = buildAssessRequest(context);
                } catch (error) {
                    dispatch({
                        type: 'assess_failed',
                        id: effect.id,
                        kind: 'failed',
                        message: error instanceof Error ? error.message : '',
                    });

                    return;
                }

                useAssessmentStore.getState().setDraft(request);
                void track(effect.id, deps.submitAssessment(request)).then(
                    (result) =>
                        dispatch({ type: 'assessed', id: effect.id, result }),
                    (error: unknown) =>
                        dispatch({
                            type: 'assess_failed',
                            id: effect.id,
                            kind:
                                error instanceof AssessFailure
                                    ? error.kind
                                    : 'failed',
                            message:
                                error instanceof Error ? error.message : '',
                        }),
                );

                return;
            }
            case 'visit':
                if (effect.to === 'map') {
                    deps.visit(map.url());
                } else if (context.assessmentId !== null) {
                    deps.visit(
                        effect.to === 'result'
                            ? assessResult.url(context.assessmentId)
                            : pack.url(context.assessmentId),
                    );
                }

                return;
            case 'set_open':
                if (!effect.phoneOnly || deps.isPhone()) {
                    useChatStore.getState().setOpen(effect.open);
                }

                return;
        }
    }

    function open(surface: ChatSurface): void {
        dispatch({
            type: 'open',
            surface,
            mapSelection:
                surface === 'sidebar' ? useMapStore.getState().selection : null,
        });

        const { pending } = readSnapshot(
            useChatStore.getState(),
            surface,
        ).context;

        // A reload lost the promise: ask again, once.
        if (pending !== null && !running.has(pending.id)) {
            dispatch({ type: 'resume' });
        }
    }

    return { dispatch, open };
}

export const chatEngine = createChatEngine(realDeps);
