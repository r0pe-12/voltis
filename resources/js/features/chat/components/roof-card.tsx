import { SourceBadge } from '@/components/source-badge';
import { aspectLabel } from '@/features/map/aspect';
import { formatNumber } from '@/lib/format';
import { CHAT_COPY } from '../copy';
import type { RoofCardData } from '../types';

export function RoofCard({ data }: { data: RoofCardData }) {
    const { area, aspect, sources } = data;

    return (
        <dl className="w-full rounded-lg border border-border bg-card px-4 py-3 text-[13px]">
            <div className="flex items-center gap-2 py-1">
                <dt className="flex-1 whitespace-nowrap text-ink-500">
                    {CHAT_COPY.roofCard.area}
                </dt>
                <dd className="flex items-center gap-2">
                    <span className="font-mono font-semibold whitespace-nowrap text-ink-950">
                        {`${formatNumber(area.value, 2)} m²`}
                    </span>
                    <SourceBadge src={area.src} sources={sources} />
                </dd>
            </div>
            <div className="flex items-center gap-2 py-1">
                <dt className="flex-1 whitespace-nowrap text-ink-500">
                    {CHAT_COPY.roofCard.aspect}
                </dt>
                <dd className="flex items-center gap-2">
                    <span className="font-mono font-semibold whitespace-nowrap text-ink-950">
                        {`${aspectLabel(aspect.value)} · ${aspect.value}°`}
                    </span>
                    <SourceBadge src={aspect.src} sources={sources} />
                </dd>
            </div>
        </dl>
    );
}
