import { Skeleton } from '@/components/ui/skeleton';

/** The shape of the form and the side cards while the pack loads. */
export function PackSkeleton() {
    return (
        <div
            aria-hidden
            className="grid gap-6 lg:grid-cols-[minmax(0,42.25rem)_26.25rem] motion-reduce:[&_*]:animate-none"
        >
            <div className="flex flex-col gap-5">
                <Skeleton className="h-11 w-full max-w-md" />
                <Skeleton className="h-72 w-full rounded-xl" />
            </div>
            <div className="flex flex-col gap-5">
                <Skeleton className="h-64 w-full rounded-xl" />
                <Skeleton className="h-96 w-full rounded-xl" />
            </div>
        </div>
    );
}
