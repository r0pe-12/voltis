import type { ChapterId } from '../lib/chapters';
import { ChapterCopy, ChapterHeading, Eyebrow, Lead } from './chapter-frame';

/**
 * Chapter 2, „Sunce i sjenke" (landing-2-sunce-1440/390). The heading and the
 * text; the three inputs with their sources and the time bar come with the
 * chapter's own task.
 */
export function SunAndShadows({ id }: { id: ChapterId }) {
    return (
        <ChapterCopy className="max-lg:min-h-[309px] lg:top-[26.3vh] lg:w-[561px]">
            <Eyebrow>SAMO ZA TVOJ KROV</Eyebrow>
            <ChapterHeading id={id} className="mt-2.5 lg:mt-6">
                Svaki krov ima svoje sunce
            </ChapterHeading>
            <Lead className="mt-3.5 lg:mt-[25px]">
                <span className="max-lg:hidden">
                    Računamo kako sunce prelazi baš preko tvoje adrese i kada na
                    krov pada sjenka brda ili susjednih zgrada — sat po sat.
                </span>
                <span className="lg:hidden">
                    Putanja sunca iznad tvoje adrese i sjenka brda i susjednih
                    zgrada, sat po sat.
                </span>
            </Lead>
        </ChapterCopy>
    );
}
