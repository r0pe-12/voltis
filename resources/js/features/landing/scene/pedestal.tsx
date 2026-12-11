import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import type { Group, InstancedMesh } from 'three';
import {
    BoxGeometry,
    MeshStandardMaterial,
    Object3D,
    RingGeometry,
} from 'three';
import { activeChapter, chapterProgress } from '../lib/chapters';
import { useStory } from '../story/story-context';

/**
 * The turntable of chapter 3 (MOTION §2.1, §2.2, kadar 3): a ring on the
 * plot (r 10.4–11.6) with 72 ticks, a long one every 45°. It does not turn
 * with the house, like the dial under a pointer, and fades in at the start
 * of the chapter and out at its end.
 */

const TICKS = 72;

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

/** `opacity = clamp(t / 0.15) · clamp((1 − t) / 0.1)` in chapter 3, else 0. */
export function pedestalOpacityAt(p: number): number {
    if (activeChapter(p) !== 3) {
        return 0;
    }

    const t = chapterProgress(p, 3);

    return clamp01(t / 0.15) * clamp01((1 - t) / 0.1);
}

export function Pedestal() {
    const { progress } = useStory();
    const group = useRef<Group>(null);
    const ticks = useRef<InstancedMesh>(null);
    const parts = useMemo(
        () => ({
            ring: new RingGeometry(10.4, 11.6, 96).rotateX(-Math.PI / 2),
            tick: new BoxGeometry(0.07, 0.03, 0.55),
            ringMaterial: new MeshStandardMaterial({
                color: '#44526D',
                roughness: 0.9,
                transparent: true,
                opacity: 0,
                polygonOffset: true,
                polygonOffsetFactor: -1,
            }),
            tickMaterial: new MeshStandardMaterial({
                color: '#B5BDCB',
                roughness: 0.8,
                transparent: true,
                opacity: 0,
            }),
        }),
        [],
    );

    useLayoutEffect(() => {
        const mesh = ticks.current;

        if (mesh === null) {
            return;
        }

        const dummy = new Object3D();

        for (let i = 0; i < TICKS; i++) {
            const angle = (i / TICKS) * Math.PI * 2;
            dummy.position.set(
                Math.sin(angle) * 11,
                0.04,
                Math.cos(angle) * 11,
            );
            dummy.rotation.set(0, angle, 0);
            dummy.scale.set(1, 1, i % 9 === 0 ? 1.8 : 1);
            dummy.updateMatrix();
            mesh.setMatrixAt(i, dummy.matrix);
        }

        mesh.instanceMatrix.needsUpdate = true;
        mesh.computeBoundingSphere();
    }, []);

    useFrame(() => {
        const opacity = pedestalOpacityAt(progress.get());

        if (group.current !== null) {
            group.current.visible = opacity > 0;
        }

        parts.ringMaterial.opacity = opacity;
        parts.tickMaterial.opacity = opacity;
    });

    return (
        <group ref={group} name="pedestal" visible={false}>
            <mesh
                geometry={parts.ring}
                material={parts.ringMaterial}
                position={[0, 0.02, 0]}
                receiveShadow
            />
            <instancedMesh
                ref={ticks}
                args={[parts.tick, parts.tickMaterial, TICKS]}
            />
        </group>
    );
}
