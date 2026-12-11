import { startTransition, useEffect, useState } from 'react';
import { useShowcase } from '../data/use-showcase';
import type { RenderMode } from '../lib/render-mode';
import { detectRenderMode, probeEnvironment } from '../lib/render-mode';
import { ScrollStory } from './scroll-story';
import { StaticStory } from './static-story';

/**
 * The landing (`/`): a story in seven chapters. On a capable device it is
 * the pinned scroll story with the 3D scene; with reduced motion, without
 * WebGL or on a weak device the same chapters stand one under another. The
 * scene can also give up while running and hand over to the static story.
 *
 * The server knows nothing of the device, so it renders the static story
 * (readable without JavaScript too) and the first client render repeats it
 * for hydration; the device is probed only after mount.
 */
export function LandingStory() {
    const showcase = useShowcase();
    const [mode, setMode] = useState<RenderMode>('static');

    useEffect(() => {
        // The probe needs `window` and a WebGL context: after hydration only.
        const detected = detectRenderMode(probeEnvironment());
        // The scroll story is a large tree: rendered as a transition, React
        // splits it into short slices instead of one long task (a fifth of a
        // second on a phone) while the static story stays on screen.
        startTransition(() => setMode(detected));
    }, []);

    return mode === 'scene' ? (
        <ScrollStory showcase={showcase} onDegrade={() => setMode('static')} />
    ) : (
        <StaticStory showcase={showcase} />
    );
}
