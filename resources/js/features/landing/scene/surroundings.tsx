import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import type {
    BufferGeometry,
    InstancedMesh,
    MeshBasicMaterial,
    PointsMaterial,
} from 'three';
import {
    BoxGeometry,
    BufferAttribute,
    CanvasTexture,
    Color,
    CircleGeometry,
    ConeGeometry,
    CylinderGeometry,
    DodecahedronGeometry,
    ExtrudeGeometry,
    Object3D,
    PlaneGeometry,
    Shape,
    SRGBColorSpace,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { greenAt } from '../lib/green-agenda';
import { houseChapterAt, skyAt } from '../lib/sky';
import { useStory } from '../story/story-context';
import { HOUSE } from './house';
import { sceneMaterials } from './materials';
import { Pedestal } from './pedestal';
import { seeded } from './random';

/**
 * Everything around the house (MOTION §2.1): the round plot (r 22), the land
 * beyond it, three smaller neighbours, eight low-poly trees, rocks, the
 * mountains in the fog, faint stars and the turntable of chapter 3.
 * Repeated shapes are instanced to keep the draw calls low (MOTION §7).
 */

type Placement = {
    at: [number, number, number];
    rotationY?: number;
    scale: [number, number, number] | number;
};

function place(
    instances: InstancedMesh,
    placements: readonly Placement[],
    grow = 1,
) {
    const dummy = new Object3D();
    placements.forEach(({ at, rotationY = 0, scale }, i) => {
        dummy.position.set(...at);
        dummy.rotation.set(0, rotationY, 0);

        if (typeof scale === 'number') {
            dummy.scale.setScalar(scale * grow);
        } else {
            dummy.scale.set(...scale).multiplyScalar(grow);
        }

        dummy.updateMatrix();
        instances.setMatrixAt(i, dummy.matrix);
    });
    instances.instanceMatrix.needsUpdate = true;
    instances.computeBoundingSphere();
}

function usePlacements(
    mesh: React.RefObject<InstancedMesh | null>,
    placements: readonly Placement[],
) {
    useLayoutEffect(() => {
        if (mesh.current !== null) {
            place(mesh.current, placements);
        }
    }, [mesh, placements]);
}

/** Neighbours: position, turn and size relative to the house. */
const NEIGHBORS: readonly Placement[] = [
    { at: [-10.5, 0, -6.5], rotationY: 0.5, scale: 0.62 },
    { at: [-14, 0, 3.5], rotationY: -0.3, scale: 0.55 },
    { at: [10.5, 0, -10], rotationY: 1.2, scale: 0.7 },
];

const TREES: readonly Placement[] = (
    [
        [-6.5, -3, 1.2],
        [-7.8, 5.5, 0.9],
        [11.5, 1.5, 0.9],
        [8.5, -3.5, 1.4],
        [-3, -8.5, 1.1],
        [3.5, -9.5, 1.5],
        [14, 4, 1.1],
        [-16, -6, 1.3],
    ] as const
).map(([x, z, s]) => ({ at: [x, 0, z], scale: s }));

/** Far mountains (x, z, radius, height), five-sided cones in the fog. */
const MOUNTAINS: readonly Placement[] = (
    [
        [-60, -92, 30, 22],
        [-22, -104, 38, 30],
        [20, -98, 32, 24],
        [62, -90, 34, 26],
        [100, -60, 26, 18],
        [-104, -58, 26, 17],
    ] as const
).map(([x, z, r, h]) => ({
    at: [x, -1, z],
    rotationY: x,
    // Lower than the prototype's cones, so the ridge line and the dawn
    // behind it stay in the frame of the fixed camera (kadar 1).
    scale: [r, h * 0.55, r],
}));

/** Low hills between the plot and the mountains, for layered ridges. */
const HILLS: readonly Placement[] = (() => {
    const random = seeded(11);

    return Array.from({ length: 9 }, (_, i) => {
        const bearing = (-150 + i * 16) * (Math.PI / 180);
        const distance = 58 + random() * 22;
        const r = 16 + random() * 10;

        return {
            at: [
                Math.cos(bearing) * distance,
                -1,
                Math.sin(bearing) * distance,
            ] as [number, number, number],
            rotationY: random() * 6,
            scale: [r, 6 + random() * 6, r] as [number, number, number],
        };
    });
})();

const ROCKS: readonly Placement[] = (() => {
    const random = seeded(3);
    const spots: [number, number][] = [
        [-4.5, 6.5],
        [-5.2, 7.1],
        [6.5, 9.5],
        [7.2, 9.1],
        [-11, 10],
        [15.5, -4],
        [-17.5, 2],
        [4.8, -6.8],
        [17, 9],
        [-9, -12],
    ];

    return spots.map(([x, z]) => ({
        at: [x, 0.1, z] as [number, number, number],
        rotationY: random() * 6,
        scale: 0.6 + random() * 0.7,
    }));
})();

/** House body (walls, gables, chimney) and its roof, for the neighbours. */
function neighborGeometry(): { body: BufferGeometry; roof: BufferGeometry } {
    const { TILT, HALF_SPAN, RISE, SLOPE, EAVES } = HOUSE;
    const triangle = new Shape();
    triangle.moveTo(-3, 0);
    triangle.lineTo(3, 0);
    triangle.lineTo(0, 3 * Math.tan(TILT));
    triangle.closePath();
    const gables = new ExtrudeGeometry(triangle, {
        depth: 8,
        bevelEnabled: false,
    })
        .rotateY(Math.PI / 2)
        .translate(-4, EAVES, 0);
    const walls = new BoxGeometry(8, EAVES, 6)
        .translate(0, EAVES / 2, 0)
        .toNonIndexed();
    const chimney = new BoxGeometry(0.7, 1.5, 0.7)
        .translate(2.4, 4.6, -1.2)
        .toNonIndexed();
    const planes = [1, -1].map((side) =>
        new BoxGeometry(8.7, 0.18, SLOPE + 0.1)
            .rotateX(side * TILT)
            .translate(0, EAVES + RISE / 2 + 0.05, (side * HALF_SPAN) / 2),
    );

    return {
        body: mergeGeometries([walls, gables, chimney]),
        roof: mergeGeometries(planes),
    };
}

/** Stars on a far dome; `fog: false`, so the fog does not hide them. */
function starGeometry(): Float32Array {
    const random = seeded(5);
    const count = 220;
    const positions = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
        const azimuth = random() * Math.PI * 2;
        const elevation = (4 + random() * 70) * (Math.PI / 180);
        positions.set(
            [
                Math.cos(elevation) * Math.cos(azimuth) * 320,
                Math.sin(elevation) * 320,
                Math.cos(elevation) * Math.sin(azimuth) * 320,
            ],
            i * 3,
        );
    }

    return positions;
}

/**
 * The band of dawn behind the ridges (kadar 1): a far plane facing the
 * camera, warm at the bottom and fading up and to the sides. The mountains
 * hide its lower part, so it shows as light between and above them. Its
 * strength is the glow of the DOM sky.
 */
function dawnTexture(): CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const context = canvas.getContext('2d');

    if (context !== null) {
        const up = context.createLinearGradient(0, 64, 0, 0);
        up.addColorStop(0, 'rgba(255,255,255,1)');
        up.addColorStop(0.3, 'rgba(255,255,255,0.55)');
        up.addColorStop(0.65, 'rgba(255,255,255,0.12)');
        up.addColorStop(1, 'rgba(255,255,255,0)');
        context.fillStyle = up;
        context.fillRect(0, 0, 256, 64);
        context.globalCompositeOperation = 'destination-in';
        const across = context.createLinearGradient(0, 0, 256, 0);
        across.addColorStop(0, 'rgba(0,0,0,0)');
        across.addColorStop(0.5, 'rgba(0,0,0,1)');
        across.addColorStop(1, 'rgba(0,0,0,0)');
        context.fillStyle = across;
        context.fillRect(0, 0, 256, 64);
    }

    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;

    return texture;
}

/**
 * Chapter 6 turns the plot and the trees green (MOTION §2.1, kadar 6) and
 * the trees grow from 0.9 to 1 of their full size: before it they stand at
 * the size of the other chapters, so the growth is on top of that.
 */
const GROUND_GREEN = new Color('#3B5A45');

const FOLIAGE_GREEN = new Color('#4A6B4C');

const GROUND_BASE = sceneMaterials.ground.color.clone();

const FOLIAGE_BASE = sceneMaterials.foliage.color.clone();

const TREE_GROWTH = 1 / 0.9;

/** Where the dawn band stands: far behind the house, seen from chapter 1. */
const DAWN_AT: [number, number, number] = [-125, 9, -142];

const DAWN_TURN = Math.atan2(22, 25);

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

/** Stars are faint at dawn and gone once the sun is up (chapter 2). */
function starOpacityAt(p: number): number {
    const { index, t } = houseChapterAt(p);

    if (index === 0) {
        return 0.75 - 0.25 * t;
    }

    return index === 1 ? 0.5 * (1 - clamp01(t / 0.3)) : 0;
}

export function Surroundings() {
    const { progress } = useStory();
    const m = sceneMaterials;
    const neighbors = useRef<InstancedMesh>(null);
    const neighborRoofs = useRef<InstancedMesh>(null);
    const crowns = useRef<InstancedMesh>(null);
    const trunks = useRef<InstancedMesh>(null);
    const ridges = useRef<InstancedMesh>(null);
    const rocks = useRef<InstancedMesh>(null);
    const stars = useRef<PointsMaterial>(null);
    const dawn = useRef<MeshBasicMaterial>(null);
    const green = useRef(0);

    const g = useMemo(() => {
        const { body, roof } = neighborGeometry();
        const starPositions = starGeometry();

        return {
            ground: new CylinderGeometry(22, 22, 0.6, 64),
            far: new CircleGeometry(260, 48).rotateX(-Math.PI / 2),
            body,
            roof,
            crown: new ConeGeometry(1.1, 3.4, 6).translate(0, 2.6, 0),
            trunk: new CylinderGeometry(0.16, 0.2, 1, 6).translate(0, 0.5, 0),
            ridge: new ConeGeometry(1, 1, 5).translate(0, 0.5, 0),
            rock: new DodecahedronGeometry(0.4, 0),
            stars: new BufferAttribute(starPositions, 3),
            dawn: new PlaneGeometry(420, 34),
            dawnMap: dawnTexture(),
        };
    }, []);
    const ridgePlacements = useMemo(() => [...MOUNTAINS, ...HILLS], []);

    usePlacements(neighbors, NEIGHBORS);
    usePlacements(neighborRoofs, NEIGHBORS);
    usePlacements(crowns, TREES);
    usePlacements(trunks, TREES);
    usePlacements(ridges, ridgePlacements);
    usePlacements(rocks, ROCKS);

    useFrame(() => {
        const p = progress.get();
        const w = greenAt(p);

        if (w !== green.current) {
            green.current = w;
            m.ground.color.lerpColors(GROUND_BASE, GROUND_GREEN, w);
            m.foliage.color.lerpColors(FOLIAGE_BASE, FOLIAGE_GREEN, w);
            const grow = 1 + (TREE_GROWTH - 1) * w;

            for (const trees of [crowns.current, trunks.current]) {
                if (trees !== null) {
                    place(trees, TREES, grow);
                }
            }
        }

        if (stars.current !== null) {
            const opacity = starOpacityAt(p);
            stars.current.opacity = opacity;
            stars.current.visible = opacity > 0;
        }

        if (dawn.current !== null) {
            const glow = skyAt(p).glow;
            dawn.current.opacity = Math.min(1, glow);
            dawn.current.visible = glow > 0.01;
        }
    });

    return (
        <group name="surroundings">
            <Pedestal />
            <mesh
                geometry={g.ground}
                material={m.ground}
                position={[0, -0.3, 0]}
                receiveShadow
            />
            <mesh
                geometry={g.far}
                material={m.farGround}
                position={[0, -0.62, 0]}
            />
            <instancedMesh
                ref={neighbors}
                args={[g.body, m.neighborWalls, NEIGHBORS.length]}
                castShadow
                receiveShadow
            />
            <instancedMesh
                ref={neighborRoofs}
                args={[g.roof, m.roof, NEIGHBORS.length]}
                castShadow
                receiveShadow
            />
            <instancedMesh
                ref={crowns}
                args={[g.crown, m.foliage, TREES.length]}
                castShadow
                receiveShadow
            />
            <instancedMesh
                ref={trunks}
                args={[g.trunk, m.trunks, TREES.length]}
                castShadow
            />
            <instancedMesh
                ref={ridges}
                args={[g.ridge, m.mountains, ridgePlacements.length]}
            />
            <instancedMesh
                ref={rocks}
                args={[g.rock, m.stone, ROCKS.length]}
                castShadow
                receiveShadow
            />
            <mesh
                geometry={g.dawn}
                position={DAWN_AT}
                rotation={[0, DAWN_TURN, 0]}
            >
                <meshBasicMaterial
                    ref={dawn}
                    map={g.dawnMap}
                    color="#FFB04A"
                    transparent
                    depthWrite={false}
                    fog={false}
                    toneMapped={false}
                />
            </mesh>
            <points frustumCulled={false}>
                <bufferGeometry attributes={{ position: g.stars }} />
                <pointsMaterial
                    ref={stars}
                    color="#D8DEE7"
                    size={1.4}
                    sizeAttenuation={false}
                    transparent
                    depthWrite={false}
                    fog={false}
                />
            </points>
        </group>
    );
}
