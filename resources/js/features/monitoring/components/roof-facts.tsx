import { SourceBadge } from '@/components/source-badge';
import type { SourceInfo } from '@/types/contracts';
import { roofFactParts } from '../format';
import type { RoofFacts as RoofFactsData } from '../types';

type RoofFactsProps = {
    roof: RoofFactsData;
    sources: Record<string, SourceInfo>;
    className?: string;
};

/** A badge between the text nodes, spaced by CSS so the text reads as one line. */
function Badge(props: { src: string; sources: Record<string, SourceInfo> }) {
    return (
        <span className="mx-1 inline-flex align-middle">
            <SourceBadge {...props} />
        </span>
    );
}

/**
 * „3,9 kWp · dvovodni krov, nagib 30°, gleda na jugozapad", each part with
 * the source of its number.
 */
export function RoofFacts({ roof, sources, className }: RoofFactsProps) {
    const parts = roofFactParts(roof);

    return (
        <p data-testid="roof-facts" className={className}>
            {parts.kwp}
            <Badge src={roof.kwp.src} sources={sources} />
            {` · ${parts.shape}`}
            <Badge src={roof.tilt_deg.src} sources={sources} />
            {parts.aspect !== null && (
                <>
                    {`, ${parts.aspect}`}
                    <Badge src={roof.aspect_deg.src} sources={sources} />
                </>
            )}
        </p>
    );
}
