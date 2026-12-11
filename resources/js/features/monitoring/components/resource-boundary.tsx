import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import type { ResourceState } from '../types';

type ResourceBoundaryProps<T> = {
    state: ResourceState<T>;
    skeletonClassName: string;
    children: (data: T) => ReactNode;
};

/** A skeleton while loading, a retry when it failed, else the content. */
export function ResourceBoundary<T>({
    state,
    skeletonClassName,
    children,
}: ResourceBoundaryProps<T>) {
    if (state.data !== null) {
        return <>{children(state.data)}</>;
    }

    if (state.error !== null && !state.loading) {
        return (
            <div className="flex flex-col items-start gap-3 rounded-lg border bg-card p-6 shadow-sm">
                <p className="text-sm text-ink-700">
                    Podaci trenutno nijesu dostupni.
                </p>
                <Button variant="outline" onClick={state.reload}>
                    Pokušaj ponovo
                </Button>
            </div>
        );
    }

    return (
        <Skeleton
            className={cn(
                'rounded-lg bg-ink-100 motion-reduce:animate-none',
                skeletonClassName,
            )}
        />
    );
}
