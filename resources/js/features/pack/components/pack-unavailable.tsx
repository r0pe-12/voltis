import { Link } from '@inertiajs/react';
import {
    ArrowLeft,
    ArrowRight,
    RotateCw,
    SearchX,
    ShieldAlert,
} from 'lucide-react';
import { map } from '@/routes';
import { result as assessResult } from '@/routes/assess';
import { copy } from '../copy';

export type Unavailable =
    | { kind: 'not_found' }
    | { kind: 'failed'; onRetry: () => void }
    | { kind: 'blocked'; reason: string; assessmentId: string };

const ACTION_CLASS =
    'mt-2 inline-flex min-h-11 items-center gap-2 rounded-md bg-sun-500 px-5 text-sm font-semibold text-ink-950 transition-colors duration-(--duration-fast) hover:bg-sun-400 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none motion-reduce:transition-none';

/** No pack for this link: why, in Montenegrin, and the way back. */
export function PackUnavailable({ state }: { state: Unavailable }) {
    const Icon =
        state.kind === 'not_found'
            ? SearchX
            : state.kind === 'failed'
              ? RotateCw
              : ShieldAlert;
    const title =
        state.kind === 'not_found'
            ? copy.notFound.title
            : state.kind === 'failed'
              ? copy.failed.title
              : copy.blocked.title;
    const text =
        state.kind === 'not_found'
            ? copy.notFound.body
            : state.kind === 'failed'
              ? copy.failed.body
              : state.reason;

    return (
        <section className="flex w-full max-w-xl flex-col items-start gap-3 rounded-xl border border-border bg-card p-6 sm:p-8">
            <span
                aria-hidden
                className="flex size-11 items-center justify-center rounded-full bg-sun-100 text-sun-700"
            >
                <Icon className="size-5" />
            </span>
            <h2 className="font-display text-2xl font-bold tracking-tight text-ink-950">
                {title}
            </h2>
            <p className="text-sm text-ink-600">{text}</p>
            {state.kind === 'not_found' && (
                <Link href={map.url()} className={ACTION_CLASS}>
                    {copy.notFound.action}
                    <ArrowRight aria-hidden className="size-4" />
                </Link>
            )}
            {state.kind === 'failed' && (
                <button
                    type="button"
                    onClick={state.onRetry}
                    className={ACTION_CLASS}
                >
                    {copy.failed.action}
                </button>
            )}
            {state.kind === 'blocked' && (
                <Link
                    href={assessResult.url(state.assessmentId)}
                    className={ACTION_CLASS}
                >
                    <ArrowLeft aria-hidden className="size-4" />
                    {copy.blocked.back}
                </Link>
            )}
        </section>
    );
}
