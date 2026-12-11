import { Head } from '@inertiajs/react';
import { lazy, Suspense, useEffect, useState } from 'react';
import { DAWN_INTRO } from '@/features/landing/chapters/dawn';
import type { ChapterId } from '@/features/landing/lib/chapters';
import { LandingStory } from '@/features/landing/story/landing-story';
import type { ShowcaseSide } from '@/types/contracts';

/** A still of the scene for the static story; `three` loads only then. */
const StillFrame = lazy(() => import('@/features/landing/scene/still-frame'));

const SIDES: readonly ShowcaseSide[] = ['south', 'southeast', 'east', 'north'];

type Still = { chapter: ChapterId; side?: ShowcaseSide };

/** `?still=1…7[&side=…]` asks for a still of one chapter instead of the story. */
function readStill(search: string): Still | null {
    const query = new URLSearchParams(search);
    const chapter = Number(query.get('still'));

    if (!Number.isInteger(chapter) || chapter < 1 || chapter > 7) {
        return null;
    }

    const side = SIDES.find((s) => s === query.get('side'));

    return { chapter: chapter as ChapterId, side };
}

export default function Landing() {
    const [still, setStill] = useState<Still | null>(null);

    useEffect(() => {
        // The server renders the story; a still is decided in the browser.
        setStill(readStill(window.location.search));
    }, []);

    return (
        <>
            <Head title="Voltis — koliko struje može dati tvoj krov">
                <meta
                    head-key="description"
                    name="description"
                    content={DAWN_INTRO}
                />
            </Head>
            {still === null ? (
                <LandingStory />
            ) : (
                <Suspense fallback={null}>
                    <StillFrame chapter={still.chapter} side={still.side} />
                </Suspense>
            )}
        </>
    );
}
