import { Link } from '@inertiajs/react';
import { Map as MapIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { formatNumber } from '@/lib/format';
import { map } from '@/routes';
import { copy } from '../../copy';
import { aspectLabel } from '../../lib/orientation';
import type { ParameterIndex } from '../../lib/parameters';
import type { RoofTarget, RoofType } from '../../lib/roof-target';
import { roofSources } from '../../lib/sources';
import { SourceMark } from '../source-mark';
import { RoofOutline } from './roof-outline';

/** The area of a roof is shown with two decimals (159,93 m²). */
const AREA_DECIMALS = 2;

type RoofSummaryProps = {
    target: RoofTarget;
    roofType: RoofType | null;
    index: ParameterIndex;
};

function Row({ label, children }: { label: string; children: ReactNode }) {
    return (
        <div className="flex min-h-12 items-center justify-between gap-3 border-b border-border py-2">
            <dt className="text-sm text-ink-600">{label}</dt>
            <dd className="flex items-center justify-end gap-2 text-right">
                {children}
            </dd>
        </div>
    );
}

function Pending() {
    return <span className="text-sm text-ink-500">{copy.summary.pending}</span>;
}

/**
 * The roof Detalji krova works on: its outline, its area, the largest
 * system it takes (computed by the server) and its side, each number with
 * its real source. The side is shown only when the user set it on the map.
 */
export function RoofSummary({ target, roofType, index }: RoofSummaryProps) {
    const sources = roofSources(target, index);
    const { areaM2, aspectDeg } = target;

    return (
        <section className="overflow-hidden rounded-xl border border-border bg-card">
            <div className="flex h-44 items-center justify-center border-b border-border bg-ink-50 max-lg:hidden">
                <RoofOutline outline={target.outline} aspectDeg={aspectDeg} />
            </div>
            <div className="flex flex-col px-4 pt-1 pb-3 sm:px-5">
                <dl className="flex flex-col">
                    <Row label={copy.summary.area}>
                        {areaM2 === null ? (
                            <Pending />
                        ) : (
                            <span className="font-mono font-semibold text-ink-950 tabular-nums">
                                <span>
                                    {formatNumber(areaM2, AREA_DECIMALS)}
                                </span>{' '}
                                <span>{copy.units.m2}</span>
                            </span>
                        )}
                        <SourceMark src={target.areaSrc} sources={sources} />
                    </Row>
                    <Row label={copy.summary.maxPower}>
                        <span className="font-mono font-semibold text-ink-950">
                            —
                        </span>
                        <SourceMark
                            src="param:panel_wp_per_m2"
                            sources={sources}
                        />
                    </Row>
                    <Row label={copy.summary.side}>
                        {roofType === 'flat' ? (
                            <span className="font-mono font-semibold text-ink-950">
                                {copy.summary.flatSide}
                            </span>
                        ) : aspectDeg === null ? (
                            <Pending />
                        ) : (
                            <>
                                <span className="font-mono font-semibold text-ink-950">
                                    {copy.summary.userSide(
                                        aspectLabel(aspectDeg),
                                        formatNumber(aspectDeg),
                                    )}
                                </span>
                                <SourceMark src="user" sources={sources} />
                            </>
                        )}
                    </Row>
                </dl>
                <Link
                    href={map.url()}
                    className="mt-1 inline-flex min-h-11 w-fit items-center gap-2 rounded-md text-sm font-semibold text-ink-950 underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                    <MapIcon aria-hidden className="size-4" />
                    {copy.summary.change}
                </Link>
            </div>
        </section>
    );
}
