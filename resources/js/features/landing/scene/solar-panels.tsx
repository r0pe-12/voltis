import type { ThreeEvent } from '@react-three/fiber';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import type { InstancedMesh, Mesh } from 'three';
import {
    BoxGeometry,
    CanvasTexture,
    Matrix4,
    MeshStandardMaterial,
    Object3D,
    SRGBColorSpace,
    Vector3,
} from 'three';
import type { Vec3 } from '../lib/camera';
import { activeChapter, chapterProgress } from '../lib/chapters';
import { PANEL_COUNT, panelFlight, usePanelTip } from '../lib/panel-flight';
import { useStory } from '../story/story-context';

/**
 * The ten panels of chapter 4 (MOTION §2.1, §2.6, kadar 4): one instanced
 * box 1.45 × 0.06 × 1.62, 5 × 2 on the roof plane facing +Z, a child of the
 * house group. They fly in during chapter 4 and stay for the rest of the
 * house story. A panel under the pointer (a tap on a phone) glows a little
 * and opens the card with its facts in the DOM.
 */

const DEG = Math.PI / 180;

const TILT = 30 * DEG;

/** Top of the walls and half the depth of the house under a roof plane. */
const EAVES = 3;

const HALF_SPAN = 3.4;

/** The glow of the panel under the pointer: 0 → 0.35 in 150 ms. */
const HOVER_GLOW = 0.35;

const HOVER_S = 0.15;

/**
 * The places of the panels on the roof, as in the prototype: from the ridge
 * down the slope in two rows, five across, a little above the tiles.
 */
function panelHomes(): { position: Vec3; rotation: Vec3 }[] {
    const ridge = new Vector3(0, EAVES + HALF_SPAN * Math.tan(TILT) + 0.1, 0);
    const up = new Vector3(0, Math.cos(TILT), Math.sin(TILT));
    const down = new Vector3(0, -Math.sin(TILT), Math.cos(TILT));

    return Array.from({ length: PANEL_COUNT }, (_, i) => {
        const column = i % 5;
        const row = Math.floor(i / 5);
        const at = ridge
            .clone()
            .addScaledVector(down, 1.05 + row * 1.72)
            .addScaledVector(up, 0.16);
        at.x += (column - 2) * 1.58;

        return { position: [at.x, at.y, at.z], rotation: [TILT, 0, 0] };
    });
}

/** Dark blue cells in a light frame, as on the panels of kadar 4. */
function cellTexture(): CanvasTexture {
    const width = 96;
    const height = 108;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');

    if (context !== null) {
        context.fillStyle = '#B5BDCB';
        context.fillRect(0, 0, width, height);
        context.fillStyle = '#1A3272';
        const frame = 4;
        const gap = 2;
        const columns = 3;
        const rows = 4;
        const cellW = (width - 2 * frame - (columns - 1) * gap) / columns;
        const cellH = (height - 2 * frame - (rows - 1) * gap) / rows;

        for (let c = 0; c < columns; c++) {
            for (let r = 0; r < rows; r++) {
                context.fillRect(
                    frame + c * (cellW + gap),
                    frame + r * (cellH + gap),
                    cellW,
                    cellH,
                );
            }
        }
    }

    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 4;

    return texture;
}

export function SolarPanels() {
    const { progress } = useStory();
    const camera = useThree((state) => state.camera);
    const size = useThree((state) => state.size);
    const invalidate = useThree((state) => state.invalidate);
    const panels = useRef<InstancedMesh>(null);
    const highlight = useRef<Mesh>(null);
    const glow = useRef({ panel: null as number | null, level: 0 });
    const parts = useMemo(() => {
        const map = cellTexture();
        const material = new MeshStandardMaterial({
            map,
            roughness: 0.4,
            metalness: 0.2,
            emissive: '#0A1F4D',
            emissiveIntensity: 0.15,
        });
        const lit = material.clone();
        lit.emissive.set('#9DB8FF');
        lit.emissiveIntensity = 0;

        return {
            geometry: new BoxGeometry(1.45, 0.06, 1.62),
            material,
            lit,
            homes: panelHomes(),
            dummy: new Object3D(),
            matrix: new Matrix4(),
            /** The lit copy covers its panel: a little larger every way. */
            cover: new Matrix4().makeScale(1.02, 1.6, 1.02),
            centre: new Vector3(),
        };
    }, []);

    useEffect(
        () =>
            usePanelTip.subscribe((state, before) => {
                if (state.panel !== before.panel) {
                    invalidate();
                }
            }),
        [invalidate],
    );

    useFrame((_, delta) => {
        const mesh = panels.current;
        const lit = highlight.current;

        if (mesh === null || lit === null) {
            return;
        }

        const p = progress.get();
        const chapter = activeChapter(p);
        mesh.visible = chapter >= 4;

        if (!mesh.visible) {
            lit.visible = false;

            return;
        }

        const t = chapter === 4 ? chapterProgress(p, 4) : 1;
        const { dummy, homes } = parts;

        for (let i = 0; i < PANEL_COUNT; i++) {
            const flight = panelFlight(i, t, homes[i]);
            dummy.position.set(...flight.position);
            dummy.rotation.set(...flight.rotation);
            dummy.scale.setScalar(flight.scale);
            dummy.updateMatrix();
            mesh.setMatrixAt(i, dummy.matrix);
        }

        mesh.instanceMatrix.needsUpdate = true;
        // Flying panels leave their old bounds: culling and picking need new ones.
        mesh.computeBoundingSphere();

        // The glow follows the open card: up in 150 ms, and down again.
        const { panel } = usePanelTip.getState();
        const state = glow.current;

        if (panel !== null && panel !== state.panel) {
            state.panel = panel;
            state.level = 0;
        }

        const target = panel === null ? 0 : 1;
        const step = Math.min(delta, 0.1) / HOVER_S;
        state.level =
            target > state.level
                ? Math.min(target, state.level + step)
                : Math.max(target, state.level - step);

        if (state.level !== target) {
            invalidate();
        }

        lit.visible = state.panel !== null && state.level > 0;

        if (state.panel !== null) {
            mesh.getMatrixAt(state.panel, parts.matrix);
            lit.matrix.multiplyMatrices(parts.matrix, parts.cover);
            parts.lit.emissiveIntensity = HOVER_GLOW * state.level;
        }

        if (panel !== null) {
            // The card stands over the panel's centre on the screen; the
            // camera has moved this frame, the render has not run yet.
            camera.updateMatrixWorld();
            mesh.updateWorldMatrix(true, false);
            mesh.getMatrixAt(panel, parts.matrix);
            const centre = parts.centre
                .setFromMatrixPosition(parts.matrix)
                .applyMatrix4(mesh.matrixWorld)
                .project(camera);
            const tip = usePanelTip.getState();
            tip.x.set(((centre.x + 1) / 2) * size.width);
            tip.y.set(((1 - centre.y) / 2) * size.height);
        }
    });

    const inChapter = () => activeChapter(progress.get()) === 4;

    const over = (event: ThreeEvent<PointerEvent>) => {
        if (
            event.pointerType !== 'mouse' ||
            !inChapter() ||
            event.instanceId === undefined
        ) {
            return;
        }

        event.stopPropagation();
        usePanelTip.getState().show(event.instanceId);
    };

    const out = (event: ThreeEvent<PointerEvent>) => {
        if (event.pointerType === 'mouse') {
            usePanelTip.getState().hideSoon();
        }
    };

    const tap = (event: ThreeEvent<MouseEvent>) => {
        if (!inChapter() || event.instanceId === undefined) {
            return;
        }

        event.stopPropagation();
        usePanelTip.getState().show(event.instanceId);
    };

    return (
        <>
            <instancedMesh
                ref={panels}
                args={[parts.geometry, parts.material, PANEL_COUNT]}
                castShadow
                visible={false}
                onPointerOver={over}
                onPointerOut={out}
                onClick={tap}
            />
            <mesh
                ref={highlight}
                geometry={parts.geometry}
                material={parts.lit}
                matrixAutoUpdate={false}
                visible={false}
                raycast={() => null}
            />
        </>
    );
}
