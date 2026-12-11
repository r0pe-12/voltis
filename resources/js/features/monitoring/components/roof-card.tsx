import { Link } from '@inertiajs/react';
import { show } from '@/routes/roofs';
import type { SourceInfo } from '@/types/contracts';
import roofThumb from '../assets/roof-thumb.png';
import type { RoofSummary } from '../types';
import { FreshnessChips } from './freshness-chips';
import { RoofFacts } from './roof-facts';

type RoofCardProps = {
    roof: RoofSummary;
    sources: Record<string, SourceInfo>;
    now: Date;
};

/** One saved roof in the list; the whole card opens it. */
export function RoofCard({ roof, sources, now }: RoofCardProps) {
    return (
        <article className="relative flex gap-4 rounded-lg border bg-card p-5 shadow-sm transition-shadow focus-within:ring-2 focus-within:ring-ring hover:shadow-md">
            <img
                src={roofThumb}
                alt=""
                width={148}
                height={92}
                className="hidden h-23 w-37 shrink-0 rounded-md object-cover sm:block"
            />
            <div className="flex min-w-0 flex-col gap-2">
                <h2 className="font-display text-lg font-semibold text-ink-950">
                    <Link
                        href={show.url(roof.id)}
                        className="outline-none after:absolute after:inset-0"
                    >
                        {roof.label}
                    </Link>
                </h2>
                <RoofFacts
                    roof={roof}
                    sources={sources}
                    className="relative z-10 text-sm text-ink-600"
                />
                <FreshnessChips
                    forecastAt={roof.forecast_fetched_at}
                    satelliteAt={roof.satellite_fetched_at}
                    now={now}
                />
            </div>
        </article>
    );
}
