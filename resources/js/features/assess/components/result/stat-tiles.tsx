import { motion } from 'motion/react';
import { cn } from '@/lib/utils';
import type { AssessResponse } from '@/types/contracts';
import { EASE_OUT, useReducedMotionPreference } from '../../lib/motion';
import { buildStatTiles } from '../../lib/result-view';
import type { StatTile } from '../../lib/result-view';
import { CountUp } from '../count-up';
import { SourceMark } from '../source-mark';

/** The count-up of a tile's number (MOTION.md §3.3). */
const COUNT_MS = 600;

/** Tiles enter one after another, 60 ms apart. */
const STAGGER_SECONDS = 0.06;

/** `--duration-base` in seconds. */
const ENTER_SECONDS = 0.25;

const MISSING = '—';

function Tile({
    tile,
    index,
    sources,
}: {
    tile: StatTile;
    index: number;
    sources: AssessResponse['sources'];
}) {
    const reduceMotion = useReducedMotionPreference();

    return (
        <motion.article
            initial={reduceMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
                duration: ENTER_SECONDS,
                ease: EASE_OUT,
                delay: index * STAGGER_SECONDS,
            }}
            className={cn(
                'flex min-w-0 flex-col items-start rounded-lg border border-border bg-card p-4 sm:p-5',
                tile.key === 'co2' && 'max-sm:col-span-2',
            )}
        >
            <h3 className="text-xs font-medium text-ink-700 sm:text-sm">
                {tile.label}
            </h3>
            <p className="mt-2.5 flex flex-wrap items-baseline gap-x-1.5 sm:mt-3">
                <span className="font-display text-2xl leading-none font-bold tracking-tighter text-ink-950 sm:text-[28px]">
                    {tile.value === null ? (
                        MISSING
                    ) : (
                        <CountUp
                            value={tile.value}
                            decimals={tile.decimals}
                            durationMs={COUNT_MS}
                        />
                    )}
                </span>
                <span className="font-mono text-xs text-ink-500 sm:text-sm">
                    {tile.unit}
                </span>
            </p>
            <p className="mt-2 text-xs text-ink-700 sm:text-sm">
                {tile.caption}
            </p>
            {tile.src !== null && (
                <div className="mt-2.5">
                    <SourceMark
                        src={tile.src}
                        sources={sources}
                        pending={tile.pending}
                    />
                </div>
            )}
        </motion.article>
    );
}

/**
 * Production, investment, savings, payback and CO₂ in five tiles (two
 * columns on the phone, CO₂ across both). A missing value is „—" with
 * its state, never a zero and never counted up.
 */
export function StatTiles({ result }: { result: AssessResponse }) {
    return (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">
            {buildStatTiles(result).map((tile, index) => (
                <Tile
                    key={tile.key}
                    tile={tile}
                    index={index}
                    sources={result.sources}
                />
            ))}
        </div>
    );
}
