import { Link } from '@inertiajs/react';
import { ArrowRight, MessageCircle } from 'lucide-react';
import type { ReactNode } from 'react';
import { focusRingClass } from '@/components/app-header';
import { cn } from '@/lib/utils';
import { map } from '@/routes';
import { useChatStore } from '@/stores/chat';
import type { ChapterId } from '../lib/chapters';
import { chapterHeadingId } from '../lib/chapters';

/**
 * The pieces every chapter is built from, after docs/design/export
 * landing-N-*-1440.png and -390.png. A chapter fills a frame the size of the
 * viewport (the pinned frame of the scroll story, or its own section in the
 * static story) and places its blocks inside it: on a phone the text sits at
 * the bottom over the ink gradient, from `lg` up in a column on the left.
 */

/**
 * The `ink-950` gradient between the scene and the text (MOTION §8): the
 * left part of the frame from `lg` up, the lower part on a phone.
 */
export function SceneScrim() {
    return (
        <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-linear-to-t from-ink-950 from-18% via-ink-950/60 via-36% to-ink-950/0 to-56% lg:bg-linear-to-r lg:from-30% lg:via-ink-950/70 lg:via-46% lg:to-62%"
        />
    );
}

/**
 * The text block of a chapter. On a phone it carries its own gradient of
 * `ink-950`, from transparent above its first line to nearly solid under
 * it, so the scene fills the frame behind a text of any height and stays
 * readable. The chapter's `<section>` ignores the pointer,
 * so the scene under it stays reachable; the block takes it back while its
 * chapter is the one on screen. `className` sets the top offset and the
 * width of the column from `lg` up.
 */
export function ChapterCopy({
    className,
    children,
}: {
    className?: string;
    children: ReactNode;
}) {
    return (
        <div
            className={cn(
                'absolute inset-x-5 bottom-21 isolate flex flex-col items-start group-data-[active=true]/chapter:pointer-events-auto sm:inset-x-8 lg:inset-x-auto lg:bottom-auto lg:left-24',
                // Phone: the scene runs on under the text, darkened from just above its first line.
                'before:pointer-events-none before:absolute before:-inset-x-5 before:-top-20 before:-bottom-21 before:-z-10 before:bg-[linear-gradient(to_bottom,transparent,var(--color-ink-950)_7.5rem)] before:opacity-90 sm:before:-inset-x-8 lg:before:hidden',
                className,
            )}
        >
            {children}
        </div>
    );
}

/** The small label over a heading („PODGORICA · ZORA"). */
export function Eyebrow({
    className,
    children,
}: {
    className?: string;
    children: ReactNode;
}) {
    return (
        <p
            className={cn(
                'font-mono text-[11px] leading-4 font-medium tracking-[0.14em] text-sun-500 lg:text-xs lg:tracking-[0.22em]',
                className,
            )}
        >
            {children}
        </p>
    );
}

/**
 * The heading of a chapter: the only `<h1>` of the page in chapter 1, an
 * `<h2>` in the others. `className` sets the size where a frame differs.
 */
export function ChapterHeading({
    id,
    className,
    children,
}: {
    id: ChapterId;
    className?: string;
    children: ReactNode;
}) {
    const Heading = id === 1 ? 'h1' : 'h2';

    return (
        <Heading
            id={chapterHeadingId(id)}
            className={cn(
                'font-display text-[32px] leading-9 font-bold tracking-[-0.064em] text-white lg:text-[53px] lg:leading-[58px]',
                className,
            )}
        >
            {children}
        </Heading>
    );
}

/** The paragraph under a heading. */
export function Lead({
    className,
    children,
}: {
    className?: string;
    children: ReactNode;
}) {
    return (
        <p
            className={cn(
                'text-base leading-6 text-ink-200 lg:text-lg lg:leading-[29px] lg:tracking-[0.025em]',
                className,
            )}
        >
            {children}
        </p>
    );
}

const buttonClass =
    'inline-flex h-13 items-center justify-center gap-2 rounded-md px-6 text-base font-semibold whitespace-nowrap transition-colors duration-(--duration-fast)';

/** The primary button of the landing: on to the map (`/mapa`). */
export function MapLink({
    className,
    children,
}: {
    className?: string;
    children: ReactNode;
}) {
    return (
        <Link
            href={map.url()}
            className={cn(
                buttonClass,
                'bg-sun-500 text-ink-950 hover:bg-sun-600',
                focusRingClass('dark'),
                className,
            )}
        >
            {children}
            <ArrowRight aria-hidden="true" className="size-[18px]" />
        </Link>
    );
}

/** Opens the guided conversation in the floating chat panel. */
export function AssistantButton({ className }: { className?: string }) {
    return (
        <button
            type="button"
            onClick={() => useChatStore.getState().setOpen(true)}
            className={cn(
                buttonClass,
                'border border-white/60 bg-white/8 text-white hover:bg-white/15',
                focusRingClass('dark'),
                className,
            )}
        >
            <MessageCircle aria-hidden="true" className="size-[18px]" />
            Pitaj Voltis asistenta
        </button>
    );
}

/**
 * A placeholder for a number that is still loading, inline in a sentence or
 * in place of a source pill. It pulses unless the visitor asked for less
 * motion (MOTION §4).
 */
export function InlineSkeleton({ className }: { className?: string }) {
    return (
        <span
            data-slot="skeleton"
            aria-hidden="true"
            className={cn(
                'inline-block h-4 w-8 animate-pulse rounded-sm bg-white/15 align-middle motion-reduce:animate-none',
                className,
            )}
        />
    );
}

/**
 * What a chapter shows when the showcase did not arrive: a message and a
 * retry, never a number.
 */
export function ShowcaseError({
    retry,
    className,
}: {
    retry: () => void;
    className?: string;
}) {
    return (
        <div
            role="status"
            className={cn('flex flex-wrap items-center gap-x-3', className)}
        >
            <p className="text-sm text-ink-200">
                Podaci trenutno nijesu dostupni.
            </p>
            <button
                type="button"
                onClick={retry}
                className={cn(
                    'inline-flex h-11 items-center rounded-md px-1 text-sm font-semibold text-sun-400 underline-offset-4 hover:underline',
                    focusRingClass('dark'),
                )}
            >
                Pokušaj ponovo
            </button>
        </div>
    );
}
