import { useThree } from '@react-three/fiber';
import { useEffect, useMemo, useState } from 'react';
import type { WebGLRenderer } from 'three';
import {
    BufferAttribute,
    BufferGeometry,
    DataTexture,
    LinearFilter,
    LinearMipmapLinearFilter,
    RGBAFormat,
    SRGBColorSpace,
    UnsignedByteType,
} from 'three';
import type { Vec3 } from '../lib/camera';
import { heightUnits, terrainPixel, terrainWorld } from '../lib/terrain';
import type { GridMesh, HeightGrid } from './terrain-grid';
import { smoothHeightAt, STRIP_ROWS } from './terrain-grid';
import type { TerrainRequest, TerrainResponse } from './terrain-worker';

/**
 * The real relief of Montenegro (MOTION §2.4): a grid from the Copernicus
 * GLO-30 height map, three times as high, wearing a relief baked from the
 * full 30 m model, its water body mask and the ESA WorldCover land cover
 * (low warm sun from the sea, cast shadows, blue sky light; see
 * scripts/build_montenegro_relief.py). The light is in the picture, so the
 * material is unlit and nothing casts a shadow at run time. A worker
 * decodes the data and builds the grid, off the scroll's thread. Data:
 * public/landing/ (docs/design/ASSETS.md §3).
 */

/** `[lng, lat, population, city name, place]`, as the build script writes. */
export type Settlement = [
    number,
    number,
    number | null,
    string | null,
    'city' | 'town' | 'village',
];

export type TerrainData = HeightGrid & {
    /** The border ring, longitude and latitude. */
    border: [number, number][];
    settlements: Settlement[];
    /** The baked relief, decoded and flipped for WebGL, in strips. */
    strips: ImageBitmap[];
    reliefWidth: number;
    /** The grid of the mesh, built in the worker. */
    mesh: GridMesh;
};

/** A desktop takes the full relief, a phone the half (MOTION §2.4). */
const urls = (phone: boolean) => ({
    heights: `/landing/terrain/montenegro-heights-${phone ? 1024 : 2048}.webp`,
    relief: `/landing/terrain/montenegro-relief-${phone ? 4096 : 8192}.webp`,
    border: '/landing/data/montenegro-border.geojson',
    settlements: '/landing/data/settlements.json',
});

/** A place on the ground: scene position and height in metres. */
export function groundPoint(
    data: TerrainData,
    lng: number,
    lat: number,
): { position: Vec3; metres: number } {
    const [px, py] = terrainPixel(lng, lat);
    const metres = smoothHeightAt(data, px, py);
    const [x, z] = terrainWorld(px, py);

    return { position: [x, heightUnits(Math.max(0, metres)), z], metres };
}

function inWorker(request: TerrainRequest, signal: AbortSignal) {
    return new Promise<Extract<TerrainResponse, { ok: true }>>(
        (resolve, reject) => {
            const worker = new Worker(
                new URL('./terrain-worker.ts', import.meta.url),
                { type: 'module' },
            );
            const stop = () => worker.terminate();
            signal.addEventListener('abort', stop, { once: true });
            worker.onmessage = (event: MessageEvent<TerrainResponse>) => {
                stop();
                signal.removeEventListener('abort', stop);

                if (event.data.ok) {
                    resolve(event.data);
                } else {
                    reject(new Error(event.data.error));
                }
            };
            worker.onerror = (event) => {
                stop();
                reject(new Error(event.message));
            };
            worker.postMessage(request);
        },
    );
}

/**
 * Fetches the border and the settlements, then has the worker load the
 * height map and the relief and build a grid of `segments`.
 */
export async function loadTerrain(
    signal: AbortSignal,
    phone: boolean,
    segments: number,
): Promise<TerrainData> {
    const url = urls(phone);
    const [border, settlements] = await Promise.all([
        fetch(url.border, { signal }).then(
            (r) => r.json() as Promise<GeoJSON.FeatureCollection>,
        ),
        fetch(url.settlements, { signal }).then(
            (r) => r.json() as Promise<Settlement[]>,
        ),
    ]);
    const geometry = border.features[0].geometry as
        | GeoJSON.Polygon
        | GeoJSON.MultiPolygon;
    const ring = (
        geometry.type === 'MultiPolygon'
            ? geometry.coordinates[0][0]
            : geometry.coordinates[0]
    ) as [number, number][];
    const absolute = (path: string) => new URL(path, location.href).href;
    const { grid, mesh, strips, reliefWidth } = await inWorker(
        {
            heights: absolute(url.heights),
            relief: absolute(url.relief),
            border: ring,
            segments,
        },
        signal,
    );

    return { ...grid, border: ring, settlements, strips, reliefWidth, mesh };
}

function terrainGeometry({ positions, uvs, index }: GridMesh): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new BufferAttribute(uvs, 2));
    geometry.setIndex(new BufferAttribute(index, 1));
    geometry.computeBoundingSphere();

    return geometry;
}

/**
 * Puts the relief on the GPU a strip per animation frame: the full 8,192 px
 * picture at once would stall the scroll for a third of a second. The
 * storage is allocated once (with room for the mipmaps), the strips go in
 * with `texSubImage2D` and the mipmaps are made at the end.
 */
function uploadRelief(
    gl: WebGLRenderer,
    data: TerrainData,
    signal: AbortSignal,
): Promise<DataTexture> {
    const width = data.reliefWidth;
    const texture = new DataTexture(
        null,
        width,
        width,
        RGBAFormat,
        UnsignedByteType,
    );
    texture.colorSpace = SRGBColorSpace;
    texture.flipY = false;
    texture.generateMipmaps = true;
    texture.minFilter = LinearMipmapLinearFilter;
    texture.magFilter = LinearFilter;
    // The camera looks at the ground at a slant: keep it sharp.
    texture.anisotropy = gl.capabilities.getMaxAnisotropy();
    texture.source.dataReady = false;
    texture.needsUpdate = true;
    gl.initTexture(texture);
    const context = gl.getContext() as WebGL2RenderingContext;
    const handle = (
        gl.properties.get(texture) as { __webglTexture: WebGLTexture }
    ).__webglTexture;

    return new Promise((resolve, reject) => {
        let next = 0;
        const step = () => {
            if (signal.aborted) {
                texture.dispose();
                reject(new DOMException('Aborted', 'AbortError'));

                return;
            }

            gl.state.activeTexture(context.TEXTURE0);
            gl.state.bindTexture(context.TEXTURE_2D, handle);
            gl.state.pixelStorei(context.UNPACK_FLIP_Y_WEBGL, false);
            gl.state.pixelStorei(context.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
            gl.state.pixelStorei(context.UNPACK_ALIGNMENT, 4);

            if (next < data.strips.length) {
                const strip = data.strips[next];
                context.texSubImage2D(
                    context.TEXTURE_2D,
                    0,
                    0,
                    next * STRIP_ROWS,
                    strip.width,
                    strip.height,
                    context.RGBA,
                    context.UNSIGNED_BYTE,
                    strip,
                );
                next += 1;
                gl.state.unbindTexture();
                requestAnimationFrame(step);

                return;
            }

            context.generateMipmap(context.TEXTURE_2D);
            gl.state.unbindTexture();
            data.strips.forEach((strip) => strip.close());
            resolve(texture);
        };

        requestAnimationFrame(step);
    });
}

export function TerrainMesh({
    data,
    onReady,
}: {
    data: TerrainData;
    /** Called once the relief is on the GPU and the mesh is drawn. */
    onReady?: () => void;
}) {
    const gl = useThree((state) => state.gl);
    const invalidate = useThree((state) => state.invalidate);
    const geometry = useMemo(() => terrainGeometry(data.mesh), [data]);
    const [relief, setRelief] = useState<DataTexture | null>(null);

    useEffect(() => {
        const abort = new AbortController();
        let uploaded: DataTexture | null = null;
        uploadRelief(gl, data, abort.signal).then(
            (texture) => {
                uploaded = texture;
                setRelief(texture);
                invalidate();
                onReady?.();
            },
            () => {},
        );

        return () => {
            abort.abort();
            uploaded?.dispose();
        };
    }, [gl, data, invalidate, onReady]);

    useEffect(() => () => geometry.dispose(), [geometry]);

    return (
        <>
            {relief !== null && (
                <mesh geometry={geometry}>
                    <meshBasicMaterial map={relief} />
                </mesh>
            )}
            {/* The dark ground the faded edges sink into. */}
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, 0]}>
                <planeGeometry args={[900, 900]} />
                <meshBasicMaterial color="#060B15" />
            </mesh>
        </>
    );
}
