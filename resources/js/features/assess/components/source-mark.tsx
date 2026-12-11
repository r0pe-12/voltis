import { SourceBadge } from '@/components/source-badge';
import type { SourceInfo } from '@/types/contracts';

type SourceMarkProps = {
    src: string | null;
    sources: Record<string, SourceInfo>;
    /** The value waits for a source: the badge says „nepotvrđeno". */
    pending?: boolean;
};

/**
 * The source of a number (FR-14), only for a source the dictionary really
 * has; nothing for an unknown or missing one.
 */
export function SourceMark({ src, sources, pending = false }: SourceMarkProps) {
    if (src === null) {
        return null;
    }

    const source = sources[src];

    if (source === undefined) {
        return null;
    }

    const shown = pending
        ? { ...sources, [src]: { ...source, needs_source: true } }
        : sources;

    return (
        <span data-source={src} className="inline-flex shrink-0">
            <SourceBadge src={src} sources={shown} />
        </span>
    );
}
