import {
    BadgeCheck,
    ChevronsDown,
    MousePointer2,
    Timer,
    UserRoundX,
} from 'lucide-react';
import type { ChapterId } from '../lib/chapters';
import { useStory } from '../story/story-context';
import {
    AssistantButton,
    ChapterCopy,
    ChapterHeading,
    Eyebrow,
    Lead,
    MapLink,
} from './chapter-frame';

/** The introduction of the landing; also the page's description. */
export const DAWN_INTRO =
    'Voltis za tvoj krov u Crnoj Gori procjenjuje koliko struje daje, koliko štedi i za koliko se isplati. Poslije ugradnje svaki dan provjerava radi li sve kako treba.';

const PROMISES = [
    { icon: UserRoundX, label: 'bez prijave' },
    { icon: Timer, label: '1–2 minuta' },
    { icon: BadgeCheck, label: 'svaki broj ima izvor' },
];

/**
 * Chapter 1, „Zora" (landing-1-zora-1440/390): the question of the page and
 * the two ways on — the map and the assistant. Visible from the first paint.
 */
export function Dawn({ id }: { id: ChapterId }) {
    const { mode } = useStory();

    return (
        <>
            <ChapterCopy className="lg:top-[23.889vh] lg:w-[720px]">
                <Eyebrow>PODGORICA · ZORA</Eyebrow>
                <ChapterHeading
                    id={id}
                    className="mt-2.5 text-[38px] leading-[42px] lg:mt-6 lg:text-[68px] lg:leading-[74px]"
                >
                    Koliko struje može dati tvoj krov?
                </ChapterHeading>
                <Lead className="mt-3.5 lg:mt-[27px] lg:max-w-[640px]">
                    <span className="max-lg:hidden">{DAWN_INTRO}</span>
                    <span className="lg:hidden">
                        Koliko struje daje, koliko štedi i za koliko se isplati
                        — baš tvoj krov.
                    </span>
                </Lead>
                <div className="mt-[19px] flex w-full flex-col gap-2.5 lg:mt-[31px] lg:w-auto lg:flex-row lg:gap-3">
                    <MapLink>Procijeni krov na mapi</MapLink>
                    <AssistantButton />
                </div>
                <ul className="mt-[27px] flex gap-5 text-sm text-ink-200 max-lg:hidden">
                    {PROMISES.map(({ icon: Icon, label }) => (
                        <li key={label} className="flex items-center gap-2">
                            <Icon
                                aria-hidden="true"
                                className="size-4 text-sun-400"
                            />
                            {label}
                        </li>
                    ))}
                </ul>
            </ChapterCopy>

            {mode === 'scene' && (
                <>
                    <p
                        aria-hidden="true"
                        className="absolute top-[13.5vh] right-[214px] hidden h-7 items-center gap-2 rounded-full bg-white/10 px-3 text-xs text-ink-200 lg:[@media(hover:hover)]:flex"
                    >
                        <MousePointer2 className="size-3.5" />
                        kamera prati miš
                    </p>
                    <p
                        aria-hidden="true"
                        className="absolute inset-x-0 bottom-[50px] flex flex-col items-center gap-2 font-mono text-[10px] leading-3 tracking-[0.25em] text-ink-400 max-lg:hidden"
                    >
                        SKROLUJ
                        <ChevronsDown className="size-4 text-white" />
                    </p>
                </>
            )}
        </>
    );
}
