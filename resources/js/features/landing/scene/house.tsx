import { useFrame, useThree } from '@react-three/fiber';
import type { MotionValue } from 'motion/react';
import { motionValue } from 'motion/react';
import { useEffect, useMemo, useRef } from 'react';
import type {
    BufferGeometry,
    Group,
    InstancedMesh,
    SpriteMaterial,
} from 'three';
import {
    BoxGeometry,
    CylinderGeometry,
    ExtrudeGeometry,
    Object3D,
    Shape,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { create } from 'zustand';
import type { Vec3 } from '../lib/camera';
import { activeChapter } from '../lib/chapters';
import { useStory } from '../story/story-context';
import { Halo } from './halo';
import { sceneMaterials, WINDOW_LIGHT, windowGlowAt } from './materials';
import { seeded } from './random';

/**
 * The house (MOTION §2.1): a box 8 × 3 × 6 at the origin, a gable roof at 30°
 * with the ridge along X, chimney, door with a small porch, three windows
 * and a stone path. The roof plane facing +Z (south) is the "side of the
 * roof" the story follows. Later chapters hang their objects (pedestal
 * arrow, panels) into the same group, so they turn with the house.
 */

const DEG = Math.PI / 180;

const TILT = 30 * DEG;

/** Half the depth of the house under one roof plane, with the eaves. */
const HALF_SPAN = 3.4;

const RISE = HALF_SPAN * Math.tan(TILT);

const SLOPE = HALF_SPAN / Math.cos(TILT);

/** Top of the walls. */
const EAVES = 3;

/**
 * Rotation of the house about Y, in degrees. Chapter 3 (roof side) hands its
 * own spring-driven MotionValue over with `setRotation`; the house follows
 * it while chapter 3 is on screen and faces south everywhere else.
 */
export const useHouseRotation = create<{
    rotation: MotionValue<number>;
    setRotation: (rotation: MotionValue<number>) => void;
}>()((set) => ({
    rotation: motionValue(0),
    setRotation: (rotation) => set({ rotation }),
}));

function box(w: number, h: number, d: number, at: Vec3): BufferGeometry {
    return new BoxGeometry(w, h, d).translate(...at);
}

/** Walls and both gable triangles in one geometry. */
function shellGeometry(width: number, depth: number): BufferGeometry {
    const half = depth / 2;
    const triangle = new Shape();
    triangle.moveTo(-half, 0);
    triangle.lineTo(half, 0);
    triangle.lineTo(0, half * Math.tan(TILT));
    triangle.closePath();
    const gables = new ExtrudeGeometry(triangle, {
        depth: width,
        bevelEnabled: false,
    })
        .rotateY(Math.PI / 2)
        .translate(-width / 2, EAVES, 0);
    // The extrusion has no index: merge with a box without one.
    const walls = box(width, EAVES, depth, [0, EAVES / 2, 0]).toNonIndexed();

    return mergeGeometries([walls, gables]);
}

export const HOUSE = { TILT, HALF_SPAN, RISE, SLOPE, EAVES } as const;

const WINDOWS: { at: Vec3; size: Vec3; halo: Vec3 }[] = [
    { at: [-2.2, 1.6, 3.02], size: [1.1, 1.2, 0.08], halo: [-2.2, 1.6, 3.4] },
    { at: [2.2, 1.6, 3.02], size: [1.1, 1.2, 0.08], halo: [2.2, 1.6, 3.4] },
    { at: [4.02, 1.6, 0.8], size: [0.08, 1.2, 1.1], halo: [4.4, 1.6, 0.8] },
];

const CHIMNEY_TOP: Vec3 = [2.4, 5.4, -1.2];

function useHouseGeometry() {
    return useMemo(() => {
        const roofPlane = new BoxGeometry(8.7, 0.18, SLOPE + 0.1);
        const windows = mergeGeometries(
            WINDOWS.map(({ at, size }) => box(...size, at)),
        );
        // Mullions (a cross per window), door, porch canopy and posts.
        const wood = mergeGeometries([
            ...WINDOWS.flatMap(({ at, size }) => {
                const facingX = size[0] < size[2];
                const out: Vec3 = facingX
                    ? [at[0] + 0.03, at[1], at[2]]
                    : [at[0], at[1], at[2] + 0.03];

                return [
                    box(
                        ...((facingX
                            ? [0.1, 1.2, 0.08]
                            : [0.08, 1.2, 0.1]) as Vec3),
                        out,
                    ),
                    box(
                        ...((facingX
                            ? [0.1, 0.08, 1.1]
                            : [1.1, 0.08, 0.1]) as Vec3),
                        out,
                    ),
                ];
            }),
            box(1.0, 2.0, 0.08, [0, 1.0, 3.02]),
            box(2.2, 0.12, 1.3, [0, 2.5, 3.65]),
            box(0.12, 2.45, 0.12, [-0.95, 1.22, 4.2]),
            box(0.12, 2.45, 0.12, [0.95, 1.22, 4.2]),
        ]);
        const steps = mergeGeometries([
            box(1.8, 0.16, 1.2, [0, 0.08, 3.6]),
            box(1.4, 0.16, 0.5, [0, 0.24, 3.3]),
        ]);
        const lights = mergeGeometries([
            box(0.5, 0.08, 0.5, CHIMNEY_TOP),
            box(0.2, 0.28, 0.14, [0.75, 2.05, 3.1]),
        ]);

        return {
            shell: shellGeometry(8, 6),
            roofPlane,
            chimney: new BoxGeometry(0.7, 1.5, 0.7),
            windows,
            wood,
            steps,
            lights,
            stone: new CylinderGeometry(0.2, 0.23, 0.08, 7),
        };
    }, []);
}

/** Stones of the path: from the steps towards the camera, bending east. */
function usePathStones(
    mesh: React.RefObject<InstancedMesh | null>,
    count: number,
) {
    useEffect(() => {
        const stones = mesh.current;

        if (stones === null) {
            return;
        }

        const random = seeded(7);
        const dummy = new Object3D();
        const rows = count / 3;

        for (let i = 0; i < count; i++) {
            const s = Math.floor(i / 3) / (rows - 1);
            const across = (i % 3) - 1;
            const x = 2.4 * s * s - 0.5 * Math.sin(Math.PI * s);
            const z = 4.4 + 8.5 * s;
            dummy.position.set(
                x + across * 0.42 + (random() - 0.5) * 0.18,
                0.04,
                z + (random() - 0.5) * 0.2,
            );
            dummy.rotation.set(0, random() * Math.PI, 0);
            dummy.scale.setScalar(0.8 + random() * 0.45);
            dummy.updateMatrix();
            stones.setMatrixAt(i, dummy.matrix);
        }

        stones.instanceMatrix.needsUpdate = true;
    }, [mesh, count]);
}

const PATH_STONES = 66;

export function House() {
    const { progress } = useStory();
    const rotation = useHouseRotation((state) => state.rotation);
    const invalidate = useThree((state) => state.invalidate);
    const group = useRef<Group>(null);
    const stones = useRef<InstancedMesh>(null);
    const halos = useRef<(SpriteMaterial | null)[]>([]);
    const g = useHouseGeometry();
    const m = sceneMaterials;

    usePathStones(stones, PATH_STONES);

    useEffect(
        () => rotation.on('change', () => invalidate()),
        [rotation, invalidate],
    );

    useFrame(() => {
        const p = progress.get();
        const glow = windowGlowAt(p);
        m.windows.emissiveIntensity = glow;
        m.porchLight.emissiveIntensity = glow * 1.2;
        halos.current.forEach((halo) => {
            if (halo !== null) {
                halo.opacity = 0.42 * glow;
            }
        });

        if (group.current !== null) {
            group.current.rotation.y =
                activeChapter(p) === 3 ? rotation.get() * DEG : 0;
        }
    });

    return (
        <group ref={group} name="house">
            <mesh
                geometry={g.shell}
                material={m.walls}
                castShadow
                receiveShadow
            />
            {[1, -1].map((side) => (
                <mesh
                    key={side}
                    geometry={g.roofPlane}
                    material={side === 1 ? m.trackedRoof : m.roof}
                    position={[
                        0,
                        EAVES + RISE / 2 + 0.05,
                        (side * HALF_SPAN) / 2,
                    ]}
                    rotation={[side * TILT, 0, 0]}
                    castShadow
                    receiveShadow
                />
            ))}
            <mesh
                geometry={g.chimney}
                material={m.chimney}
                position={[2.4, 4.6, -1.2]}
                castShadow
                receiveShadow
            />
            <mesh geometry={g.windows} material={m.windows} />
            <mesh
                geometry={g.wood}
                material={m.wood}
                castShadow
                receiveShadow
            />
            <mesh geometry={g.steps} material={m.stone} receiveShadow />
            <mesh geometry={g.lights} material={m.porchLight} />
            <instancedMesh
                ref={stones}
                args={[g.stone, m.stone, PATH_STONES]}
                receiveShadow
            />
            {[...WINDOWS.map((w) => w.halo), CHIMNEY_TOP].map((at, i) => (
                <Halo
                    key={i}
                    position={at}
                    size={i < WINDOWS.length ? 2.6 : 1.6}
                    color={WINDOW_LIGHT}
                    materialRef={(material) => {
                        halos.current[i] = material;
                    }}
                />
            ))}
        </group>
    );
}
