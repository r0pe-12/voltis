import { formatNumber } from '@/lib/format';
import type { AssessResponse } from '@/types/contracts';
import { copy } from '../../copy';
import { SourceMark } from '../source-mark';

/**
 * The east and west variants of a roof facing the wrong way (R6), in the
 * order of the response; `pvgis-assess` computes them. Nothing when the
 * list is empty.
 */
export function OrientationVariants({ result }: { result: AssessResponse }) {
    const { variants } = copy.result;
    const rows = result.recommendation.variants;

    if (rows.length === 0) {
        return null;
    }

    return (
        <section
            aria-labelledby="orientation-variants-title"
            className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4 sm:p-6"
        >
            <h2
                id="orientation-variants-title"
                className="text-base font-semibold text-ink-950"
            >
                {variants.title}
            </h2>
            <dl className="flex flex-col divide-y divide-border">
                {rows.map((variant) => (
                    <div
                        key={variant.side}
                        className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2.5"
                    >
                        <dt className="text-sm font-medium text-ink-700">
                            {variants.sides[variant.side]}
                        </dt>
                        <dd className="flex items-center gap-2 text-sm font-semibold text-ink-950 tabular-nums">
                            <span>
                                {variants.kwhYear(
                                    formatNumber(variant.kwh_year.value, 0),
                                )}
                            </span>
                            <SourceMark
                                src={variant.kwh_year.src}
                                sources={result.sources}
                            />
                        </dd>
                    </div>
                ))}
            </dl>
        </section>
    );
}
