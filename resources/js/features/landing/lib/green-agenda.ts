import { formatNumber } from '@/lib/format';
import type { ShowcaseResponse, SourceInfo, Sourced } from '@/types/contracts';
import { chapterProgress } from './chapters';
import { easeInOut } from './easing';

/**
 * Chapter 6, „Zelena agenda": what the CO₂ card can say with the data it
 * has, and how far the CEDIS papers have filled themselves at the chapter's
 * local progress (docs/design/MOTION.md §2.8). No CO₂ number or factor
 * lives here: they all come from the showcase.
 */

export type Co2View =
    | { kind: 'yearly'; kg: number; factor: number }
    | { kind: 'factor'; factor: number }
    | { kind: 'unconfirmed' };

/**
 * The CO₂ card: the yearly saving of the example roof when there is one,
 * else the factor alone; „nepotvrđeno" when the factor has no value or its
 * source still needs confirming.
 */
export function co2View(
    factor: Sourced<number | null>,
    yearly: ShowcaseResponse['yearly'],
    sources: Record<string, SourceInfo>,
): Co2View {
    if (factor.value === null || sources[factor.src]?.needs_source === true) {
        return { kind: 'unconfirmed' };
    }

    const kg = yearly.co2_kg_year.value;

    return kg === null
        ? { kind: 'factor', factor: factor.value }
        : { kind: 'yearly', kg, factor: factor.value };
}

/** At most this many decimals of the factor are shown. */
const FACTOR_DECIMALS = 3;

/**
 * The factor as `parameters` has it: as many decimals as the value carries,
 * at most three („0,739", „1").
 */
export function factorText(factor: number): string {
    let decimals = 0;

    while (
        decimals < FACTOR_DECIMALS &&
        Math.abs(Number(factor.toFixed(decimals)) - factor) > 1e-9
    ) {
        decimals += 1;
    }

    return formatNumber(factor, decimals);
}

export type PaperStatus = 'waiting' | 'filling' | 'filled';

export type PaperworkState = {
    dev001: PaperStatus;
    dev002: { status: PaperStatus; progress: number };
    annex1: { status: PaperStatus; progress: number };
};

/** The local progress at which 153-DEV-001 is filled. */
const DEV001_AT = 0.25;

/** 153-DEV-002 fills over this range, then Prilog 1 over the next. */
const DEV002: readonly [number, number] = [0.3, 0.6];

const ANNEX1: readonly [number, number] = [0.6, 0.8];

function fill([from, to]: readonly [number, number], t: number) {
    if (t < from) {
        return { status: 'waiting' as const, progress: 0 };
    }

    if (t >= to) {
        return { status: 'filled' as const, progress: 1 };
    }

    return { status: 'filling' as const, progress: (t - from) / (to - from) };
}

/**
 * The three papers at local progress `t` of chapter 6 (MOTION §2.8):
 * 153-DEV-001 is filled at 0.25, 153-DEV-002 fills over 0.30–0.60 and
 * Prilog 1 over 0.60–0.80.
 */
export function paperworkState(t: number): PaperworkState {
    return {
        dev001: t >= DEV001_AT ? 'filled' : 'waiting',
        dev002: fill(DEV002, t),
        annex1: fill(ANNEX1, t),
    };
}

/** The scene turns green over this part of chapter 6 (MOTION §2.2). */
const GREEN_UNTIL = 0.4;

/**
 * How green the house scene is at progress `p`, 0–1: none before chapter 6,
 * growing over `t` 0–0.4 of it, full from there on (MOTION §2.1, §2.2).
 */
export function greenAt(p: number): number {
    return easeInOut(Math.min(1, chapterProgress(p, 6) / GREEN_UNTIL));
}
