import { Head, Link } from '@inertiajs/react';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { CalibrationCard } from '@/features/monitoring/components/calibration-card';
import { DailyChartCard } from '@/features/monitoring/components/daily-chart-card';
import { DeleteSection } from '@/features/monitoring/components/delete-section';
import { FreshnessChips } from '@/features/monitoring/components/freshness-chips';
import { HourlyForecastCard } from '@/features/monitoring/components/hourly-forecast-card';
import { ResourceBoundary } from '@/features/monitoring/components/resource-boundary';
import { RoofHeader } from '@/features/monitoring/components/roof-header';
import { StaleBanner } from '@/features/monitoring/components/stale-banner';
import {
    fetchDaily,
    fetchForecast,
    fetchRoof,
} from '@/features/monitoring/api';
import { dailyRange } from '@/features/monitoring/daily';
import type { DailyRangeDays } from '@/features/monitoring/types';
import { useApiResource } from '@/features/monitoring/use-api-resource';
import { ApiError } from '@/lib/api';
import { pack } from '@/routes';
import { index, production } from '@/routes/roofs';

type ShowProps = {
    roof: number | string;
};

const REFRESH_MS = 600_000;

function isMissing(error: Error | null): boolean {
    return (
        error instanceof ApiError &&
        (error.status === 404 || error.status === 403)
    );
}

/** Moj krov: forecast, daily chart and calibration of one saved roof. */
export default function Show({ roof }: ShowProps) {
    const id = Number(roof);
    const now = new Date();
    const [range, setRange] = useState<DailyRangeDays>(14);
    const roofState = useApiResource(() => fetchRoof(id), [id], {
        refreshMs: REFRESH_MS,
    });
    const forecastState = useApiResource(() => fetchForecast(id), [id], {
        refreshMs: REFRESH_MS,
    });
    const dailyState = useApiResource(() => {
        const { from, to } = dailyRange(range, new Date());

        return fetchDaily(id, from, to);
    }, [id, range]);
    const retryAll = () => {
        roofState.reload();
        forecastState.reload();
        dailyState.reload();
    };

    return (
        <>
            <Head title="Moj krov" />
            <div className="px-4 py-10 sm:px-6 lg:py-12">
                <div className="mx-auto flex w-full max-w-[1120px] flex-col gap-6">
                    {isMissing(roofState.error) ? (
                        <div className="flex flex-col items-start gap-3 rounded-lg border bg-card p-6 shadow-sm">
                            <p className="text-base font-semibold text-ink-950">
                                Ovaj krov ne postoji ili nije tvoj.
                            </p>
                            <Button asChild variant="outline">
                                <Link href={index.url()}>Moji krovovi</Link>
                            </Button>
                        </div>
                    ) : (
                        <>
                            <ResourceBoundary
                                state={roofState}
                                skeletonClassName="h-28"
                            >
                                {(data) => (
                                    <div className="flex flex-col gap-6">
                                        <RoofHeader
                                            roof={data}
                                            sources={data.sources}
                                            eyebrow="Moj krov · Praćenje"
                                            actions={
                                                <>
                                                    <Button
                                                        asChild
                                                        size="lg"
                                                        className="w-full sm:w-auto"
                                                    >
                                                        <Link
                                                            href={production.url(
                                                                id,
                                                            )}
                                                        >
                                                            <Plus aria-hidden />
                                                            Unesi proizvodnju
                                                        </Link>
                                                    </Button>
                                                    {data.assessment !==
                                                        null && (
                                                        <Button
                                                            asChild
                                                            size="lg"
                                                            variant="outline"
                                                            className="hidden sm:inline-flex"
                                                        >
                                                            <Link
                                                                href={pack.url(
                                                                    data
                                                                        .assessment
                                                                        .id,
                                                                )}
                                                            >
                                                                Dokumentacija
                                                            </Link>
                                                        </Button>
                                                    )}
                                                </>
                                            }
                                        />
                                        <StaleBanner
                                            forecastAt={
                                                data.forecast_fetched_at
                                            }
                                            satelliteAt={
                                                data.satellite_fetched_at
                                            }
                                            now={now}
                                            onRetry={retryAll}
                                        />
                                        <FreshnessChips
                                            forecastAt={
                                                data.forecast_fetched_at
                                            }
                                            satelliteAt={
                                                data.satellite_fetched_at
                                            }
                                            now={now}
                                        />
                                    </div>
                                )}
                            </ResourceBoundary>
                            <ResourceBoundary
                                state={forecastState}
                                skeletonClassName="h-90"
                            >
                                {(data) => (
                                    <HourlyForecastCard
                                        forecast={data}
                                        now={now}
                                    />
                                )}
                            </ResourceBoundary>
                            <div className="grid gap-6 lg:grid-cols-[1fr_360px] lg:items-start">
                                <ResourceBoundary
                                    state={dailyState}
                                    skeletonClassName="h-110"
                                >
                                    {(data) => (
                                        <DailyChartCard
                                            roofId={id}
                                            daily={data}
                                            range={range}
                                            onRangeChange={setRange}
                                            now={now}
                                        />
                                    )}
                                </ResourceBoundary>
                                <ResourceBoundary
                                    state={dailyState}
                                    skeletonClassName="h-80"
                                >
                                    {(data) => (
                                        <CalibrationCard
                                            roofId={id}
                                            calibration={data.calibration}
                                            sources={data.sources}
                                        />
                                    )}
                                </ResourceBoundary>
                            </div>
                            {roofState.data !== null && (
                                <DeleteSection
                                    roof={{
                                        id,
                                        label: roofState.data.label,
                                    }}
                                />
                            )}
                        </>
                    )}
                </div>
            </div>
        </>
    );
}
