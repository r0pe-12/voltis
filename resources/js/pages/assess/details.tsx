import { Head, Link, router } from '@inertiajs/react';
import { ArrowRight, LoaderCircle, MapPin } from 'lucide-react';
import { useEffect, useReducer, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { AssessAlert } from '@/features/assess/components/assess-alert';
import { AssessStepper } from '@/features/assess/components/assess-stepper';
import { AdvancedFields } from '@/features/assess/components/details/advanced-fields';
import { CalculatingView } from '@/features/assess/components/details/calculating-view';
import { ConnectionFields } from '@/features/assess/components/details/connection-fields';
import { ConsumptionField } from '@/features/assess/components/details/consumption-field';
import { firstErrorFieldId } from '@/features/assess/components/details/field-ids';
import { SectionCard } from '@/features/assess/components/details/form-parts';
import { HouseholdFields } from '@/features/assess/components/details/household-fields';
import { RoofSummary } from '@/features/assess/components/details/roof-summary';
import { RoofTypePicker } from '@/features/assess/components/details/roof-type-picker';
import { TiltPicker } from '@/features/assess/components/details/tilt-picker';
import { copy } from '@/features/assess/copy';
import {
    detailsFormReducer,
    emptyDetailsForm,
    formFromRequest,
    toAssessRequest,
    toDraft,
    validateDetailsForm,
} from '@/features/assess/lib/details-form';
import type {
    DetailsErrors,
    DetailsForm,
} from '@/features/assess/lib/details-form';
import { parseLocaleNumber } from '@/features/assess/lib/numbers';
import { billBlock, useParameters } from '@/features/assess/lib/parameters';
import {
    resolveRoofTarget,
    roofTargetFromMap,
    sameRoof,
} from '@/features/assess/lib/roof-target';
import type { RoofTarget } from '@/features/assess/lib/roof-target';
import {
    calculatingSubtitle,
    detailsSubtitle,
} from '@/features/assess/lib/roof-subtitle';
import {
    loadDetailsSession,
    saveDetailsSession,
} from '@/features/assess/lib/session';
import { roofSources } from '@/features/assess/lib/sources';
import {
    submitAssessment,
    toAssessFailure,
} from '@/features/assess/lib/submit';
import type { AssessFailure } from '@/features/assess/lib/submit';
import { useCalculatingSteps } from '@/features/assess/lib/use-calculating-steps';
import { map } from '@/routes';
import { result as assessResult } from '@/routes/assess';
import { useAssessmentStore } from '@/stores/assessment';
import { useMapStore } from '@/stores/map';
import type { AssessRequest } from '@/types/contracts';

const FORM_ID = 'assess-details';

/** The field of a 422 that belongs under the consumption field. */
const CONSUMPTION_FIELD = 'consumption.value';

type Phase = 'form' | 'calculating' | 'finished';

type Start = { target: RoofTarget | null; form: DetailsForm };

/**
 * The roof and the form the page opens with. The roof of the draft wins
 * over another building on the map; a form saved for the same roof is
 * kept and the draft is written over it, while a form saved for another
 * roof keeps only the household data and takes the roof type of the draft.
 */
function startingPoint(defaultTiltSloped: number | null): Start {
    const { selection, aspectDeg } = useMapStore.getState();
    const { draft } = useAssessmentStore.getState();
    const session = loadDetailsSession();
    const target = resolveRoofTarget({
        map: roofTargetFromMap(selection, aspectDeg),
        session: session?.target ?? null,
        draft,
    });

    if (target === null) {
        return { target, form: emptyDetailsForm(null, defaultTiltSloped) };
    }

    const saved = session?.form ?? null;

    if (session === null || saved === null) {
        return {
            target,
            form: formFromRequest(
                draft,
                emptyDetailsForm(target, defaultTiltSloped),
            ),
        };
    }

    if (sameRoof(session.target, target)) {
        return { target, form: formFromRequest(draft, saved) };
    }

    return {
        target,
        form: detailsFormReducer(saved, {
            type: 'retarget',
            target,
            roofType: draft.roof_type ?? null,
            defaultTiltSloped,
        }),
    };
}

function EmptyState() {
    return (
        <div className="mx-auto w-full max-w-296 px-4 py-10 sm:px-8 sm:py-16">
            <section className="mx-auto flex max-w-xl flex-col items-start gap-3 rounded-xl border border-border bg-card p-6 sm:p-8">
                <span
                    aria-hidden
                    className="flex size-11 items-center justify-center rounded-full bg-sun-100 text-sun-700"
                >
                    <MapPin className="size-5" />
                </span>
                <h1 className="font-display text-2xl font-bold tracking-tight text-ink-950">
                    {copy.empty.title}
                </h1>
                <p className="text-sm text-ink-600">{copy.empty.text}</p>
                <Link
                    href={map.url()}
                    className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-md bg-sun-500 px-5 text-sm font-semibold text-ink-950 transition-colors duration-(--duration-fast) hover:bg-sun-400 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none motion-reduce:transition-none"
                >
                    {copy.empty.action}
                    <ArrowRight aria-hidden className="size-4" />
                </Link>
            </section>
        </div>
    );
}

export default function Details() {
    const parameters = useParameters();
    const { index } = parameters;
    const defaultTilt = index.values.default_tilt_sloped ?? null;
    const [start] = useState(() => startingPoint(defaultTilt));
    const { target } = start;
    const [form, dispatch] = useReducer(detailsFormReducer, start.form);
    const [phase, setPhase] = useState<Phase>('form');
    const [attempted, setAttempted] = useState(false);
    const [failure, setFailure] = useState<AssessFailure | null>(null);
    const [consumptionServerError, setConsumptionServerError] = useState<
        string | null
    >(null);
    const [focusRequest, setFocusRequest] = useState<{ id: string } | null>(
        null,
    );
    const inFlight = useRef(false);
    const lastRequest = useRef<AssessRequest | null>(null);
    const steps = useCalculatingSteps(phase !== 'form', phase === 'finished');

    useEffect(() => {
        if (parameters.status === 'ready') {
            dispatch({ type: 'defaults', defaultTiltSloped: defaultTilt });
        }
    }, [parameters.status, defaultTilt]);

    useEffect(() => {
        if (target === null) {
            return;
        }

        useAssessmentStore.getState().setDraft(toDraft(form, target));
        saveDetailsSession({ target, form });
    }, [form, target]);

    useEffect(() => {
        if (focusRequest !== null) {
            document.getElementById(focusRequest.id)?.focus();
        }
    }, [focusRequest]);

    if (target === null) {
        return (
            <>
                <Head title={copy.details.title} />
                <EmptyState />
            </>
        );
    }

    const errors: DetailsErrors = {
        ...(attempted ? validateDetailsForm(form) : {}),
        ...(consumptionServerError === null
            ? {}
            : { consumption: consumptionServerError }),
    };

    const send = (request: AssessRequest): void => {
        if (inFlight.current) {
            return;
        }

        inFlight.current = true;
        lastRequest.current = request;
        setFailure(null);
        setConsumptionServerError(null);
        setPhase('calculating');

        void submitAssessment(request).then(
            (result) => {
                setPhase('finished');
                router.visit(assessResult.url(result.id));
            },
            (error: unknown) => {
                inFlight.current = false;
                setPhase('form');

                const reason = toAssessFailure(error);
                const consumptionMessage =
                    reason.kind === 'invalid'
                        ? reason.fieldErrors[CONSUMPTION_FIELD]
                        : undefined;

                if (consumptionMessage === undefined) {
                    setFailure(reason);

                    return;
                }

                setConsumptionServerError(consumptionMessage);
                setFocusRequest({
                    id:
                        firstErrorFieldId(
                            { consumption: consumptionMessage },
                            form.consumptionKind,
                        ) ?? '',
                });
            },
        );
    };

    const handleSubmit = (event: FormEvent<HTMLFormElement>): void => {
        event.preventDefault();

        if (inFlight.current) {
            return;
        }

        setAttempted(true);

        const firstError = firstErrorFieldId(
            validateDetailsForm(form),
            form.consumptionKind,
        );

        if (firstError !== null) {
            setFocusRequest({ id: firstError });

            return;
        }

        send(toAssessRequest(form, target));
    };

    const retry = (): void => {
        if (lastRequest.current !== null) {
            send(lastRequest.current);
        }
    };

    /** A change of the consumption clears the server's message about it. */
    const changeConsumption = (change: () => void): void => {
        setConsumptionServerError(null);
        change();
    };

    const roofType = form.roofType;
    const failureText = failure === null ? null : copy.failure[failure.kind];
    const busy = phase !== 'form';

    return (
        <>
            <Head title={copy.details.title} />
            <div className="mx-auto flex w-full max-w-296 flex-col px-4 pt-3 pb-12 sm:px-8 sm:pt-8 sm:pb-20">
                <AssessStepper current={busy ? 3 : 2} />
                {!busy && (
                    <header className="mt-4 sm:mt-5">
                        <h1 className="font-display text-2xl font-bold tracking-tighter text-ink-950 sm:text-3xl">
                            {copy.details.title}
                        </h1>
                        <p className="mt-2 text-sm text-ink-600 sm:text-base">
                            {detailsSubtitle(target, roofType)}
                        </p>
                    </header>
                )}
                {!busy && failure !== null && failureText !== null && (
                    <div className="mt-6">
                        <AssessAlert
                            tone="error"
                            title={failureText.title}
                            action={{
                                label: copy.failure.retry,
                                onClick: retry,
                            }}
                        >
                            {failureText.text ?? failure.message}
                        </AssessAlert>
                    </div>
                )}
                <div className="mt-5 grid items-start gap-4 sm:mt-6 sm:gap-5 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-8">
                    {busy ? (
                        <CalculatingView
                            subtitle={calculatingSubtitle(target, roofType)}
                            steps={steps}
                        />
                    ) : (
                        <form
                            id={FORM_ID}
                            noValidate
                            onSubmit={handleSubmit}
                            className="flex min-w-0 flex-col gap-4 sm:gap-5"
                        >
                            <SectionCard className="gap-7">
                                <RoofTypePicker
                                    value={roofType}
                                    error={errors.roofType}
                                    onChange={(value) =>
                                        dispatch({
                                            type: 'roofType',
                                            value,
                                            defaultTiltSloped: defaultTilt,
                                        })
                                    }
                                />
                                <TiltPicker
                                    roofType={roofType}
                                    value={form.tiltDeg}
                                    touched={form.tiltTouched}
                                    onChange={(value) =>
                                        dispatch({ type: 'tilt', value })
                                    }
                                    onReset={() =>
                                        dispatch({
                                            type: 'resetTilt',
                                            defaultTiltSloped: defaultTilt,
                                        })
                                    }
                                />
                            </SectionCard>
                            <SectionCard>
                                <ConsumptionField
                                    kind={form.consumptionKind}
                                    text={form.consumptionText}
                                    monthlyTexts={form.monthlyTexts}
                                    error={errors.consumption}
                                    billBlock={
                                        parameters.status === 'ready'
                                            ? billBlock(
                                                  index,
                                                  parseLocaleNumber(
                                                      form.connectionText,
                                                  ),
                                              )
                                            : null
                                    }
                                    onKind={(value) =>
                                        changeConsumption(() =>
                                            dispatch({
                                                type: 'consumptionKind',
                                                value,
                                            }),
                                        )
                                    }
                                    onText={(value) =>
                                        changeConsumption(() =>
                                            dispatch({
                                                type: 'consumptionText',
                                                value,
                                            }),
                                        )
                                    }
                                    onMonth={(month, value) =>
                                        changeConsumption(() =>
                                            dispatch({
                                                type: 'monthText',
                                                index: month,
                                                value,
                                            }),
                                        )
                                    }
                                />
                            </SectionCard>
                            <SectionCard>
                                <ConnectionFields
                                    connectionText={form.connectionText}
                                    phases={form.phases}
                                    errors={errors}
                                    onConnection={(value) =>
                                        dispatch({
                                            type: 'connectionText',
                                            value,
                                        })
                                    }
                                    onPhases={(value) =>
                                        dispatch({ type: 'phases', value })
                                    }
                                />
                            </SectionCard>
                            <SectionCard>
                                <HouseholdFields
                                    hasDiscount={form.hasDiscount}
                                    buildingType={form.buildingType}
                                    sources={roofSources(target, index)}
                                    onDiscount={(value) =>
                                        dispatch({ type: 'discount', value })
                                    }
                                    onBuildingType={(value) =>
                                        dispatch({
                                            type: 'buildingType',
                                            value,
                                        })
                                    }
                                />
                            </SectionCard>
                            <AdvancedFields
                                texts={form.overrideTexts}
                                errors={errors}
                                index={index}
                                onChange={(key, value) =>
                                    dispatch({
                                        type: 'overrideText',
                                        key,
                                        value,
                                    })
                                }
                            />
                        </form>
                    )}
                    <aside className="flex flex-col gap-4 lg:sticky lg:top-6">
                        <RoofSummary
                            target={target}
                            roofType={roofType}
                            index={index}
                        />
                        <Button
                            type="submit"
                            form={FORM_ID}
                            disabled={busy}
                            aria-busy={busy || undefined}
                            className="h-13 w-full gap-2 rounded-md bg-sun-500 text-base font-semibold text-ink-950 hover:bg-sun-400 disabled:opacity-70"
                        >
                            {copy.cta.submit}
                            {busy ? (
                                <LoaderCircle
                                    aria-hidden
                                    className="size-4 motion-safe:animate-spin"
                                />
                            ) : (
                                <ArrowRight aria-hidden className="size-4" />
                            )}
                        </Button>
                        <p className="text-xs text-ink-600">{copy.cta.note}</p>
                    </aside>
                </div>
            </div>
        </>
    );
}
