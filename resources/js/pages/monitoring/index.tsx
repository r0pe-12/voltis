import { Head, router, usePage } from '@inertiajs/react';
import { useEffect } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { fetchRoofs } from '@/features/monitoring/api';
import { DeleteSection } from '@/features/monitoring/components/delete-section';
import { EmptyState } from '@/features/monitoring/components/empty-state';
import { ResourceBoundary } from '@/features/monitoring/components/resource-boundary';
import { RoofCard } from '@/features/monitoring/components/roof-card';
import { useApiResource } from '@/features/monitoring/use-api-resource';
import { show } from '@/routes/roofs';

/**
 * Moj krov without a roof in the address: the empty state, straight to the
 * only roof, or the list of roofs. A login warning stops the redirect so
 * it can be read.
 */
export default function Index() {
    const page = usePage();
    const warning =
        typeof page.flash.warning === 'string' ? page.flash.warning : null;
    const roofsState = useApiResource(fetchRoofs, []);
    const roofs = roofsState.data?.roofs ?? null;
    const redirectTo =
        roofs !== null && roofs.length === 1 && warning === null
            ? roofs[0].id
            : null;
    const now = new Date();

    useEffect(() => {
        if (redirectTo !== null) {
            router.visit(show.url(redirectTo), { replace: true });
        }
    }, [redirectTo]);

    return (
        <>
            <Head title="Moj krov" />
            <div className="px-4 py-10 sm:px-6 lg:py-12">
                <div className="mx-auto flex w-full max-w-[1120px] flex-col gap-6">
                    {warning !== null && (
                        <p
                            role="alert"
                            className="rounded-lg bg-warning-soft p-4 text-sm font-medium text-warning"
                        >
                            {warning}
                        </p>
                    )}
                    <ResourceBoundary
                        state={roofsState}
                        skeletonClassName="h-40"
                    >
                        {(data) => {
                            if (redirectTo !== null) {
                                return (
                                    <Skeleton className="h-40 rounded-lg bg-ink-100 motion-reduce:animate-none" />
                                );
                            }

                            if (data.roofs.length === 0) {
                                return (
                                    <>
                                        <EmptyState />
                                        <DeleteSection />
                                    </>
                                );
                            }

                            return (
                                <div className="flex flex-col gap-6">
                                    <header>
                                        <p className="font-mono text-xs tracking-widest text-ink-500 uppercase">
                                            Moj krov
                                        </p>
                                        <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-ink-950 sm:text-4xl">
                                            Moji krovovi
                                        </h1>
                                    </header>
                                    <div className="grid gap-4 md:grid-cols-2">
                                        {data.roofs.map((roof) => (
                                            <RoofCard
                                                key={roof.id}
                                                roof={roof}
                                                sources={data.sources}
                                                now={now}
                                            />
                                        ))}
                                    </div>
                                    <DeleteSection />
                                </div>
                            );
                        }}
                    </ResourceBoundary>
                </div>
            </div>
        </>
    );
}
