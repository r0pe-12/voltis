import { useFrame, useThree } from '@react-three/fiber';
import type { RefObject } from 'react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { PerspectiveCamera } from 'three';
import { ACESFilmicToneMapping, Vector2 } from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import type { Vec3 } from '../lib/camera';
import {
    montenegroCamera,
    montenegroFlight,
    PODGORICA_LNG_LAT,
} from '../lib/terrain';
import { LandingCanvas } from '../scene/landing-canvas';
import { useStory } from '../story/story-context';
import { BorderLine } from './border-line';
import type { City } from './settlement-lights';
import { cityLabels, CityLabels, SettlementLights } from './settlement-lights';
import type { TerrainData } from './terrain-mesh';
import { groundPoint, loadTerrain, TerrainMesh } from './terrain-mesh';

/**
 * Chapter 7, Montenegro from the air (MOTION §2.4, prototypes/montenegro.html
 * ?look=film, kadar-7-crna-gora): the real relief, the border and the lights
 * of the settlements under a low warm sun from the sea. Its own lazy chunk
 * and an opaque canvas; the glow pass runs on a desktop only. The camera
 * flies up from Podgorica as the chapter goes on.
 */

const BACKGROUND = '#060B15';

/**
 * The grid: 640 × 640 on a desktop and in the stills, as in the prototype
 * the kadar comes from (one vertex every second pixel of the 1,280 px
 * map); a phone shows the country smaller and takes 448 (MOTION §2.4).
 */
const SEGMENTS = 640;

const PHONE_SEGMENTS = 448;

const isPhone = (width: number, height: number): boolean => width < height;

/** The vignette and grain of `look=film`, a DOM layer over the canvas. */
const GRAIN =
    "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='240' height='240'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 .5  0 0 0 0 .5  0 0 0 0 .5  0 0 0 1 0'/></filter><rect width='240' height='240' filter='url(%23n)'/></svg>\")";

function FilmLayer() {
    return (
        <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
                background:
                    'radial-gradient(120% 95% at 46% 52%, transparent 52%, rgb(4 8 16 / .55) 82%, rgb(4 8 16 / .9) 100%)',
            }}
        >
            <div
                className="absolute inset-0 opacity-[0.13] mix-blend-overlay"
                style={{ backgroundImage: GRAIN }}
            />
        </div>
    );
}

/** The flight from Podgorica up to the whole country, and the shifted view. */
function FlightCamera({
    podgorica,
    flight,
}: {
    podgorica: Vec3;
    flight: () => number;
}) {
    const camera = useThree((state) => state.camera) as PerspectiveCamera;
    const size = useThree((state) => state.size);
    const invalidate = useThree((state) => state.invalidate);
    const phone = isPhone(size.width, size.height);

    useLayoutEffect(() => {
        const { width: w, height: h } = size;

        // Desktop: the country in the right part, the text on the left; a
        // phone has no shift, the country in the middle (MOTION §2.4).
        if (phone) {
            camera.clearViewOffset();
        } else {
            camera.setViewOffset(w, h, -0.17 * w, -0.02 * h, w, h);
        }

        invalidate();
    }, [camera, size, phone, invalidate]);

    useFrame(() => {
        const { position, target, fov } = montenegroCamera(
            flight(),
            phone,
            podgorica,
        );
        camera.position.set(...position);
        camera.lookAt(...target);

        if (camera.fov !== fov) {
            camera.fov = fov;
            camera.updateProjectionMatrix();
        }
    });

    return null;
}

/** `UnrealBloomPass(0.5, 0.7, 0.9)` after the scene; it renders the frame. */
function Bloom() {
    const gl = useThree((state) => state.gl);
    const scene = useThree((state) => state.scene);
    const camera = useThree((state) => state.camera);
    const size = useThree((state) => state.size);
    const dpr = useThree((state) => state.viewport.dpr);

    const composer = useMemo(() => {
        const passes = new EffectComposer(gl);
        passes.addPass(new RenderPass(scene, camera));
        passes.addPass(new UnrealBloomPass(new Vector2(1, 1), 0.5, 0.7, 0.9));
        passes.addPass(new OutputPass());

        return passes;
    }, [gl, scene, camera]);

    useLayoutEffect(() => {
        composer.setPixelRatio(dpr);
        composer.setSize(size.width, size.height);
    }, [composer, size, dpr]);

    useEffect(() => () => composer.dispose(), [composer]);

    useFrame(() => composer.render(), 1);

    return null;
}

/** Marks a still as ready once the data is in and a few frames are drawn. */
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

function Country({
    data,
    phone,
    still,
    cities,
    labels,
}: {
    data: TerrainData;
    phone: boolean;
    still: boolean;
    cities: City[];
    labels: RefObject<(HTMLSpanElement | null)[]>;
}) {
    const { progress } = useStory();
    const gl = useThree((state) => state.gl);
    const invalidate = useThree((state) => state.invalidate);
    const podgorica = useMemo(
        () => groundPoint(data, ...PODGORICA_LNG_LAT).position,
        [data],
    );
    const flight = useMemo(
        () => () => montenegroFlight(progress.get()),
        [progress],
    );

    // The sun and the relief stand still: the shadow map is drawn once.
    useLayoutEffect(() => {
        gl.shadowMap.needsUpdate = true;
        invalidate();
    }, [gl, data, invalidate]);

    useEffect(() => {
        let last = flight();

        return progress.on('change', () => {
            const next = flight();

            if (next !== last) {
                last = next;
                invalidate();
            }
        });
    }, [progress, flight, invalidate]);

    const shadowSize = phone ? 2048 : 4096;

    return (
        <>
            <color attach="background" args={[BACKGROUND]} />
            <fog attach="fog" args={[BACKGROUND, 118, 215]} />
            <hemisphereLight args={['#6C8FD6', '#0A1220', 0.85]} />
            <directionalLight
                position={[-84, 30, 44]}
                color="#FFB868"
                intensity={4.6}
                castShadow
                shadow-mapSize={[shadowSize, shadowSize]}
                shadow-bias={-0.0004}
                shadow-normalBias={0.25}
                shadow-radius={3}
                shadow-camera-left={-70}
                shadow-camera-right={70}
                shadow-camera-top={70}
                shadow-camera-bottom={-70}
                shadow-camera-near={1}
                shadow-camera-far={260}
            />
            <TerrainMesh
                data={data}
                segments={phone && !still ? PHONE_SEGMENTS : SEGMENTS}
            />
            <BorderLine data={data} />
            <SettlementLights
                data={data}
                flight={flight}
                cities={cities}
                labels={labels}
            />
            <FlightCamera podgorica={podgorica} flight={flight} />
            {!phone && <Bloom />}
            {still && <StillReady />}
        </>
    );
}

export type MontenegroCanvasProps = {
    /**
     * A still for the static story (`/?still=7`): a drawing buffer the
     * screenshot can read, a finer grid and `<html data-still-ready>`.
     */
    still?: boolean;
};

export default function MontenegroCanvas({
    still = false,
}: MontenegroCanvasProps) {
    // Loaded only in the browser, after mount: `window` is there.
    const [phone] = useState(() =>
        isPhone(window.innerWidth, window.innerHeight),
    );
    const [data, setData] = useState<TerrainData | null>(null);
    const cities = useMemo(
        () => (data === null ? [] : cityLabels(data)),
        [data],
    );
    const labels = useRef<(HTMLSpanElement | null)[]>([]);

    useEffect(() => {
        const abort = new AbortController();
        loadTerrain(abort.signal).then(setData, (error: unknown) => {
            if (!abort.signal.aborted) {
                console.error('Montenegro terrain did not load.', error);
            }
        });

        return () => abort.abort();
    }, []);

    return (
        <div className="absolute inset-0" style={{ background: BACKGROUND }}>
            <LandingCanvas
                aria-hidden="true"
                frameloop="demand"
                dpr={phone ? [1, 1.5] : [1, 2]}
                shadows="percentage"
                gl={{ antialias: true, preserveDrawingBuffer: still }}
                camera={{ fov: phone ? 44 : 30, near: 0.5, far: 600 }}
                onCreated={({ gl }) => {
                    gl.toneMapping = ACESFilmicToneMapping;
                    // A phone has no glow pass (MOTION §7): a little more
                    // exposure keeps the relief as bright as in kadar-7-390.
                    gl.toneMappingExposure = phone ? 1.32 : 1.2;
                    gl.shadowMap.autoUpdate = false;
                }}
                style={{ position: 'absolute', inset: 0 }}
            >
                {data !== null && (
                    <Country
                        data={data}
                        phone={phone}
                        still={still}
                        cities={cities}
                        labels={labels}
                    />
                )}
            </LandingCanvas>
            <FilmLayer />
            <CityLabels cities={cities} labels={labels} />
        </div>
    );
}
