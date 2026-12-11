import { Link, router } from '@inertiajs/react';
import {
    Activity,
    ArrowRight,
    Building2,
    FileText,
    LoaderCircle,
} from 'lucide-react';
import { useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { apiPost } from '@/lib/api';
import { cn } from '@/lib/utils';
import { login, pack } from '@/routes';
import { store as storeRoof } from '@/routes/api/roofs';
import { show as showRoof } from '@/routes/roofs';
import type {
    AssessResponse,
    RoofResponse,
    RoofStoreRequest,
} from '@/types/contracts';
import { copy } from '../../copy';
import { packAction } from '../../lib/result-view';

type NextStepsProps = {
    result: AssessResponse;
    isLoggedIn: boolean;
};

const SHARED_BUILDING_RULE = 'R12';

const actionClass =
    'inline-flex h-12 items-center justify-center gap-2 rounded-md px-5 text-[15px] font-semibold transition-colors duration-(--duration-fast) focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none motion-reduce:transition-none max-sm:w-full';

const saveClass = cn(actionClass, 'bg-sun-500 text-ink-950 hover:bg-sun-400');

const packClass = cn(actionClass, 'bg-ink-950 text-white hover:bg-ink-800');

function StepCard({
    icon,
    title,
    text,
    children,
}: {
    icon: ReactNode;
    title: string;
    text: string;
    children?: ReactNode;
}) {
    return (
        <section className="flex flex-col items-start rounded-lg border border-border bg-card p-4 sm:p-6">
            <span
                aria-hidden
                className="flex size-10 items-center justify-center rounded-md bg-ink-100 text-ink-950"
            >
                {icon}
            </span>
            <h2 className="mt-4 text-lg font-semibold text-ink-950">{title}</h2>
            <p className="mt-2 text-sm text-ink-700">{text}</p>
            {children}
        </section>
    );
}

/** „Sačuvaj i prati": a guest signs in first, a user saves the roof. */
function SaveAction({
    assessmentId,
    isLoggedIn,
}: {
    assessmentId: string;
    isLoggedIn: boolean;
}) {
    const { save } = copy.result.next;
    const [saving, setSaving] = useState(false);
    const [failed, setFailed] = useState(false);
    const inFlight = useRef(false);

    if (!isLoggedIn) {
        return (
            <Link
                href={login.url({ query: { assessment: assessmentId } })}
                className={cn(saveClass, 'mt-5')}
            >
                {save.action}
                <ArrowRight aria-hidden className="size-4" />
            </Link>
        );
    }

    const saveRoof = (): void => {
        if (inFlight.current) {
            return;
        }

        inFlight.current = true;
        setSaving(true);
        setFailed(false);

        const request: RoofStoreRequest = { assessment_id: assessmentId };

        apiPost<RoofResponse>(storeRoof.url(), request).then(
            (roof) => {
                router.visit(showRoof.url(roof.id));
            },
            () => {
                inFlight.current = false;
                setSaving(false);
                setFailed(true);
            },
        );
    };

    return (
        <>
            <button
                type="button"
                onClick={saveRoof}
                disabled={saving}
                aria-busy={saving || undefined}
                className={cn(saveClass, 'mt-5 disabled:opacity-70')}
            >
                {saving ? save.saving : save.action}
                {saving ? (
                    <LoaderCircle
                        aria-hidden
                        className="size-4 motion-safe:animate-spin"
                    />
                ) : (
                    <ArrowRight aria-hidden className="size-4" />
                )}
            </button>
            {failed && (
                <p role="alert" className="mt-3 text-sm text-destructive">
                    {save.error}
                </p>
            )}
        </>
    );
}

/**
 * What to do with the assessment: save and follow the roof, and prepare
 * the documents when the roof may have them (`packAction`); a building
 * with many flats gets the explanation of R12 instead.
 */
export function NextSteps({ result, isLoggedIn }: NextStepsProps) {
    const { next } = copy.result;
    const action = packAction(result);
    const sharedText =
        result.recommendation.rules.find(
            (rule) => rule.id === SHARED_BUILDING_RULE,
        )?.explanation ?? '';

    return (
        <div
            className={cn(
                'grid gap-4 sm:gap-6',
                action !== 'none' && 'md:grid-cols-2',
            )}
        >
            <StepCard
                icon={<Activity className="size-4.5" />}
                title={next.save.title}
                text={next.save.text}
            >
                <SaveAction assessmentId={result.id} isLoggedIn={isLoggedIn} />
            </StepCard>
            {action === 'offer' && (
                <StepCard
                    icon={<FileText className="size-4.5" />}
                    title={next.pack.title}
                    text={next.pack.text}
                >
                    <Link
                        href={pack.url(result.id)}
                        className={cn(packClass, 'mt-5')}
                    >
                        {next.pack.action}
                        <ArrowRight aria-hidden className="size-4" />
                    </Link>
                </StepCard>
            )}
            {action === 'shared' && (
                <StepCard
                    icon={<Building2 className="size-4.5" />}
                    title={next.shared.title}
                    text={sharedText}
                />
            )}
        </div>
    );
}
