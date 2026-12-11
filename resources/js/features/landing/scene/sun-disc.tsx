import { useFrame, useThree } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import type {
    Group,
    MeshBasicMaterial,
    PerspectiveCamera,
    SpriteMaterial,
} from 'three';
import {
    BufferGeometry,
    Float32BufferAttribute,
    Line,
    LineDashedMaterial,
} from 'three';
import { activeChapter, chapterProgress } from '../lib/chapters';
import { useStory } from '../story/story-context';
import { Halo } from './halo';

/**
 * The sun of chapter 2 as a sign (MOTION §2.3, kadar 2): a glowing `sun-500`
 * disc on a thin arc, in a plane behind the house that faces the camera. The
 * disc goes from the left end of the arc to the right end while the chapter
 * runs; the light itself still comes from `sunAt`. Out of chapter 2 it is
 * not in the frame.
 */

const SUN_500 = '#F5A300';

/**
 * Metres in front of the camera: behind the house, the trees and the edge
 * of the plot, in front of the hills. The camera of chapter 2 looks down
 * past the horizon, so the arc stands over the hills and sets behind the
 * edge of the plot.
 */
const DEPTH = 56;

/**
 * Where the arc sits in the frame, after kadar 2: the centre as a part of
 * the width (x) and height (y), the half-width as a part of the width, the
 * height of the arc and the disc's diameter as parts of the height.
 */
const LAYOUT = {
    desktop: { x: 0.64, y: 0.33, rx: 0.27, ry: 0.2, disc: 0.085 },
    phone: { x: 0.4, y: 0.29, rx: 0.55, ry: 0.19, disc: 0.065 },
};

/** The disc fades in and out over this part of the chapter. */
const FADE = 0.06;

const ARC_SEGMENTS = 96;

const ARC_OPACITY = 0.25;

const HALO_OPACITY = 0.7;

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

/** Upper half of a unit circle, from the left end to the right end. */
function arcLine(): Line {
    const points: number[] = [];

    for (let i = 0; i <= ARC_SEGMENTS; i++) {
        const angle = Math.PI * (1 - i / ARC_SEGMENTS);
        points.push(Math.cos(angle), Math.sin(angle), 0);
    }

    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(points, 3));
    const line = new Line(
        geometry,
        new LineDashedMaterial({
            color: '#FFFFFF',
            dashSize: 0.012,
            gapSize: 0.018,
            transparent: true,
            opacity: ARC_OPACITY,
            depthWrite: false,
            fog: false,
        }),
    );
    line.computeLineDistances();
    line.frustumCulled = false;

    return line;
}

export function SunDisc() {
    const { progress } = useStory();
    const camera = useThree((state) => state.camera) as PerspectiveCamera;
    const size = useThree((state) => state.size);
    const group = useRef<Group>(null);
    const disc = useRef<Group>(null);
    const discMaterial = useRef<MeshBasicMaterial>(null);
    const halo = useRef<SpriteMaterial | null>(null);
    const arc = useMemo(arcLine, []);

    useFrame(() => {
        const root = group.current;
        const p = progress.get();
        const t = chapterProgress(p, 2);
        const fade =
            activeChapter(p) === 2
                ? clamp01(t / FADE) * clamp01((1 - t) / FADE)
                : 0;

        if (root === null || disc.current === null) {
            return;
        }

        root.visible = fade > 0;

        if (!root.visible) {
            return;
        }

        // Follow the camera: the group is the camera's own frame.
        camera.updateMatrixWorld();
        root.position.copy(camera.position);
        root.quaternion.copy(camera.quaternion);

        // Pixels of the frame to metres at DEPTH, through the shifted view.
        const { width, height } = size;
        const layout = width < height ? LAYOUT.phone : LAYOUT.desktop;
        const metresPerPixel =
            (DEPTH * Math.tan((camera.fov * Math.PI) / 360)) / (height / 2);
        const offsetX = camera.view?.enabled ? camera.view.offsetX : 0;
        const offsetY = camera.view?.enabled ? camera.view.offsetY : 0;
        const centreX =
            (layout.x * width + offsetX - width / 2) * metresPerPixel;
        const centreY =
            -(layout.y * height + offsetY - height / 2) * metresPerPixel;
        const radiusX = layout.rx * width * metresPerPixel;
        const radiusY = layout.ry * height * metresPerPixel;
        const angle = Math.PI * (1 - t);

        arc.position.set(centreX, centreY, -DEPTH);
        arc.scale.set(radiusX, radiusY, 1);
        (arc.material as LineDashedMaterial).opacity = ARC_OPACITY * fade;

        disc.current.position.set(
            centreX + radiusX * Math.cos(angle),
            centreY + radiusY * Math.sin(angle),
            -DEPTH + 0.5,
        );
        disc.current.scale.setScalar(
            (layout.disc * height * metresPerPixel) / 2,
        );

        if (discMaterial.current !== null) {
            discMaterial.current.opacity = fade;
        }

        if (halo.current !== null) {
            halo.current.opacity = HALO_OPACITY * fade;
        }
    });

    return (
        <group ref={group} visible={false}>
            <primitive object={arc} />
            <group ref={disc}>
                <mesh>
                    <sphereGeometry args={[1, 24, 16]} />
                    <meshBasicMaterial
                        ref={discMaterial}
                        color={SUN_500}
                        transparent
                        depthWrite={false}
                        fog={false}
                        toneMapped={false}
                    />
                </mesh>
                <Halo
                    position={[0, 0, -0.3]}
                    size={5.5}
                    color={SUN_500}
                    materialRef={(material) => {
                        halo.current = material;
                    }}
                />
            </group>
        </group>
    );
}
