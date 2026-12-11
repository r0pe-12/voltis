import type { ChapterId } from '../lib/chapters';
import { ChapterCopy, ChapterHeading, Eyebrow, Lead } from './chapter-frame';

/**
 * Chapter 3, „Strana krova" (landing-3-strana-krova-1440/390). The heading
 * and the text; the card with the sides of the roof and their share comes
 * with the chapter's own task, every figure from the showcase.
 */
export function RoofSide({ id }: { id: ChapterId }) {
    return (
        <ChapterCopy className="max-lg:min-h-[381px] lg:top-[13.2vh] lg:w-[600px]">
            <Eyebrow>
                <span className="max-lg:hidden">PROBAJ · OKRENI KUĆU</span>
                <span className="lg:hidden">OKRENI KUĆU PRSTOM</span>
            </Eyebrow>
            <ChapterHeading
                id={id}
                className="mt-2.5 text-[28px] leading-8 lg:mt-5 lg:text-[49px] lg:leading-[53px]"
            >
                Na koju stranu gleda tvoj krov?
            </ChapterHeading>
            <Lead className="mt-5 max-lg:hidden">
                Okreni kuću i vidi koliko struje daje isti krov. Kad gleda na
                jug, daje najviše. Kad gleda na sjever, skoro upola manje.
            </Lead>
        </ChapterCopy>
    );
}
