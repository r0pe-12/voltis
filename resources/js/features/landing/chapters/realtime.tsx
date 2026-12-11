import type { ChapterId } from '../lib/chapters';
import { ChapterCopy, ChapterHeading, Eyebrow, Lead } from './chapter-frame';

/**
 * Chapter 5, „Realno vrijeme" (landing-5-realno-vrijeme-1440/390). The
 * heading and the text; the chart of the example roof comes with the
 * chapter's own task, between the two paragraphs: from `lg` up the text is
 * over the chart, on a phone a shorter one is under it.
 */
export function Realtime({ id }: { id: ChapterId }) {
    return (
        <ChapterCopy className="max-lg:min-h-[465px] lg:top-[13.4vh] lg:w-[640px]">
            <Eyebrow>REALNO VRIJEME · SVAKOG SATA</Eyebrow>
            <ChapterHeading
                id={id}
                className="mt-2.5 text-[28px] leading-8 lg:mt-4 lg:text-[49px] lg:leading-[58px]"
            >
                Očekivano, izmjereno, stvarno
            </ChapterHeading>
            <Lead className="mt-4 max-lg:hidden">
                Svakog sata upisujemo prognozu i satelitsko mjerenje za tvoj
                krov. Ti dodaš stvarnu proizvodnju i odmah vidiš radi li sistem
                kako treba.
            </Lead>
            <Lead className="mt-auto lg:hidden">
                Prognoza i satelit svakog sata; ti dodaš stvarnu proizvodnju.
            </Lead>
        </ChapterCopy>
    );
}
