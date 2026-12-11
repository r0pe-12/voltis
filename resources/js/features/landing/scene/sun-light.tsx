import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type { DirectionalLight, HemisphereLight } from 'three';
import { houseChapterAt } from '../lib/sky';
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
 * than in the prototype, after the frames (MOTION §2.0: dusk, not noon).
 */
const HEMISPHERE = [1.15, 0.9, 0.8, 0.7, 0.8, 1.0];

const GROUND_NIGHT = '#1B2740';

const GROUND_GREEN = '#2F5A45';

export function SunLight({ shadowMapSize }: { shadowMapSize: number }) {
    const { progress } = useStory();
    const sun = useRef<DirectionalLight>(null);
    const sky = useRef<HemisphereLight>(null);

    useFrame(() => {
        const p = progress.get();
        const state = sunAt(p);
        const { index } = houseChapterAt(p);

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
            sun.current.intensity = state.intensity;
            sun.current.color.set(state.color);
        }

        if (sky.current !== null) {
            sky.current.intensity = HEMISPHERE[index];
            sky.current.groundColor.set(
                index === 5 ? GROUND_GREEN : GROUND_NIGHT,
            );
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
