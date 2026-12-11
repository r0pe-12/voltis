import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import type { Mesh } from 'three';
import {
    CurvePath,
    DataTexture,
    LinearFilter,
    LineCurve3,
    MeshStandardMaterial,
    RepeatWrapping,
    TubeGeometry,
    Vector3,
} from 'three';
import type { Vec3 } from '../lib/camera';
import { activeChapter, chapterProgress } from '../lib/chapters';
import { energyDrawn } from '../lib/panel-flight';
import { useStory } from '../story/story-context';

/**
 * The energy line of chapter 4 (MOTION §2.1, §2.6, kadar 4): a glowing
 * `sun-500` tube r 0.05 from the panels down the roof, along the wall under
 * the eaves, down to the ground and across the plot to the grid pole and up
 * it. It draws itself (`setDrawRange`) from `t = 0.5` to `0.85`; then
 * brighter dashes run along it towards the house and on to the pole, one
 * dash a 1.2 s, while chapter 4 is on screen and the tab is visible. Later
 * chapters keep it drawn and still. A child of the house group.
 */

const SUN_500 = '#F5A300';

const RADIUS = 0.05;

const RADIAL_SEGMENTS = 6;

const TUBULAR_SEGMENTS = 320;

/** One dash and its gap, along the line. */
const DASH_M = 0.9;

/** A dash moves on by one dash length in this time. */
const CYCLE_S = 1.2;

/**
 * The path in the coordinates of the house: down the south roof plane in
 * the gap between the third and fourth column of panels, under the eaves to
 * the corner, down the wall, out over the ground and up the pole at
 * (12, 0, 6.5).
 */
const PATH: Vec3[] = [
    [2.37, 4.85, 0.57],
    [2.37, 3.15, 3.52],
    [2.37, 2.88, 3.52],
    [2.37, 2.88, 3.07],
    [3.3, 2.88, 3.07],
    [3.3, 0.07, 3.07],
    [3.3, 0.07, 6.5],
    [11.76, 0.07, 6.5],
    [11.76, 6.4, 6.5],
];

/** Bright dashes on a dimmer line, blended softly. */
function dashTexture(): DataTexture {
    const texels = [255, 255, 90, 90];
    const data = new Uint8Array(texels.length * 4);
    texels.forEach((value, i) => {
        data.set([value, value, value, 255], i * 4);
    });
    const texture = new DataTexture(data, texels.length, 1);
    texture.wrapS = RepeatWrapping;
    texture.magFilter = LinearFilter;
    texture.needsUpdate = true;

    return texture;
}

export function EnergyFlow() {
    const { progress } = useStory();
    const invalidate = useThree((state) => state.invalidate);
    const line = useRef<Mesh>(null);
    const parts = useMemo(() => {
        const path = new CurvePath<Vector3>();

        for (let i = 0; i < PATH.length - 1; i++) {
            path.add(
                new LineCurve3(
                    new Vector3(...PATH[i]),
                    new Vector3(...PATH[i + 1]),
                ),
            );
        }

        const geometry = new TubeGeometry(
            path,
            TUBULAR_SEGMENTS,
            RADIUS,
            RADIAL_SEGMENTS,
        );
        const dashes = dashTexture();
        dashes.repeat.set(path.getLength() / DASH_M, 1);

        return {
            geometry,
            dashes,
            indices: geometry.index?.count ?? 0,
            material: new MeshStandardMaterial({
                color: SUN_500,
                emissive: SUN_500,
                emissiveIntensity: 1.1,
                emissiveMap: dashes,
                roughness: 0.5,
            }),
        };
    }, []);

    // Back from a hidden tab: the dashes go on.
    useEffect(() => {
        const wake = () => invalidate();
        document.addEventListener('visibilitychange', wake);

        return () => document.removeEventListener('visibilitychange', wake);
    }, [invalidate]);

    useFrame((_, delta) => {
        const mesh = line.current;

        if (mesh === null) {
            return;
        }

        const p = progress.get();
        const chapter = activeChapter(p);
        const drawn =
            chapter < 4
                ? 0
                : chapter === 4
                  ? energyDrawn(chapterProgress(p, 4))
                  : 1;
        mesh.visible = drawn > 0;
        // Whole rings of the tube, so the end is never ragged.
        const ring = RADIAL_SEGMENTS * 6;
        parts.geometry.setDrawRange(
            0,
            Math.floor((parts.indices * drawn) / ring) * ring,
        );

        if (
            chapter === 4 &&
            drawn >= 1 &&
            document.visibilityState === 'visible'
        ) {
            parts.dashes.offset.x -= Math.min(delta, 0.1) / CYCLE_S;
            invalidate();
        }
    });

    return (
        <mesh
            ref={line}
            geometry={parts.geometry}
            material={parts.material}
            visible={false}
        />
    );
}
