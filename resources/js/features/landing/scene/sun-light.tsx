import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type { DirectionalLight, HemisphereLight } from 'three';
import { Color } from 'three';
import { greenAt } from '../lib/green-agenda';
import { chapterBlend } from '../lib/sky';
import { sunAt, sunDirection } from '../lib/sun-path';
import { useStory } from '../story/story-context';

/**
 * The two lights of the house scene (MOTION §2.1, §2.3, §7): the sun, the
 * only light with a shadow, moved along `sunAt`, and a cool hemisphere
 * light. The light stands 60 m from the origin and aims at it.
 */

const SUN_DISTANCE = 60;

/**
 * Hemisphere light per chapter: a cool sky over a dark ground. Dimmer by day
 * than in the prototype, after the frames (MOTION §2.0: dusk, not noon);
 * kadar 2 and 3 are dusky, so chapters 2 and 3 are the dimmest.
 */
const HEMISPHERE = [1.15, 0.4, 0.45, 0.7, 0.8, 1.0];

/**
 * The sun of `sunAt` is the prototype's; the frames of chapters 2 and 3 light
 * the house from a lower, dimmer sun, so its strength is scaled per chapter.
 */
const SUN_SCALE = [1, 0.42, 0.55, 1, 1, 1];

const GROUND_NIGHT = '#1B2740';

const NIGHT = new Color(GROUND_NIGHT);

/** Chapter 6: the hemisphere's ground turns green with the plot. */
const GREEN = new Color('#2F5A45');

export function SunLight({ shadowMapSize }: { shadowMapSize: number }) {
    const { progress } = useStory();
    const sun = useRef<DirectionalLight>(null);
    const sky = useRef<HemisphereLight>(null);

    useFrame(() => {
        const p = progress.get();
        const state = sunAt(p);

        if (sun.current !== null) {
            const [x, y, z] = sunDirection(
                state.azimuthDeg,
                state.elevationDeg,
            );
            sun.current.position.set(
                x * SUN_DISTANCE,
                y * SUN_DISTANCE,
                z * SUN_DISTANCE,
            );
            sun.current.intensity =
                state.intensity * chapterBlend(p, SUN_SCALE);
            sun.current.color.set(state.color);
        }

        if (sky.current !== null) {
            sky.current.intensity = chapterBlend(p, HEMISPHERE);
            sky.current.groundColor.lerpColors(NIGHT, GREEN, greenAt(p));
        }
    });

    return (
        <>
            <hemisphereLight ref={sky} args={['#8FA3C0', GROUND_NIGHT, 0.95]} />
            <directionalLight
                ref={sun}
                castShadow
                shadow-mapSize={[shadowMapSize, shadowMapSize]}
                shadow-bias={-0.0002}
                shadow-normalBias={0.09}
                shadow-camera-left={-28}
                shadow-camera-right={28}
                shadow-camera-top={28}
                shadow-camera-bottom={-28}
                shadow-camera-near={1}
                shadow-camera-far={160}
            />
        </>
    );
}
