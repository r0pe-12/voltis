import { Head, Link, router, usePage } from '@inertiajs/react';
import { ArrowRight, SearchX } from 'lucide-react';
import { useRef, useState } from 'react';
import { AssessAlert } from '@/features/assess/components/assess-alert';
import { AssessStepper } from '@/features/assess/components/assess-stepper';
import { ResultSkeleton } from '@/features/assess/components/details/calculating-view';
import { AssessmentHeader } from '@/features/assess/components/result/assessment-header';
import { MonthlyChart } from '@/features/assess/components/result/monthly-chart';
import { NextSteps } from '@/features/assess/components/result/next-steps';
import { OrientationVariants } from '@/features/assess/components/result/orientation-variants';
import { RecommendationHero } from '@/features/assess/components/result/recommendation-hero';
import { RulesList } from '@/features/assess/components/result/rules-list';
import { StaleBanner } from '@/features/assess/components/result/stale-banner';
import { StatTiles } from '@/features/assess/components/result/stat-tiles';
import { WarningsList } from '@/features/assess/components/result/warnings-list';
import { copy } from '@/features/assess/copy';
import { useAssessment } from '@/features/assess/lib/assessment';
import {
    roofTargetFromRequest,
    sameRoof,
} from '@/features/assess/lib/roof-target';
import type { RoofTarget } from '@/features/assess/lib/roof-target';
import { loadDetailsSession } from '@/features/assess/lib/session';
import {
    submitAssessment,
    toAssessFailure,
} from '@/features/assess/lib/submit';
import type { AssessFailure } from '@/features/assess/lib/submit';
import { map } from '@/routes';
import {
    details as detailsRoute,
    result as resultRoute,
} from '@/routes/assess';
import { useAssessmentStore } from '@/stores/assessment';
import type { AssessResponse } from '@/types/contracts';

type ResultProps = {
    assessment: string;
};

const PAGE_CLASS =
    'mx-auto flex w-full max-w-296 flex-col px-4 pt-3 pb-12 sm:px-8 sm:pt-8 sm:pb-20';

/** The roof the session knows, when it is the roof of this assessment. */
function sessionTarget(result: AssessResponse): RoofTarget | null {
    const known = loadDetailsSession()?.target ?? null;

    return sameRoof(known, roofTargetFromRequest(result.inputs)) ? known : null;
}

function NotFound() {
    const { notFound } = copy.result;

    return (
        <section className="mx-auto mt-6 flex w-full max-w-xl flex-col items-start gap-3 rounded-xl border border-border bg-card p-6 sm:mt-10 sm:p-8">
            <span
                aria-hidden
                className="flex size-11 items-center justify-center rounded-full bg-sun-100 text-sun-700"
            >
                <SearchX className="size-5" />
            </span>
            <h1 className="font-display text-2xl font-bold tracking-tight text-ink-950">
                {notFound.title}
            </h1>
            <p className="text-sm text-ink-600">{notFound.text}</p>
            <Link
                href={map.url()}
                className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-md bg-sun-500 px-5 text-sm font-semibold text-ink-950 transition-colors duration-(--duration-fast) hover:bg-sun-400 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none motion-reduce:transition-none"
            >
                {notFound.action}
                <ArrowRight aria-hidden className="size-4" />
            </Link>
        </section>
    );
}

function Ready({ result }: { result: AssessResponse }) {
    const isLoggedIn = usePage().props.auth.user !== null;
    const [target] = useState(() => sessionTarget(result));
    const [failure, setFailure] = useState<AssessFailure | null>(null);
    const retrying = useRef(false);

    const edit = (): void => {
        useAssessmentStore.getState().setDraft(result.inputs);
        router.visit(detailsRoute.url());
    };

    const retry = (): void => {
        if (retrying.current) {
            return;
        }

        retrying.current = true;
        setFailure(null);

        submitAssessment(result.inputs).then(
            (fresh) => {
                retrying.current = false;
                router.visit(resultRoute.url(fresh.id));
            },
            (error: unknown) => {
                retrying.current = false;
                setFailure(toAssessFailure(error));
            },
        );
    };

    const failureText = failure === null ? null : copy.failure[failure.kind];

    return (
        <div className="mt-4 flex flex-col gap-4 sm:mt-6 sm:gap-7">
            {result.stale && (
                <StaleBanner fetchedAt={result.fetched_at} onRetry={retry} />
            )}
            {failure !== null && failureText !== null && (
                <AssessAlert
                    tone="error"
                    title={failureText.title}
                    action={{ label: copy.failure.retry, onClick: retry }}
                >
                    {failureText.text ?? failure.message}
                </AssessAlert>
            )}
            <AssessmentHeader result={result} target={target} onEdit={edit} />
            <RecommendationHero result={result} />
            <WarningsList warnings={result.recommendation.warnings} />
            <OrientationVariants result={result} />
            <StatTiles result={result} />
            <div className="grid items-start gap-4 sm:gap-7 lg:grid-cols-12">
                <div className="min-w-0 lg:col-span-7">
                    <MonthlyChart result={result} />
                </div>
                <div className="min-w-0 lg:col-span-5">
                    <RulesList result={result} />
                </div>
            </div>
            <div className="sm:mt-1">
                <NextSteps result={result} isLoggedIn={isLoggedIn} />
            </div>
        </div>
    );
}

/**
 * Procjena (`/procjena/{assessment}`): the assessment from memory, the
 * session or the API, with its loading, not found and error states.
 */
export default function Result({ assessment }: ResultProps) {
    const { status, assessment: result, retry } = useAssessment(assessment);

    return (
        <>
            <Head title={copy.result.header.title} />
            <div className={PAGE_CLASS}>
                <AssessStepper current={3} />
                {status === 'loading' && (
                    <div aria-busy className="mt-4 sm:mt-6">
                        <ResultSkeleton />
                    </div>
                )}
                {status === 'not_found' && <NotFound />}
                {status === 'error' && (
                    <div className="mt-4 sm:mt-6">
                        <AssessAlert
                            tone="error"
                            title={copy.failure.failed.title}
                            action={{
                                label: copy.failure.retry,
                                onClick: retry,
                            }}
                        >
                            {copy.failure.failed.text}
                        </AssessAlert>
                    </div>
                )}
                {status === 'ready' && result !== null && (
                    <Ready key={result.id} result={result} />
                )}
            </div>
        </>
    );
}
