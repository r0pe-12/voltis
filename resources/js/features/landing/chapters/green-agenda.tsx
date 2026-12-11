import { formatNumber } from '@/lib/format';
import type { ChapterId } from '../lib/chapters';
import { useStory } from '../story/story-context';
import { ChapterCopy, ChapterHeading, Eyebrow, Lead } from './chapter-frame';

/**
 * Chapter 6, „Zelena agenda" (landing-6-zelena-agenda-1440/390). The heading
 * and the text; the CO₂ and CEDIS cards come with the chapter's own task.
 * The size limit of the simple procedure is a parameter: the sentence names
 * it only once the showcase has brought it.
 */
export function GreenAgenda({ id }: { id: ChapterId }) {
    const { showcase } = useStory();
    const maxKw =
        showcase.status === 'ready'
            ? showcase.data.facts.simplified_max_kw.value
            : null;

    return (
        <ChapterCopy className="max-lg:min-h-[299px] lg:top-[16.8vh] lg:w-[660px]">
            <Eyebrow>
                ZELENA AGENDA
                <span className="max-lg:hidden"> · MANJE PAPIRA</span>
            </Eyebrow>
            <ChapterHeading
                id={id}
                className="mt-2.5 text-[28px] leading-8 lg:mt-4 lg:text-[49px] lg:leading-[58px]"
            >
                Manje CO
                <sub className="bottom-[-0.12em] text-[0.62em]">2</sub>, bez
                papirologije
            </ChapterHeading>
            <Lead className="mt-4 max-lg:hidden">
                {maxKw === null
                    ? 'Voltis popuni'
                    : `Za sisteme do ${formatNumber(maxKw)} kW Voltis popuni`}{' '}
                CEDIS obrasce tehničkim podacima tvog krova. Lične podatke
                dodaješ ti — i oni ne napuštaju tvoj pregledač.
            </Lead>
            <Lead className="mt-auto lg:hidden">
                Lični podaci ostaju u tvom pregledaču.
            </Lead>
        </ChapterCopy>
    );
}
