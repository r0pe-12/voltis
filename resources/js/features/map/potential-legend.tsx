import { ChevronUp } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useId, useState } from 'react';
import { cn } from '@/lib/utils';
import type { BuildingTilesMode } from './building-tiles';
import { DURATION_S, EASE_OUT } from './constants';

type LegendProps = {
    /** `fallback`: the buildings come without potential (no tiles). */
    mode: BuildingTilesMode;
    /** `card` on desktop; `pill` on a phone, which opens the card. */
    variant: 'card' | 'pill';
};

const SCALE = [
    'bg-potential-1',
    'bg-potential-2',
    'bg-potential-3',
    'bg-potential-4',
    'bg-potential-5',
];

const SCALE_LABEL = 'font-mono text-[11px] leading-4 text-ink-500';

/** A building of assumed height: the colour faded towards the land (`potential.ts`). */
const PALE_SWATCH =
    'bg-[color-mix(in_srgb,var(--color-potential-3)_40%,var(--color-map-land))]';

function useEntry() {
    const reducedMotion = useReducedMotion();

    if (reducedMotion) {
        return {
            initial: { opacity: 0 },
            animate: { opacity: 1 },
            exit: { opacity: 0 },
            transition: { duration: DURATION_S.fast },
        };
    }

    return {
        initial: { opacity: 0, y: 8 },
        animate: { opacity: 1, y: 0 },
        exit: { opacity: 0, y: 8 },
        transition: { duration: DURATION_S.base, ease: EASE_OUT },
    };
}

function LegendCard({ mode, id }: { mode: BuildingTilesMode; id?: string }) {
    const titleId = useId();
    const available = mode === 'pmtiles';

    return (
        <section
            id={id}
            aria-labelledby={titleId}
            className="pointer-events-auto w-68 rounded-lg bg-card p-3.5 shadow-md"
        >
            <div className="flex items-center justify-between gap-3">
                <h2
                    id={titleId}
                    className="text-sm leading-5 font-semibold text-ink-950"
                >
                    Potencijal krova
                </h2>
                {available && (
                    <span className="rounded-sm bg-muted px-2 py-0.5 font-mono text-[11px] leading-4 font-medium tracking-[0.06em] text-ink-700 uppercase">
                        indikativno
                    </span>
                )}
            </div>
            {available ? (
                <>
                    <div aria-hidden="true" className="mt-3 flex gap-0.5">
                        {SCALE.map((color) => (
                            <span
                                key={color}
                                className={cn(
                                    'h-2.5 flex-1 first:rounded-l-full last:rounded-r-full',
                                    color,
                                )}
                            />
                        ))}
                    </div>
                    <div className="mt-2 flex justify-between">
                        <span className={SCALE_LABEL}>niži</span>
                        <span className={SCALE_LABEL}>kWh/kWp godišnje</span>
                        <span className={SCALE_LABEL}>viši</span>
                    </div>
                    <p className="mt-2.5 flex items-center gap-2 text-xs leading-4 text-ink-700">
                        <span
                            aria-hidden="true"
                            className={cn(
                                'h-3.5 w-4.5 shrink-0 rounded-[3px] border border-ink-100',
                                PALE_SWATCH,
                            )}
                        />
                        bljeđe: visina zgrade nije poznata
                    </p>
                    <p className="mt-2.5 text-xs leading-[18px] text-ink-500">
                        Tamnije = više struje sa istih panela. Tačan broj
                        dobijaš klikom na zgradu.
                    </p>
                </>
            ) : (
                <p className="mt-2 text-xs leading-[18px] text-ink-500">
                    Potencijal trenutno nije dostupan — zgrade su prikazane bez
                    boje potencijala.
                </p>
            )}
        </section>
    );
}

/**
 * What the colours of the buildings say (`mapa-nista-izabrano-*.png`): a card
 * on desktop, a pill on a phone that opens the same card above it. The page
 * places it above the map credits.
 */
export function PotentialLegend({ mode, variant }: LegendProps) {
    const cardId = useId();
    const [open, setOpen] = useState(false);
    const entry = useEntry();

    if (variant === 'card') {
        return <LegendCard mode={mode} />;
    }

    return (
        <div className="relative">
            <AnimatePresence>
                {open && (
                    <motion.div
                        key="legend-card"
                        className="absolute bottom-full left-0 mb-2"
                        {...entry}
                    >
                        <LegendCard mode={mode} id={cardId} />
                    </motion.div>
                )}
            </AnimatePresence>
            <button
                type="button"
                aria-expanded={open}
                aria-controls={open ? cardId : undefined}
                onClick={() => setOpen((current) => !current)}
                className="pointer-events-auto flex h-11 items-center gap-2.5 rounded-lg bg-card px-3 text-sm font-semibold text-ink-950 shadow-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
                <span aria-hidden="true" className="flex gap-0.5">
                    {SCALE.map((color) => (
                        <span
                            key={color}
                            className={cn(
                                'h-2.5 w-3.5 first:rounded-l-full last:rounded-r-full',
                                // Neutral, as the buildings drawn without potential.
                                mode === 'pmtiles' ? color : 'bg-ink-200',
                            )}
                        />
                    ))}
                </span>
                potencijal · indikativno
                <ChevronUp
                    aria-hidden="true"
                    className={cn(
                        'size-4 text-ink-600 transition-transform duration-150 motion-reduce:transition-none',
                        open && 'rotate-180',
                    )}
                />
            </button>
        </div>
    );
}
