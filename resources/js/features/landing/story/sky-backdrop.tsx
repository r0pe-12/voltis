import { motion, useTransform } from 'motion/react';
import { skyAt, skyCss } from '../lib/sky';
import { useStory } from './story-context';

/**
 * The sky of the house scene (MOTION §2.1): a DOM gradient behind the
 * transparent canvas, following the scroll progress. It is there before
 * `three` loads, so the first paint already has the dawn.
 */
export function SkyBackdrop() {
    const { progress } = useStory();
    const background = useTransform(progress, (p) => skyCss(skyAt(p)));

    return (
        <motion.div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{ background }}
        />
    );
}
