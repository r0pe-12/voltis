import type { ChapterId } from '../lib/chapters';
import { ChapterCopy, ChapterHeading, Eyebrow, Lead } from './chapter-frame';

/**
 * Chapter 4, „Paneli i tok energije" (landing-4-paneli-1440/390). The heading
 * and the text; the roof → house → grid nodes, the source of the yearly
 * settlement and the panel facts come with the chapter's own task.
 */
export function Panels({ id }: { id: ChapterId }) {
    return (
        <ChapterCopy className="max-lg:min-h-[249px] lg:top-[23.4vh] lg:w-[560px]">
            <Eyebrow>VIŠAK IDE U MREŽU</Eyebrow>
            <ChapterHeading id={id} className="mt-2.5 lg:mt-6">
                Što ne potrošiš, mreža ti vrati
            </ChapterHeading>
            <Lead className="mt-3.5 lg:mt-[25px]">
                <span className="max-lg:hidden">
                    Paneli prvo napajaju kuću. Višak ide u mrežu i računa ti se,
                    pa ga iskoristiš kad sunca nema. Obračun je jednom godišnje,
                    1. aprila.
                </span>
                <span className="lg:hidden">
                    Višak ide u mrežu i računa ti se. Obračun je jednom
                    godišnje, 1. aprila.
                </span>
            </Lead>
        </ChapterCopy>
    );
}
