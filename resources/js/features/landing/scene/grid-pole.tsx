import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import type { Mesh } from 'three';
import { BoxGeometry, CylinderGeometry, MeshStandardMaterial } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { activeChapter } from '../lib/chapters';
import { useStory } from '../story/story-context';

/**
 * The grid pole the energy line runs to (MOTION §2.1, kadar 4): a post
 * 7.2 m tall with two cross-arms at (12, 0, 6.5), from chapter 4 on.
 */

const HEIGHT = 7.2;

export function GridPole() {
    const { progress } = useStory();
    const pole = useRef<Mesh>(null);
    const parts = useMemo(() => {
        const post = new CylinderGeometry(0.12, 0.16, HEIGHT, 8)
            .translate(0, HEIGHT / 2, 0)
            .toNonIndexed();
        const arms = [
            new BoxGeometry(2.6, 0.18, 0.18).translate(0, 6.6, 0),
            new BoxGeometry(1.8, 0.16, 0.16).translate(0, 5.9, 0),
        ].map((arm) => arm.toNonIndexed());

        return {
            geometry: mergeGeometries([post, ...arms]),
            material: new MeshStandardMaterial({
                color: '#8691A6',
                roughness: 0.9,
                flatShading: true,
            }),
        };
    }, []);

    useFrame(() => {
        if (pole.current !== null) {
            pole.current.visible = activeChapter(progress.get()) >= 4;
        }
    });

    return (
        <mesh
            ref={pole}
            geometry={parts.geometry}
            material={parts.material}
            position={[12, 0, 6.5]}
            visible={false}
            castShadow
            receiveShadow
        />
    );
}
