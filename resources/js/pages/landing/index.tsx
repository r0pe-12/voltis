import { Head } from '@inertiajs/react';
import { DAWN_INTRO } from '@/features/landing/chapters/dawn';
import { LandingStory } from '@/features/landing/story/landing-story';

export default function Landing() {
    return (
        <>
            <Head title="Voltis — koliko struje može dati tvoj krov">
                <meta
                    head-key="description"
                    name="description"
                    content={DAWN_INTRO}
                />
            </Head>
            <LandingStory />
        </>
    );
}
