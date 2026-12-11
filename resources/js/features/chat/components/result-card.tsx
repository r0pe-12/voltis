import { SourceBadge } from '@/components/source-badge';
import { formatNumber } from '@/lib/format';
import { CHAT_COPY } from '../copy';
import type { ResultCardData } from '../types';

const MISSING = '—';

export function ResultCard({ data }: { data: ResultCardData }) {
    const { kwp, tiles, rules, warnings, sources } = data;
    const kwpText = formatNumber(kwp.value, 1);

    return (
        <section className="w-full rounded-lg border border-border bg-card p-4 text-sm">
            <p className="text-ink-500">{CHAT_COPY.result.power}</p>
            <p className="mt-1 flex flex-wrap items-baseline gap-x-2">
                <span className="font-display text-[40px] leading-none font-bold tracking-tighter text-ink-950">
                    {kwpText}
                </span>
                <span className="font-mono font-semibold text-sun-600">
                    {CHAT_COPY.result.unit}
                </span>
                <SourceBadge src={kwp.src} sources={sources} />
            </p>
            <p className="mt-1 text-xs text-ink-500">
                {CHAT_COPY.result.kwpNote}
            </p>
            <ul className="mt-3 divide-y divide-border border-t border-border">
                {tiles.map((tile) => (
                    <li key={tile.key} className="flex items-center gap-2 py-2">
                        <span className="flex-1 text-ink-700">
                            {tile.label}
                        </span>
                        <span className="text-right">
                            <span className="font-mono font-semibold text-ink-950">
                                {tile.value === null
                                    ? MISSING
                                    : `${formatNumber(tile.value, tile.decimals)} ${tile.unit}`}
                            </span>
                            {tile.value === null && (
                                <span className="block text-xs text-ink-500">
                                    {tile.caption}
                                </span>
                            )}
                        </span>
                        {tile.src !== null && (
                            <SourceBadge src={tile.src} sources={sources} />
                        )}
                    </li>
                ))}
            </ul>
            {rules.length > 0 && (
                <>
                    <h3 className="mt-4 font-semibold text-ink-950">
                        {CHAT_COPY.result.why(kwpText)}
                    </h3>
                    <ul className="mt-2 flex flex-col gap-2.5">
                        {rules.map((rule) => (
                            <li
                                key={rule.id}
                                data-testid="rule"
                                data-id={rule.id}
                                className="flex items-start gap-2"
                            >
                                <span className="shrink-0 rounded-sm bg-ink-950 px-1.5 py-0.5 font-mono text-xs text-white">
                                    {rule.id}
                                </span>
                                <span className="min-w-0">
                                    <span className="block font-medium text-ink-950">
                                        {rule.title}
                                    </span>
                                    <span className="block text-ink-700">
                                        {rule.explanation}
                                    </span>
                                </span>
                            </li>
                        ))}
                    </ul>
                </>
            )}
            {warnings.length > 0 && (
                <>
                    <h3 className="mt-4 font-semibold text-ink-950">
                        {CHAT_COPY.result.warnings}
                    </h3>
                    <ul className="mt-2 list-disc pl-5 text-ink-700">
                        {warnings.map((warning) => (
                            <li key={warning}>{warning}</li>
                        ))}
                    </ul>
                </>
            )}
        </section>
    );
}
