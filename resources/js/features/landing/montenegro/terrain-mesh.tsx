import { useEffect, useMemo } from 'react';
import { BufferAttribute, Color, PlaneGeometry } from 'three';
import type { Vec3 } from '../lib/camera';
import {
    filmColor,
    heightUnits,
    LAKE_BELOW_M,
    LAKE_BOX,
    SEA_LEVEL_M,
    TERRAIN,
    terrainPixel,
    terrainWorld,
    terrariumHeight,
} from '../lib/terrain';

/**
 * The real relief of Montenegro (MOTION §2.4, `look=film`): a grid from the
 * height map, three times as high, coloured by height inside and outside
 * the border, flat shaded as in the prototype, so every facet catches the
 * low sun or falls into shadow (kadar-7). Data: public/landing/
 * (docs/design/ASSETS.md §3).
 */

/** `[lng, lat, population, city name, place]`, as the build script writes. */
export type Settlement = [
    number,
    number,
    number | null,
    string | null,
    'city' | 'town' | 'village',
];

export type TerrainData = {
    /** Width and height of the height map in pixels (1280 or 640). */
    width: number;
    /** Metres above sea level, row by row from the north-west. */
    heights: Float32Array;
    /** 1 where the pixel is inside the border of Montenegro. */
    inside: Uint8Array;
    /** The border ring, longitude and latitude. */
    border: [number, number][];
    settlements: Settlement[];
};

const URLS = {
    terrain: '/landing/terrain/montenegro-z9.png',
    border: '/landing/data/montenegro-border.geojson',
    settlements: '/landing/data/settlements.json',
};

/** Pixel of the height map at a position of the 1280 px grid. */
function pixelIndex(data: TerrainData, px: number, py: number): number {
    const k = data.width / TERRAIN.size;
    const at = (v: number) =>
        Math.min(data.width - 1, Math.max(0, Math.round((v + 0.5) * k - 0.5)));

    return at(py) * data.width + at(px);
}

export function heightAt(data: TerrainData, px: number, py: number): number {
    return data.heights[pixelIndex(data, px, py)];
}

/** A place on the ground: scene position and height in metres. */
export function groundPoint(
    data: TerrainData,
    lng: number,
    lat: number,
): { position: Vec3; metres: number } {
    const [px, py] = terrainPixel(lng, lat);
    const metres = heightAt(data, px, py);
    const [x, z] = terrainWorld(px, py);

    return { position: [x, heightUnits(Math.max(0, metres)), z], metres };
}

async function loadImageData(url: string): Promise<ImageData> {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext('2d', { willReadFrequently: true });

    if (context === null) {
        throw new Error('No 2D canvas.');
    }

    context.drawImage(image, 0, 0);

    return context.getImageData(0, 0, canvas.width, canvas.height);
}

/** The border filled into a mask of the height map's size. */
function borderMask(ring: [number, number][], width: number): Uint8Array {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = width;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    const inside = new Uint8Array(width * width);

    if (context === null) {
        return inside;
    }

    const k = width / TERRAIN.size;
    context.beginPath();
    ring.forEach(([lng, lat], i) => {
        const [px, py] = terrainPixel(lng, lat);
        const x = (px + 0.5) * k;
        const y = (py + 0.5) * k;

        if (i === 0) {
            context.moveTo(x, y);
        } else {
            context.lineTo(x, y);
        }
    });
    context.closePath();
    context.fillStyle = '#fff';
    context.fill();
    const pixels = context.getImageData(0, 0, width, width).data;

    for (let i = 0; i < inside.length; i++) {
        inside[i] = pixels[i * 4 + 3] > 127 ? 1 : 0;
    }

    return inside;
}

/** Fetches the height map, the border and the settlements. */
export async function loadTerrain(signal: AbortSignal): Promise<TerrainData> {
    const [image, border, settlements] = await Promise.all([
        loadImageData(URLS.terrain),
        fetch(URLS.border, { signal }).then(
            (r) => r.json() as Promise<GeoJSON.FeatureCollection>,
        ),
        fetch(URLS.settlements, { signal }).then(
            (r) => r.json() as Promise<Settlement[]>,
        ),
    ]);
    const width = image.width;
    const heights = new Float32Array(width * image.height);

    for (let i = 0; i < heights.length; i++) {
        heights[i] = terrariumHeight(
            image.data[i * 4],
            image.data[i * 4 + 1],
            image.data[i * 4 + 2],
        );
    }

    const geometry = border.features[0].geometry as
        | GeoJSON.Polygon
        | GeoJSON.MultiPolygon;
    const ring = (
        geometry.type === 'MultiPolygon'
            ? geometry.coordinates[0][0]
            : geometry.coordinates[0]
    ) as [number, number][];

    return {
        width,
        heights,
        inside: borderMask(ring, width),
        border: ring,
        settlements,
    };
}

/**
 * Land outside the border fades out and flattens from 34 to 49 units from
 * the middle, into the dark ground under it.
 */
function edgeFade(x: number, z: number): number {
    return Math.min(1, Math.max(0, (Math.hypot(x, z) - 34) / 15));
}

const [LAKE_WEST, LAKE_NORTH] = terrainPixel(LAKE_BOX[0], LAKE_BOX[1]);

const [LAKE_EAST, LAKE_SOUTH] = terrainPixel(LAKE_BOX[2], LAKE_BOX[3]);

function inLake(px: number, py: number, metres: number): boolean {
    return (
        metres < LAKE_BELOW_M &&
        px > LAKE_WEST &&
        px < LAKE_EAST &&
        py > LAKE_NORTH &&
        py < LAKE_SOUTH
    );
}

/** Scene height of a pixel, with the fade outside the border. */
function shownHeight(
    data: TerrainData,
    index: number,
    x: number,
    z: number,
): { units: number; land: boolean; metres: number } {
    const metres = data.heights[index];
    const land = metres > SEA_LEVEL_M && data.inside[index] === 1;
    const units =
        heightUnits(Math.max(0, metres)) * (land ? 1 : 1 - edgeFade(x, z));

    return { units, land, metres };
}

function terrainGeometry(data: TerrainData, segments: number): PlaneGeometry {
    const { world, size } = TERRAIN;
    const geometry = new PlaneGeometry(world, world, segments, segments);
    geometry.rotateX(-Math.PI / 2);
    const position = geometry.attributes.position;
    const colors = new Float32Array(position.count * 4);
    const colour = new Color();
    // Heights come in 4 m steps: a few hundred colours, each parsed once.
    const palette = new Map<string, [number, number, number]>();

    for (let i = 0; i < position.count; i++) {
        const x = position.getX(i);
        const z = position.getZ(i);
        const px = (x / world + 0.5) * size;
        const py = (z / world + 0.5) * size;
        const index = pixelIndex(data, px, py);
        const { units, land, metres } = shownHeight(data, index, x, z);
        position.setY(i, units);
        const inside = data.inside[index] === 1;
        const lake = land && inLake(px, py, metres);
        const key = `${metres}|${inside ? 1 : 0}|${lake ? 1 : 0}`;
        let rgb = palette.get(key);

        if (rgb === undefined) {
            colour.set(filmColor(metres, inside, lake));
            rgb = [colour.r, colour.g, colour.b];
            palette.set(key, rgb);
        }

        colors[i * 4] = rgb[0];
        colors[i * 4 + 1] = rgb[1];
        colors[i * 4 + 2] = rgb[2];
        colors[i * 4 + 3] = land ? 1 : 1 - edgeFade(x, z);
    }

    geometry.setAttribute('color', new BufferAttribute(colors, 4));
    // The shadow's normal bias still reads the vertex normals.
    geometry.computeVertexNormals();

    return geometry;
}

export function TerrainMesh({
    data,
    segments,
}: {
    data: TerrainData;
    segments: number;
}) {
    const geometry = useMemo(
        () => terrainGeometry(data, segments),
        [data, segments],
    );

    useEffect(() => () => geometry.dispose(), [geometry]);

    return (
        <>
            <mesh geometry={geometry} castShadow receiveShadow>
                <meshStandardMaterial
                    vertexColors
                    transparent
                    flatShading
                    roughness={1}
                    metalness={0}
                />
            </mesh>
            {/* The dark ground the faded edges sink into. */}
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, 0]}>
                <planeGeometry args={[900, 900]} />
                <meshBasicMaterial color="#060B15" />
            </mesh>
        </>
    );
}
