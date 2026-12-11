import { useFrame, useThree } from '@react-three/fiber';
import type { RefObject } from 'react';
import { useEffect, useMemo } from 'react';
import {
    AdditiveBlending,
    BufferAttribute,
    ShaderMaterial,
    Vector3,
} from 'three';
import type { Vec3 } from '../lib/camera';
import { easeInOut } from '../lib/easing';
import {
    cityLabelBandOpacity,
    cityLabelOpacity,
    settlementSize,
} from '../lib/terrain';
import type { TerrainData } from './terrain-mesh';
import { groundPoint } from './terrain-mesh';

/**
 * The 1,013 settlements of Montenegro as warm lights on the ground, sized
 * by population (MOTION §2.4), and the names of the seven cities, which
 * show near the top of the flight. The names are DOM labels over the
 * canvas (`CityLabels`), placed here every frame; drei's `<Html>` lost one
 * of its React roots when its effects ran twice in development.
 */

export type City = { name: string; at: Vec3 };

/** The seven cities, with the point their name stands over. */
export function cityLabels(data: TerrainData): City[] {
    return data.settlements.flatMap(([lng, lat, , name]) => {
        if (name === null) {
            return [];
        }

        const [x, y, z] = groundPoint(data, lng, lat).position;

        return [{ name, at: [x, y + 0.6, z] as Vec3 }];
    });
}

/** Size of the lights at the full flight, as in `look=film`. */
const FILM_SCALE = 8;

const vertexShader = /* glsl */ `
attribute float size;
uniform float scale;
void main() {
    vec4 view = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = size * scale * 60.0 / -view.z;
    gl_Position = projectionMatrix * view;
}`;

// The colour chunks give a canvas without the glow pass the same light as
// the glow pass's output step gives the others.
const fragmentShader = /* glsl */ `
void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float core = smoothstep(0.42, 0.0, d);
    float glow = smoothstep(1.0, 0.0, d) * 0.45;
    vec3 colour = mix(vec3(0.96, 0.64, 0.0), vec3(1.0, 0.89, 0.64), core);
    gl_FragColor = vec4(colour, core + glow);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
}`;

/** The city names, over the canvas and its film layer. */
export function CityLabels({
    cities,
    labels,
}: {
    cities: City[];
    labels: RefObject<(HTMLSpanElement | null)[]>;
}) {
    return (
        <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden"
        >
            {cities.map(({ name }, i) => (
                <span
                    key={name}
                    ref={(element) => {
                        labels.current[i] = element;
                    }}
                    style={{ opacity: 0, visibility: 'hidden' }}
                    className="absolute top-0 left-0 font-sans text-xs leading-none font-semibold tracking-[0.02em] whitespace-nowrap text-white [text-shadow:0_1px_6px_#0A1220,0_0_2px_#0A1220,0_0_1px_#0A1220]"
                >
                    {name}
                </span>
            ))}
        </div>
    );
}

export function SettlementLights({
    data,
    flight,
    cities,
    labels,
}: {
    data: TerrainData;
    /** The flight of the camera, 0–1, read every frame. */
    flight: () => number;
    cities: City[];
    labels: RefObject<(HTMLSpanElement | null)[]>;
}) {
    const gl = useThree((state) => state.gl);
    const camera = useThree((state) => state.camera);
    const projected = useMemo(() => new Vector3(), []);

    const { positions, sizes } = useMemo(() => {
        const count = data.settlements.length;
        const points = new Float32Array(count * 3);
        const scale = new Float32Array(count);

        data.settlements.forEach(([lng, lat, population, , place], i) => {
            const [x, y, z] = groundPoint(data, lng, lat).position;
            points.set([x, y + 0.25, z], i * 3);
            scale[i] = settlementSize(population, place);
        });

        return {
            positions: new BufferAttribute(points, 3),
            sizes: new BufferAttribute(scale, 1),
        };
    }, [data]);

    const material = useMemo(
        () =>
            new ShaderMaterial({
                transparent: true,
                depthWrite: false,
                blending: AdditiveBlending,
                uniforms: { scale: { value: 1 } },
                vertexShader,
                fragmentShader,
            }),
        [],
    );

    useEffect(() => () => material.dispose(), [material]);

    useFrame((state) => {
        const t = flight();
        const e = easeInOut(t);
        material.uniforms.scale.value =
            gl.getPixelRatio() *
            (state.size.height / 900) *
            (0.6 + 0.4 * e) *
            FILM_SCALE;
        const opacity = cityLabelOpacity(t);
        const { width, height } = state.size;
        camera.updateMatrixWorld();

        cities.forEach(({ at }, i) => {
            const label = labels.current[i];

            if (label === null || label === undefined) {
                return;
            }

            if (opacity <= 0) {
                label.style.opacity = '0';
                label.style.visibility = 'hidden';

                return;
            }

            projected.set(...at).project(camera);
            const x = ((projected.x + 1) / 2) * width;
            const y = ((1 - projected.y) / 2) * height;
            const shown = opacity * cityLabelBandOpacity(y, width, height);
            label.style.opacity = String(shown);
            label.style.visibility = shown > 0 ? 'visible' : 'hidden';
            label.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -150%)`;
        });
    });

    return (
        <points material={material} frustumCulled={false}>
            <bufferGeometry attributes={{ position: positions, size: sizes }} />
        </points>
    );
}
