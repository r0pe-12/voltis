import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import type { Mesh } from 'three';
import { BoxGeometry, CylinderGeometry, MeshStandardMaterial } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { activeChapter, chapterProgress } from '../lib/chapters';
import { easeOut } from '../lib/easing';
import { useStory } from '../story/story-context';

/**
 * The grid pole the energy line runs to (MOTION §2.1, kadar 4): a post
 * 7.2 m tall with two cross-arms at (12, 0, 6.5), from chapter 4 on. It
 * rises out of the ground over the first part of chapter 4 instead of
 * appearing at once.
 */

const HEIGHT = 7.2;

const RISE = 0.25;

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
        if (pole.current === null) {
            return;
        }

        const p = progress.get();
        const chapter = activeChapter(p);
        const risen =
            chapter > 4
                ? 1
                : chapter === 4
                  ? easeOut(Math.min(1, chapterProgress(p, 4) / RISE))
                  : 0;
        pole.current.visible = risen > 0;
        pole.current.scale.set(1, Math.max(0.001, risen), 1);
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
