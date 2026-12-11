import { Pencil } from 'lucide-react';
import type { AssessResponse } from '@/types/contracts';
import thumb from '../../assets/roof-thumb.jpg';
import { copy } from '../../copy';
import { formatDateTime } from '../../lib/datetime';
import { describeRoof } from '../../lib/result-view';
import type { RoofTarget } from '../../lib/roof-target';

type AssessmentHeaderProps = {
    result: AssessResponse;
    /** The roof of this assessment as the session knows it, or null. */
    target: RoofTarget | null;
    onEdit: () => void;
};

/**
 * The head of Procjena: a picture of a roof, when the assessment was made,
 * the title, what is known about the roof and the way back to the form.
 */
export function AssessmentHeader({
    result,
    target,
    onEdit,
}: AssessmentHeaderProps) {
    const { header } = copy.result;

    return (
        <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:gap-6">
            <img
                src={thumb}
                alt=""
                width={120}
                height={92}
                className="h-23 w-30 shrink-0 rounded-lg object-cover max-sm:hidden"
            />
            <div className="flex min-w-0 flex-1 flex-col gap-1.5 sm:self-center">
                <p className="font-mono text-xs tracking-widest text-ink-500 uppercase">
                    {header.eyebrow(formatDateTime(result.fetched_at))}
                </p>
                <h1 className="font-display text-2xl font-bold tracking-tighter text-ink-950 sm:text-4xl">
                    {header.title}
                </h1>
                <p className="text-sm text-ink-600 sm:text-base">
                    {describeRoof(result, target)}
                </p>
            </div>
            <button
                type="button"
                onClick={onEdit}
                className="inline-flex min-h-11 w-fit shrink-0 items-center gap-2 rounded-md px-3 text-sm font-semibold text-ink-950 transition-colors duration-(--duration-fast) hover:bg-ink-950/5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none motion-reduce:transition-none max-sm:-ml-3 sm:mb-1 sm:text-base"
            >
                <Pencil aria-hidden className="size-4" />
                {header.edit}
            </button>
        </header>
    );
}
