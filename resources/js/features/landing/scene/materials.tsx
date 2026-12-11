import { useLoader, useThree } from '@react-three/fiber';
import { useLayoutEffect, useMemo } from 'react';
import {
    ImageBitmapLoader,
    MeshStandardMaterial,
    RepeatWrapping,
    Texture,
} from 'three';
import { chapterProgress } from '../lib/chapters';
import { houseChapterAt } from '../lib/sky';

/**
 * The shared materials of the house scene (MOTION §2.0: matte PBR with a fine
 * roughness). One instance each, so the chapters change a colour or a glow
 * in one place: chapter 3 paints the tracked roof face, chapter 6 turns the
 * ground and the foliage green, chapter 4 lights the windows again.
 */

const matte = (color: string, roughness = 0.92) =>
    new MeshStandardMaterial({
        color,
        roughness,
        metalness: 0,
        flatShading: true,
    });

/** Warm light of a window at dawn and at night (`sun` side of the palette). */
export const WINDOW_LIGHT = '#FFB35C';

export const sceneMaterials = {
    /**
     * The round plot under the house (r 22). Lighter and greyer than the
     * prototype's `#3A4A6B`, after the frames (MOTION §2.0); chapter 6 turns
     * it green.
     */
    ground: matte('#58647C', 0.96),
    /** Land beyond the plot, lost in the fog. */
    farGround: matte('#2C3A55', 1),
    mountains: matte('#2C3A55', 1),
    /** Crowns of the trees; chapter 6: greener. */
    foliage: matte('#56647F', 0.9),
    trunks: matte('#1B2740', 0.9),
    /** Plastered walls of the house. */
    walls: matte('#E9EDF3', 0.9),
    neighborWalls: matte('#B5BDCB', 0.9),
    /** Both roof planes of the neighbours and the north plane of the house. */
    roof: matte('#26334D', 0.8),
    /** The roof plane facing +Z, the one the story follows; chapter 3: `sun-500`. */
    trackedRoof: matte('#33415F', 0.8),
    chimney: matte('#44526D'),
    /** Door, porch posts and canopy. */
    wood: matte('#3D4354', 0.85),
    /** Steps, stones of the path and rocks. */
    stone: matte('#5A6781', 0.95),
    /** Window panes: their glow follows `windowGlowAt`. */
    windows: new MeshStandardMaterial({
        color: '#1B2740',
        emissive: WINDOW_LIGHT,
        emissiveIntensity: 0,
        roughness: 0.6,
    }),
    /** Lamp by the door and the top of the chimney. */
    porchLight: new MeshStandardMaterial({
        color: '#2C3A55',
        emissive: WINDOW_LIGHT,
        emissiveIntensity: 0,
        roughness: 0.6,
    }),
};

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

/** Window glow of a lit house. */
const GLOW_DAWN = 1.6;

const GLOW_NIGHT = 0.9;

/**
 * Emissive intensity of the windows at progress `p` (MOTION §2.1): lit at
 * dawn, out by `t = 0.2` of chapter 2, dark while the sun is up, lit again
 * from `t = 0.9` of chapter 4 to the end of the house chapters.
 */
export function windowGlowAt(p: number): number {
    const { index, t } = houseChapterAt(p);

    switch (index) {
        case 0:
            return GLOW_DAWN;
        case 1:
            return GLOW_DAWN * (1 - clamp01(t / 0.2));
        case 2:
            return 0;
        case 3:
            return GLOW_NIGHT * clamp01((chapterProgress(p, 4) - 0.9) / 0.1);
        default:
            return GLOW_NIGHT;
    }
}

const MAP_NAMES = [
    'roof-normal',
    'roof-roughness',
    'plaster-normal',
    'plaster-roughness',
    'wood-normal',
    'gravel-normal',
] as const;

const textureUrls = (size: 512 | 1024) =>
    MAP_NAMES.map((name) => `/landing/textures/${name}-${size}.webp`);

/**
 * The maps are decoded off the main thread (`createImageBitmap`), so the
 * first frames of the scene do not wait on six image decodes. The pixels are
 * the ones `TextureLoader` gave: flipped as `flipY` does, no premultiplied
 * alpha and no colour conversion (they are data, not colours).
 */
function configureLoader(loader: ImageBitmapLoader) {
    loader.setOptions({
        imageOrientation: 'flipY',
        premultiplyAlpha: 'none',
        colorSpaceConversion: 'none',
    });
}

function bitmapTexture(bitmap: ImageBitmap): Texture {
    const texture = new Texture(bitmap);
    // An ImageBitmap is flipped when decoded; WebGL cannot flip it again.
    texture.flipY = false;
    texture.needsUpdate = true;

    return texture;
}

/**
 * Anisotropic filtering for the maps seen at a glancing angle (the roof, the
 * ground): without it their fine grooves shimmer and run into lines.
 */
const MAX_ANISOTROPY = 8;

function tile(
    texture: Texture,
    x: number,
    y: number,
    anisotropy: number,
): Texture {
    texture.wrapS = RepeatWrapping;
    texture.wrapT = RepeatWrapping;
    texture.repeat.set(x, y);
    texture.anisotropy = anisotropy;

    return texture;
}

/**
 * Loads the CC0 surface maps (docs/design/ASSETS.md §1; 512 px on a phone)
 * and puts them on the shared materials. Suspends until they are there.
 */
export function SurfaceMaps({ phone }: { phone: boolean }) {
    const gl = useThree((state) => state.gl);
    const bitmaps = useLoader(
        ImageBitmapLoader,
        textureUrls(phone ? 512 : 1024),
        configureLoader,
    );
    const maps = useMemo(() => {
        const [
            roofNormal,
            roofRoughness,
            plasterNormal,
            plasterRoughness,
            woodNormal,
            gravelNormal,
        ] = bitmaps.map(bitmapTexture);

        return {
            roofNormal,
            roofRoughness,
            plasterNormal,
            plasterRoughness,
            woodNormal,
            gravelNormal,
        };
    }, [bitmaps]);

    useLayoutEffect(() => {
        const m = sceneMaterials;
        const anisotropy = Math.min(
            MAX_ANISOTROPY,
            gl.capabilities.getMaxAnisotropy(),
        );

        tile(maps.roofNormal, 3, 1.5, anisotropy);
        tile(maps.roofRoughness, 3, 1.5, anisotropy);
        tile(maps.plasterNormal, 2, 1, anisotropy);
        tile(maps.plasterRoughness, 2, 1, anisotropy);
        tile(maps.woodNormal, 1, 1, anisotropy);
        tile(maps.gravelNormal, 10, 10, anisotropy);

        for (const roof of [m.roof, m.trackedRoof]) {
            roof.normalMap = maps.roofNormal;
            roof.roughnessMap = maps.roofRoughness;
            roof.normalScale.setScalar(0.3);
        }

        for (const wall of [m.walls, m.neighborWalls]) {
            wall.normalMap = maps.plasterNormal;
            wall.roughnessMap = maps.plasterRoughness;
            wall.normalScale.setScalar(0.5);
        }

        m.wood.normalMap = maps.woodNormal;
        m.ground.normalMap = maps.gravelNormal;
        m.ground.normalScale.setScalar(0.35);

        for (const material of Object.values(m)) {
            material.needsUpdate = true;
        }

        // On the GPU now, before a chapter first draws them.
        Object.values(maps).forEach((texture) => gl.initTexture(texture));
    }, [gl, maps]);

    return null;
}
