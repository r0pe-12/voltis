import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import { BoxGeometry, ConeGeometry, MeshStandardMaterial } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { useStory } from '../story/story-context';
import { pedestalOpacityAt } from './pedestal';

/**
 * The arrow on the ground in front of the tracked roof plane (MOTION §2.1,
 * §2.5): a strip and a head in `sun-500`, a child of the house group, so it
 * turns with the house and always points where the roof faces. Seen in
 * chapter 3 only, fading with the turntable. It floats a little above the
 * stones of the path it crosses.
 */

const SUN_500 = '#F5A300';

const HEIGHT = 0.14;

export function SideArrow() {
    const { progress } = useStory();
    const parts = useMemo(() => {
        const head = new ConeGeometry(0.62, 1.2, 3)
            .rotateX(Math.PI / 2)
            .translate(0, HEIGHT, 7.4);
        const strip = new BoxGeometry(0.28, 0.06, 2.6)
            .translate(0, HEIGHT, 5.6)
            .toNonIndexed();

        return {
            geometry: mergeGeometries([strip, head.toNonIndexed()]),
            material: new MeshStandardMaterial({
                color: SUN_500,
                emissive: SUN_500,
                emissiveIntensity: 0.6,
                roughness: 0.6,
                transparent: true,
                opacity: 0,
            }),
        };
    }, []);

    useFrame(() => {
        const opacity = pedestalOpacityAt(progress.get());
        parts.material.opacity = opacity;
        parts.material.visible = opacity > 0;
    });

    return <mesh geometry={parts.geometry} material={parts.material} />;
}
