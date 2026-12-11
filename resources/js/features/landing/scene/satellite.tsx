import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import type { BufferGeometry, Group } from 'three';
import { BoxGeometry, IcosahedronGeometry, MeshStandardMaterial } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Vec3 } from '../lib/camera';
import { activeChapter, chapterProgress } from '../lib/chapters';
import { useStory } from '../story/story-context';

/**
 * The night of chapter 5 (MOTION §2.1, §2.2, kadar 5): a satellite over the
 * house gliding along X — the measurement comes from above — and a few
 * low-poly clouds hanging low over the scene. Seen in chapter 5 only, fading
 * in and out at its ends.
 */

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

/**
 * Clouds after kadar 5, placed for the camera of chapter 5: one low over the
 * plot left of the house, two higher on the right against the hills.
 */
const CLOUDS: { at: Vec3; scale: number }[] = [
    { at: [-13.3, 6.9, -8.4], scale: 1.1 },
    { at: [-18.5, 10.4, -38.6], scale: 1.8 },
    { at: [-3.8, 7.3, -23.6], scale: 0.9 },
];

/**
 * The satellite glides 6 m along X over the chapter (MOTION §2.2). At the
 * prototype's height of 17 m it stays above the top of the frame with this
 * camera, so it flies lower and further back, where kadar 5 has it.
 */
const SATELLITE = { x: -30, y: 10.5, z: -20, scale: 0.6 };

/** A cloud: a few rough balls side by side with a flat underside. */
function cloudGeometry(at: Vec3, scale: number): BufferGeometry {
    const puffs: [number, number, number, number][] = [
        [-1.3, 0, 0, 1],
        [0, 0.35, 0.1, 1.35],
        [1.35, 0.05, -0.1, 1.05],
        [0.5, 0, 0.6, 0.9],
    ];

    return mergeGeometries(
        puffs.map(([x, y, z, r]) =>
            new IcosahedronGeometry(r, 0)
                .scale(1, 0.62, 0.9)
                .translate(x, y, z)
                .scale(scale, scale, scale)
                .translate(...at),
        ),
    );
}

export function Satellite() {
    const { progress } = useStory();
    const satellite = useRef<Group>(null);
    const parts = useMemo(() => {
        const fade = (color: string, roughness = 0.9) =>
            new MeshStandardMaterial({
                color,
                roughness,
                flatShading: true,
                transparent: true,
                opacity: 0,
            });
        const wings = mergeGeometries([
            new BoxGeometry(1.6, 0.05, 0.6).translate(-1.4, 0, 0),
            new BoxGeometry(1.6, 0.05, 0.6).translate(1.4, 0, 0),
        ]);

        return {
            body: new BoxGeometry(0.9, 0.6, 0.6),
            wings,
            clouds: mergeGeometries(
                CLOUDS.map(({ at, scale }) => cloudGeometry(at, scale)),
            ),
            bodyMaterial: fade('#B5BDCB', 0.6),
            wingMaterial: fade('#1A3272', 0.4),
            cloudMaterial: fade('#C3CAD6'),
        };
    }, []);

    useFrame(() => {
        const p = progress.get();
        const inChapter = activeChapter(p) === 5;
        const t = chapterProgress(p, 5);
        const opacity = inChapter
            ? clamp01(t / 0.12) * clamp01((1 - t) / 0.1)
            : 0;

        for (const material of [
            parts.bodyMaterial,
            parts.wingMaterial,
            parts.cloudMaterial,
        ]) {
            material.opacity = opacity;
            material.visible = opacity > 0;
        }

        satellite.current?.position.set(
            SATELLITE.x + 6 * t,
            SATELLITE.y,
            SATELLITE.z,
        );
    });

    return (
        <>
            <group
                ref={satellite}
                rotation={[0.3, 0.6, 0.2]}
                scale={SATELLITE.scale}
            >
                <mesh geometry={parts.body} material={parts.bodyMaterial} />
                <mesh geometry={parts.wings} material={parts.wingMaterial} />
            </group>
            <mesh geometry={parts.clouds} material={parts.cloudMaterial} />
        </>
    );
}
