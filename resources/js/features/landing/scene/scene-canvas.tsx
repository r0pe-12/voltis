import { SoftShadows } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Fog, Material, PerspectiveCamera, Texture } from 'three';
import {
    ACESFilmicToneMapping,
    Color,
    DoubleSide,
    MathUtils,
    Mesh,
    MeshBasicMaterial,
    PlaneGeometry,
    PMREMGenerator,
    Scene as ThreeScene,
    Vector3,
} from 'three';
import {
    HOUSE_FOV,
    houseCameraAt,
    mouseYawPitch,
    viewOffset,
} from '../lib/camera';
import { chapterBlend, skyAt } from '../lib/sky';
import { qualityLevels } from '../lib/quality';
import { houseFogAt, montenegroShown } from '../lib/terrain';
import { useStory } from '../story/story-context';
import { House } from './house';
import { SurfaceMaps } from './materials';
import { LandingCanvas } from './landing-canvas';
import { Satellite } from './satellite';
import { Surroundings } from './surroundings';
import { SunDisc } from './sun-disc';
import { SunLight } from './sun-light';

/**
 * The house scene of chapters 1–6 (MOTION §2.1). Loaded lazily after the
 * first paint; the canvas is transparent over the DOM sky. It renders on
 * demand: a frame when the scroll progress moves, never in a loop.
 */

export type SceneCanvasProps = {
    /** Called when the device cannot keep the scene smooth: go static. */
    onDegrade: () => void;
    /**
     * A still for the static story (`/?still=N`): no pointer, no performance
     * guard, a drawing buffer the screenshot can read, and
     * `<html data-still-ready="true">` once everything is loaded and drawn.
     */
    still?: boolean;
};

const DEG = Math.PI / 180;

/**
 * Image-based light from the light panels, per chapter (night is dim; the
 * dusk of chapters 2 and 3 too, after kadar 2 and 3).
 */
const ENVIRONMENT = [0.7, 0.3, 0.3, 0.45, 0.45, 0.6];

/** Fog from 50 m to 170 m in the colour of the bottom of the sky. */
const FOG_NEAR = 50;

const FOG_FAR = 170;

/**
 * Before Montenegro takes over (chapter 7), the fog closes in until the
 * whole house is in it (MOTION §2.4).
 */
const FOG_CLOSED_NEAR = 0;

const FOG_CLOSED_FAR = 8;

/**
 * The frame rate is judged over windows of at least this long and this many
 * frames that follow each other (MOTION §6.3).
 */
const WINDOW_S = 0.5;

const WINDOW_FRAMES = 10;

/** Three slow windows in a row (1.5 s) step the quality down. */
const SLOW_WINDOWS = 3;

/**
 * A window is slow below this part of the best frame rate seen so far (the
 * display's own rate: 30, 60 or 120 Hz), and never above 45 fps: a phone
 * that holds its 30 Hz in low-power mode keeps its sharp picture.
 */
const SLOW_SHARE = 0.75;

const SLOW_FPS_CAP = 45;

/** Under this frame rate even the lowest level hands over to the stills. */
const STATIC_FPS = 20;

/** Longer pauses between frames are idle time of demand rendering. */
const IDLE_GAP_S = 0.25;

/** Wait for an idle moment at most this long before warming the shaders. */
const WARMUP_FALLBACK_MS = 600;

function isPhone(width: number, height: number): boolean {
    return width < height;
}

/**
 * Camera from the key shots, with the shifted view, and in chapter 1 a small
 * turn towards the pointer (MOTION §2.9), damped.
 */
function CameraRig({ follow }: { follow: boolean }) {
    const { progress } = useStory();
    const camera = useThree((state) => state.camera) as PerspectiveCamera;
    const size = useThree((state) => state.size);
    const invalidate = useThree((state) => state.invalidate);
    const pointer = useRef({ x: 0, y: 0 });
    const turn = useRef({ yaw: 0, pitch: 0 });
    const work = useRef({
        offset: new Vector3(),
        axis: new Vector3(),
        up: new Vector3(0, 1, 0),
    });

    const phone = isPhone(size.width, size.height);

    useLayoutEffect(() => {
        camera.setViewOffset(...viewOffset(phone, size.width, size.height));
        camera.updateProjectionMatrix();
        invalidate();
    }, [camera, size, phone, invalidate]);

    useEffect(() => {
        if (!follow) {
            return;
        }

        const move = (event: PointerEvent) => {
            pointer.current = {
                x: (event.clientX / window.innerWidth) * 2 - 1,
                y: 1 - (event.clientY / window.innerHeight) * 2,
            };
            invalidate();
        };

        window.addEventListener('pointermove', move, { passive: true });

        return () => window.removeEventListener('pointermove', move);
    }, [follow, invalidate]);

    useFrame((_, delta) => {
        const p = progress.get();
        const { position, target } = houseCameraAt(p);
        const fov = phone
            ? chapterBlend(p, HOUSE_FOV.phone)
            : HOUSE_FOV.desktop;

        if (Math.abs(camera.fov - fov) > 0.001) {
            camera.fov = fov;
            camera.updateProjectionMatrix();
        }

        const goal = follow
            ? mouseYawPitch(pointer.current, p)
            : { yawDeg: 0, pitchDeg: 0 };
        const dt = Math.min(delta, 0.1);
        const current = turn.current;
        current.yaw = MathUtils.damp(current.yaw, goal.yawDeg, 4, dt);
        current.pitch = MathUtils.damp(current.pitch, goal.pitchDeg, 4, dt);

        if (
            Math.abs(current.yaw - goal.yawDeg) > 0.01 ||
            Math.abs(current.pitch - goal.pitchDeg) > 0.01
        ) {
            invalidate();
        }

        const { offset, axis, up } = work.current;
        offset.set(
            position[0] - target[0],
            position[1] - target[1],
            position[2] - target[2],
        );
        offset.applyAxisAngle(up, current.yaw * DEG);
        axis.crossVectors(up, offset).normalize();
        offset.applyAxisAngle(axis, -current.pitch * DEG);
        camera.position.set(
            target[0] + offset.x,
            target[1] + offset.y,
            target[2] + offset.z,
        );
        camera.lookAt(target[0], target[1], target[2]);
    });

    return null;
}

/**
 * Light panels around the scene, baked once into the environment map for
 * image-based light (MOTION §7: an environment for light only, never a
 * background): a cool sky above, a grey-blue wall in the west and a warm
 * strip of dawn low in the east. The same idea as drei's `<Lightformer>`s in
 * `<Environment>`, without the HDR/EXR loaders drei bundles with it (they
 * would push the lazy 3D part over its 250 KB budget).
 */
const LIGHT_PANELS: {
    color: string;
    intensity: number;
    position: [number, number, number];
    scale: [number, number];
}[] = [
    { color: '#8FA3C0', intensity: 1.4, position: [0, 30, 0], scale: [60, 60] },
    {
        color: '#5A6781',
        intensity: 1,
        position: [-30, 8, -20],
        scale: [40, 12],
    },
    { color: '#FFB35C', intensity: 1.2, position: [40, 3, -6], scale: [40, 4] },
];

function useLightPanels() {
    const gl = useThree((state) => state.gl);
    const scene = useThree((state) => state.scene);

    useLayoutEffect(() => {
        const panels = new ThreeScene();
        const plane = new PlaneGeometry(1, 1);
        const materials = LIGHT_PANELS.map(
            ({ color, intensity, position, scale }) => {
                const material = new MeshBasicMaterial({
                    color: new Color(color).multiplyScalar(intensity),
                    side: DoubleSide,
                    toneMapped: false,
                });
                const panel = new Mesh(plane, material);
                panel.position.set(...position);
                panel.scale.set(scale[0], scale[1], 1);
                panel.lookAt(0, 0, 0);
                panels.add(panel);

                return material;
            },
        );
        const pmrem = new PMREMGenerator(gl);
        const target = pmrem.fromScene(panels, 0, 0.1, 200);
        scene.environment = target.texture;

        return () => {
            scene.environment = null;
            target.dispose();
            pmrem.dispose();
            plane.dispose();
            materials.forEach((material) => material.dispose());
        };
    }, [gl, scene]);
}

/** Fog and image-based light follow the sky of the chapter. */
function Atmosphere() {
    const { progress } = useStory();
    const scene = useThree((state) => state.scene);

    useLightPanels();

    useFrame(() => {
        const p = progress.get();
        const fog = scene.fog as Fog | null;

        if (fog !== null) {
            const closed = houseFogAt(p);
            fog.color.set(skyAt(p).bottom);
            fog.near = FOG_NEAR + (FOG_CLOSED_NEAR - FOG_NEAR) * closed;
            fog.far = FOG_FAR + (FOG_CLOSED_FAR - FOG_FAR) * closed;
        }

        scene.environmentIntensity = chapterBlend(p, ENVIRONMENT);
    });

    return <fog attach="fog" args={['#1B2740', FOG_NEAR, FOG_FAR]} />;
}

/**
 * Measures the real frame rate while the scene moves (MOTION §6.3) and calls
 * `onSlow` when it drops: `fps` is the rate of the slow windows. drei's
 * `PerformanceMonitor` counts idle time between demand frames as slow
 * frames, so this measures only frames that follow each other.
 */
function PerformanceGuard({
    level,
    onSlow,
}: {
    level: number;
    onSlow: (fps: number) => void;
}) {
    const sample = useRef({ time: 0, frames: 0 });
    const slowWindows = useRef(0);
    const bestFps = useRef(60);
    const skipWindow = useRef(true);

    // A new level resizes the drawing buffer: its first window does not count.
    useEffect(() => {
        skipWindow.current = true;
        slowWindows.current = 0;
        sample.current = { time: 0, frames: 0 };
    }, [level]);

    useFrame((_, delta) => {
        const current = sample.current;

        if (delta > IDLE_GAP_S) {
            sample.current = { time: 0, frames: 0 };

            return;
        }

        current.time += delta;
        current.frames += 1;

        if (current.time < WINDOW_S || current.frames < WINDOW_FRAMES) {
            return;
        }

        const fps = current.frames / current.time;
        sample.current = { time: 0, frames: 0 };

        if (skipWindow.current) {
            skipWindow.current = false;

            return;
        }

        bestFps.current = Math.min(120, Math.max(bestFps.current, fps));
        const slow = Math.min(SLOW_FPS_CAP, bestFps.current * SLOW_SHARE);
        slowWindows.current = fps < slow ? slowWindows.current + 1 : 0;

        if (slowWindows.current >= SLOW_WINDOWS) {
            slowWindows.current = 0;
            onSlow(fps);
        }
    });

    return null;
}

/**
 * Compiles the shaders and uploads the textures of the whole scene in an
 * idle moment once the surface maps are in, also of what is still hidden
 * (the panels, the satellite, the pole, the energy flow appear chapters
 * later). Otherwise each would compile the moment it first shows, in the
 * middle of the scroll, and stall a phone's frame for a tenth of a second.
 * It sits in the Suspense of the surface maps, so it mounts only once they
 * are in.
 */
function ShaderWarmup() {
    const gl = useThree((state) => state.gl);
    const scene = useThree((state) => state.scene);
    const camera = useThree((state) => state.camera);

    useEffect(() => {
        let cancelled = false;
        const warm = () => {
            if (cancelled) {
                return;
            }

            const materials = new Set<Material>();
            scene.traverse((object) => {
                const material = (
                    object as { material?: Material | Material[] }
                ).material;

                if (Array.isArray(material)) {
                    material.forEach((m) => materials.add(m));
                } else if (material !== undefined) {
                    materials.add(material);
                }
            });

            for (const material of materials) {
                for (const value of Object.values(material)) {
                    if ((value as Texture | null)?.isTexture === true) {
                        gl.initTexture(value as Texture);
                    }
                }
            }

            // Parallel where the browser has KHR_parallel_shader_compile.
            void gl.compileAsync(scene, camera).catch(() => {});
        };

        const cancelIdle =
            typeof window.requestIdleCallback === 'function'
                ? window.cancelIdleCallback.bind(
                      window,
                      window.requestIdleCallback(warm, {
                          timeout: WARMUP_FALLBACK_MS,
                      }),
                  )
                : window.clearTimeout.bind(
                      window,
                      window.setTimeout(warm, WARMUP_FALLBACK_MS),
                  );

        return () => {
            cancelled = true;
            cancelIdle();
        };
    }, [gl, scene, camera]);

    return null;
}

/**
 * Marks the still as ready once a few frames are drawn. It sits in the
 * Suspense of the surface maps, so it mounts only once they are in.
 */
function StillReady() {
    const invalidate = useThree((state) => state.invalidate);
    const frames = useRef(0);

    useEffect(() => invalidate(), [invalidate]);

    useFrame(() => {
        frames.current += 1;

        if (frames.current < 4) {
            invalidate();

            return;
        }

        document.documentElement.dataset.stillReady = 'true';
    });

    return null;
}

function Scene({
    phone,
    follow,
    still,
    level,
    shadows,
    onSlow,
}: {
    phone: boolean;
    follow: boolean;
    still: boolean;
    /** Index of the quality level, for the performance guard. */
    level: number;
    shadows: boolean;
    onSlow: (fps: number) => void;
}) {
    const { progress } = useStory();
    const invalidate = useThree((state) => state.invalidate);

    useEffect(
        () =>
            progress.on('change', (p) => {
                // Under the Montenegro canvas the house needs no frames.
                if (!montenegroShown(p)) {
                    invalidate();
                }
            }),
        [progress, invalidate],
    );

    return (
        <>
            {!phone && shadows && (
                <SoftShadows size={14} samples={10} focus={0.4} />
            )}
            <Atmosphere />
            <CameraRig follow={follow} />
            <SunDisc />
            <SunLight shadowMapSize={phone ? 1024 : 2048} />
            <House />
            <Surroundings />
            <Satellite />
            <Suspense fallback={null}>
                <SurfaceMaps phone={phone} />
                {still ? <StillReady /> : <ShaderWarmup />}
            </Suspense>
            {!still && <PerformanceGuard level={level} onSlow={onSlow} />}
        </>
    );
}

export default function SceneCanvas({
    onDegrade,
    still = false,
}: SceneCanvasProps) {
    // Loaded only in the browser, after mount: `window` is there.
    const [device] = useState(() => ({
        phone: isPhone(window.innerWidth, window.innerHeight),
        follow:
            !still &&
            window.matchMedia('(hover: hover)').matches &&
            !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    }));
    const [levels] = useState(() =>
        qualityLevels(window.devicePixelRatio, device.phone),
    );
    const [level, setLevel] = useState(0);
    const quality = levels[level];

    const onSlow = (fps: number) => {
        if (level < levels.length - 1) {
            setLevel(level + 1);
        } else if (fps < STATIC_FPS) {
            onDegrade();
        }
    };

    return (
        <LandingCanvas
            aria-hidden="true"
            frameloop="demand"
            dpr={quality.dpr}
            shadows={quality.shadows}
            gl={{ alpha: true, antialias: true, preserveDrawingBuffer: still }}
            camera={{
                fov: device.phone ? HOUSE_FOV.phone[0] : HOUSE_FOV.desktop,
                near: 0.5,
                far: 450,
                position: [22, 9, 25],
            }}
            onCreated={({ gl }) => {
                gl.toneMapping = ACESFilmicToneMapping;
                gl.toneMappingExposure = 1.25;
            }}
            style={{ position: 'absolute', inset: 0, touchAction: 'pan-y' }}
        >
            <Scene
                phone={device.phone}
                follow={device.follow}
                still={still}
                level={level}
                shadows={quality.shadows}
                onSlow={onSlow}
            />
        </LandingCanvas>
    );
}
