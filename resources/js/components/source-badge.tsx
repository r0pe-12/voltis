import { Link } from '@inertiajs/react';
import { ArrowRight, ExternalLink, Info, TriangleAlert } from 'lucide-react';
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@/components/ui/popover';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { sources as sourcesPage } from '@/routes';
import type { SourceInfo } from '@/types/contracts';

type SourceBadgeProps = {
    /** The key of the value's source, e.g. `pvgis` or `param:system_loss`. */
    src: string;
    sources: Record<string, SourceInfo>;
};

/**
 * The short source names the design writes in the pill („ⓘ PVGIS",
 * „ⓘ eMapa", „ⓘ ekspertni sistem", „ⓘ 153-DEV v1"). Any other key (a
 * parameter, a law without a short name, the user's own input) shows the
 * icon alone; the full name is always in the popover.
 */
const SHORT_LABELS: Record<string, string> = {
    pvgis: 'PVGIS',
    overture: 'Overture',
    'open-meteo-forecast': 'Open-Meteo',
    'open-meteo-satellite': 'Open-Meteo',
    emapa: 'eMapa',
    voltis: 'Voltis',
    rules: 'ekspertni sistem',
    'law:153-dev': '153-DEV v1',
};

/** The host of a web address without `www.`; null for anything else. */
function webHost(url: string | null): string | null {
    if (url === null || !/^https?:\/\//i.test(url)) {
        return null;
    }

    try {
        return new URL(url).hostname.replace(/^www\./, '');
    } catch {
        return null;
    }
}

const linkClass =
    'inline-flex w-fit items-center gap-1.5 rounded-sm text-sm font-semibold text-ink-950 underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none';

/**
 * The source of a number (FR-14): an icon, with the short source name where
 * the design has one, that opens the source's name, date and link; a value
 * that still needs a source is marked „nepotvrđeno". The link is the web
 * address of the source, or the Izvori page for a source that is a team
 * document (`docs/SPEC.md`); no link without a URL. Renders nothing for a
 * key the response does not describe. Inside a `.dark` subtree (the dark
 * landing scene) the pill is light on dark, as in landing-2-sunce.
 */
export function SourceBadge({ src, sources }: SourceBadgeProps) {
    const source = sources[src];

    if (source === undefined) {
        return null;
    }

    const host = webHost(source.url);
    const shortLabel = SHORT_LABELS[src] ?? null;

    return (
        <Popover>
            <PopoverTrigger asChild>
                <button
                    type="button"
                    data-src={src}
                    aria-label={
                        source.needs_source
                            ? `Izvor: ${source.label} (nepotvrđeno)`
                            : `Izvor: ${source.label}`
                    }
                    className={cn(
                        'relative inline-flex h-[22px] shrink-0 cursor-pointer items-center gap-1 rounded-full border align-middle font-mono text-[11px] leading-none whitespace-nowrap transition-colors duration-(--duration-fast) outline-none after:absolute after:-inset-x-1 after:-inset-y-2.5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 data-[state=open]:border-ink-950 data-[state=open]:bg-ink-950 data-[state=open]:text-white dark:focus-visible:ring-offset-ink-950 dark:data-[state=open]:border-white dark:data-[state=open]:bg-white dark:data-[state=open]:text-ink-950',
                        source.needs_source || shortLabel !== null
                            ? 'px-2'
                            : 'px-1.5',
                        source.needs_source
                            ? 'border-dashed border-sun-600 bg-warning-soft text-warning hover:bg-sun-200'
                            : 'border-transparent bg-muted text-ink-600 hover:bg-ink-200 dark:bg-white/10 dark:text-white dark:hover:bg-white/15',
                    )}
                >
                    {source.needs_source ? (
                        <>
                            <TriangleAlert aria-hidden className="size-3" />
                            <span>nepotvrđeno</span>
                        </>
                    ) : (
                        <>
                            <Info aria-hidden className="size-3" />
                            {shortLabel !== null && <span>{shortLabel}</span>}
                        </>
                    )}
                </button>
            </PopoverTrigger>
            <PopoverContent
                align="start"
                aria-label={`Izvor: ${source.label}`}
                className="w-80 max-w-[calc(100vw-2rem)] gap-3 rounded-lg border border-border bg-card p-4 text-card-foreground shadow-lg ring-0 duration-(--duration-fast) ease-out data-[side=bottom]:slide-in-from-top-0! data-[side=left]:slide-in-from-right-0! data-[side=right]:slide-in-from-left-0! data-[side=top]:slide-in-from-bottom-0! data-open:zoom-in-98! data-closed:zoom-out-98!"
            >
                <div className="flex flex-col gap-1">
                    <p className="font-mono text-xs tracking-widest text-ink-500 uppercase">
                        Izvor
                    </p>
                    <p className="font-semibold text-ink-950">{source.label}</p>
                </div>
                {source.needs_source && (
                    <p className="flex items-start gap-2 rounded-md bg-warning-soft px-3 py-2.5 text-sm font-medium text-warning">
                        <TriangleAlert
                            aria-hidden
                            className="mt-0.5 size-4 shrink-0"
                        />
                        Nepotvrđeno — koristi kao okvirnu vrijednost.
                    </p>
                )}
                <dl className="flex items-baseline justify-between gap-4 text-sm">
                    <dt className="text-ink-600">Datum izvora</dt>
                    <dd className="font-mono text-ink-950 tabular-nums">
                        {source.date === null ? '—' : formatDate(source.date)}
                    </dd>
                </dl>
                {host !== null && source.url !== null && (
                    <a
                        href={source.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={linkClass}
                    >
                        {host}
                        <ExternalLink aria-hidden className="size-3.5" />
                    </a>
                )}
                {host === null && source.url !== null && (
                    <Link href={sourcesPage.url()} className={linkClass}>
                        Izvori i parametri
                        <ArrowRight aria-hidden className="size-3.5" />
                    </Link>
                )}
            </PopoverContent>
        </Popover>
    );
}
