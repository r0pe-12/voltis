import type { ChapterId } from '../lib/chapters';
import {
    AssistantButton,
    ChapterHeading,
    Eyebrow,
    Lead,
    MapLink,
} from './chapter-frame';

/**
 * Chapter 7, „Pronađi svoj krov" (landing-7-crna-gora-podnozje-1440 and
 * landing-7-crna-gora-390). The heading, the text and the two ways on; the
 * terrain of Montenegro comes with the chapter's own task. On a phone the
 * heading is over the country and the text and buttons under it, so the
 * column spans the frame and only its two ends take the pointer.
 */
export function Montenegro({ id }: { id: ChapterId }) {
    return (
        <>
            <div className="absolute inset-x-5 top-[10.8vh] bottom-33 flex flex-col items-center sm:inset-x-8 lg:inset-x-auto lg:top-[28.8vh] lg:bottom-auto lg:left-24 lg:w-[400px] lg:items-start">
                <div className="flex flex-col items-center group-data-[active=true]/chapter:pointer-events-auto lg:items-start">
                    <Eyebrow>CRNA GORA · 3D MAPA</Eyebrow>
                    <ChapterHeading
                        id={id}
                        className="mt-3 text-center text-[42px] leading-[46px] lg:mt-5 lg:text-left lg:text-[72px] lg:leading-[78px]"
                    >
                        Pronađi svoj krov
                    </ChapterHeading>
                </div>
                <div className="mt-auto flex w-full flex-col items-center group-data-[active=true]/chapter:pointer-events-auto lg:mt-5 lg:items-start">
                    <Lead className="text-center text-[15px] leading-[22px] lg:text-left">
                        Klikni zgradu na mapi ili pusti asistenta da te vodi.
                        <span className="max-lg:hidden"> Bez prijave.</span>
                    </Lead>
                    <div className="mt-2.5 flex w-full flex-col gap-2.5 lg:mt-[34px] lg:w-[300px] lg:gap-3">
                        <MapLink className="lg:h-14">Otvori mapu</MapLink>
                        <AssistantButton className="lg:h-14" />
                    </div>
                </div>
            </div>

            <p className="absolute bottom-[18px] left-5 max-w-[290px] text-[10px] leading-[14px] text-ink-400 sm:left-8 lg:bottom-5 lg:left-24 lg:max-w-none lg:text-[11px]">
                © OpenStreetMap contributors · Teren: Mapzen / AWS Terrain
                Tiles, EU-DEM (Copernicus)
            </p>
        </>
    );
}
