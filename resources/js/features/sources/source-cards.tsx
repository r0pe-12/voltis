import { useId } from 'react';
import type { ReactNode } from 'react';
import { ATTRIBUTIONS, DATA_SOURCES } from './data-sources';

type PageCardProps = {
    title: string;
    /** Shown at the right end of the title line. */
    aside?: ReactNode;
    /** True while the card's content is still loading. */
    busy?: boolean;
    children: ReactNode;
};

/**
 * One white card of /izvori (izvori-1440/390): a titled section with a
 * border and the large radius; the content brings its own row padding.
 */
export function PageCard({ title, aside, busy, children }: PageCardProps) {
    const titleId = useId();

    return (
        <section
            aria-labelledby={titleId}
            aria-busy={busy}
            className="overflow-hidden rounded-lg border border-border bg-card text-card-foreground"
        >
            <div className="flex items-center justify-between gap-4 p-4 md:px-6">
                <h2
                    id={titleId}
                    className="text-lg leading-7 font-semibold text-ink-950"
                >
                    {title}
                </h2>
                {aside}
            </div>
            {children}
        </section>
    );
}

/**
 * Every outside source Voltis reads, what it is used for and how often it
 * is read: three columns from `md`, stacked below.
 */
export function DataSourcesCard() {
    return (
        <PageCard title="Izvori podataka">
            <ul>
                {DATA_SOURCES.map((source) => (
                    <li
                        key={source.name}
                        className="grid gap-1 border-t border-border px-4 py-3 md:grid-cols-[minmax(0,22fr)_minmax(0,27fr)_minmax(0,15fr)] md:items-center md:gap-6 md:px-6"
                    >
                        <p className="text-sm leading-5 font-semibold text-ink-950">
                            {source.name}
                        </p>
                        <p className="text-sm leading-5 text-ink-700">
                            {source.use}
                        </p>
                        <p className="font-mono text-xs leading-5 text-muted-foreground">
                            {source.cadence}
                        </p>
                    </li>
                ))}
            </ul>
        </PageCard>
    );
}

/** The mandatory attributions (SPEC §18), word for word. */
export function AttributionsCard() {
    return (
        <PageCard title="Atribucije">
            <ul className="flex flex-col gap-2 px-4 pb-5 text-sm leading-5 text-ink-700 md:px-6 md:pb-6">
                {ATTRIBUTIONS.map((attribution) => (
                    <li key={attribution}>{attribution}</li>
                ))}
            </ul>
        </PageCard>
    );
}
