import { copy } from '../copy';
import { formatKw } from '../lib/format';

export function PackHeader({
    simplifiedMaxKw,
}: {
    simplifiedMaxKw: number | null;
}) {
    return (
        <header className="flex flex-col gap-2">
            <p className="font-mono text-xs tracking-widest text-ink-500 uppercase">
                {copy.header.eyebrow(
                    simplifiedMaxKw === null ? null : formatKw(simplifiedMaxKw),
                )}
            </p>
            <h1 className="font-display text-3xl font-bold tracking-tight text-ink-950 sm:text-4xl">
                {copy.header.title}
            </h1>
            <p className="text-sm text-ink-600 sm:text-base">
                {copy.header.subtitle}
            </p>
        </header>
    );
}
