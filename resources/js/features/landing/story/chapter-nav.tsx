import { Link } from '@inertiajs/react';
import { focusRingClass } from '@/components/app-header';
import { cn } from '@/lib/utils';
import { map } from '@/routes';
import type { ChapterId } from '../lib/chapters';
import { CHAPTERS } from '../lib/chapters';

/** „SUNCE I SJENKE" → „Sunce i sjenke", for the names of the nav buttons. */
function chapterName(navLabel: string): string {
    return (
        navLabel.charAt(0) + navLabel.slice(1).toLocaleLowerCase('sr-Latn-ME')
    );
}

/**
 * „Preskoči priču": the first stop of the keyboard in the story, straight to
 * the map. Like the layout's own skip link it shows only while focused.
 */
export function SkipStoryLink() {
    return (
        <Link
            href={map.url()}
            className={cn(
                'sr-only rounded-md bg-card text-sm font-semibold text-ink-950 shadow-md focus:not-sr-only focus:absolute focus:top-20 focus:left-4 focus:z-50 focus:px-4 focus:py-2',
                focusRingClass('dark'),
            )}
        >
            Preskoči priču
        </Link>
    );
}

/**
 * „03 / 07 · STRANA KROVA" at the bottom left of a frame. On a phone the
 * last chapter has the attribution of the scene in that corner instead.
 */
export function ChapterCounter({ id }: { id: ChapterId }) {
    const { navLabel } = CHAPTERS[id - 1];

    return (
        <p
            className={cn(
                'pointer-events-none absolute bottom-[21px] left-5 font-mono text-[11px] leading-4 tracking-[0.12em] text-ink-400 sm:left-8 lg:bottom-12 lg:left-24 lg:text-xs lg:tracking-[0.125em]',
                id === 7 && 'max-lg:hidden',
            )}
        >
            {`0${id} / 07 · ${navLabel}`}
        </p>
    );
}

/**
 * The seven dots on the right edge of the pinned frame (from `lg` up) and
 * the counter at its bottom left. A dot scrolls to the start of its chapter.
 */
export function ChapterNav({
    active,
    onSelect,
}: {
    active: ChapterId;
    onSelect: (id: ChapterId) => void;
}) {
    return (
        <>
            <nav
                aria-label="Poglavlja"
                className="pointer-events-auto absolute top-1/2 right-[22px] hidden -translate-y-[calc(50%+31px)] flex-col lg:flex"
            >
                {CHAPTERS.map(({ id, navLabel }) => (
                    <button
                        key={id}
                        type="button"
                        aria-label={`Poglavlje ${id}: ${chapterName(navLabel)}`}
                        aria-current={id === active ? 'step' : undefined}
                        onClick={() => onSelect(id)}
                        className={cn(
                            'group/dot grid w-11 cursor-pointer place-items-center rounded-full py-[5px]',
                            focusRingClass('dark'),
                        )}
                    >
                        <span
                            className={cn(
                                'block w-1.5 rounded-full',
                                id === active
                                    ? 'h-[30px] bg-sun-500'
                                    : 'h-1.5 bg-white/45 transition-colors duration-(--duration-fast) group-hover/dot:bg-white',
                            )}
                        />
                    </button>
                ))}
            </nav>
            <ChapterCounter id={active} />
        </>
    );
}
