import { cn } from '@/lib/utils';
import type { AssessResponse } from '@/types/contracts';
import { copy } from '../../copy';
import { heroSummary, regimeChips } from '../../lib/result-view';
import { CountUp } from '../count-up';
import { SourceMark } from '../source-mark';

/** kWp is shown with one decimal at most and no trailing zero (3,9; 4). */
const KWP_DECIMALS = 1;

/** The count-up of the recommended power (MOTION.md §3.3). */
const COUNT_MS = 800;

/**
 * The dark card on top of Procjena: the recommended power with its source,
 * the chips of the regime and why the system has this size. The card is a
 * `.dark` subtree, so the source badge is light on dark.
 */
export function RecommendationHero({ result }: { result: AssessResponse }) {
    const { hero } = copy.result;
    const kwp = result.production.kwp;
    const decimals = Number.isInteger(Math.round(kwp.value * 10) / 10)
        ? 0
        : KWP_DECIMALS;

    return (
        <section
            aria-labelledby="recommendation-label"
            className="dark grid gap-5 rounded-xl bg-ink-950 px-4 py-5 text-white sm:px-8 sm:py-9 lg:grid-cols-[minmax(0,17rem)_minmax(0,1fr)] lg:gap-12"
        >
            <div className="flex flex-col">
                <h2
                    id="recommendation-label"
                    className="font-mono text-xs tracking-widest text-ink-300 uppercase"
                >
                    {hero.label}
                </h2>
                <div className="mt-3 flex items-center gap-3">
                    <p className="font-display text-[56px] leading-none font-bold tracking-tighter sm:text-7xl">
                        <CountUp
                            value={kwp.value}
                            decimals={decimals}
                            durationMs={COUNT_MS}
                        />
                        <span className="sr-only"> {hero.unit}</span>
                    </p>
                    <div className="flex flex-col items-start gap-1.5">
                        <span
                            aria-hidden
                            className="font-mono text-xl text-sun-400"
                        >
                            {hero.unit}
                        </span>
                        <SourceMark src={kwp.src} sources={result.sources} />
                    </div>
                </div>
                <p className="mt-4 text-xs text-ink-300">{hero.note}</p>
            </div>
            <div className="flex flex-col gap-4 lg:pt-6">
                <ul className="flex flex-wrap gap-2">
                    {regimeChips(result.recommendation.regime).map(
                        (chip, index) => (
                            <li
                                key={chip}
                                className={cn(
                                    'rounded-full px-3 py-1.5 text-xs font-semibold sm:text-sm',
                                    index === 0
                                        ? 'bg-sun-500 text-ink-950'
                                        : 'bg-ink-800 text-white',
                                )}
                            >
                                {chip}
                            </li>
                        ),
                    )}
                </ul>
                <p className="text-sm leading-relaxed text-ink-100 sm:text-base">
                    {heroSummary(result)}
                </p>
            </div>
        </section>
    );
}
