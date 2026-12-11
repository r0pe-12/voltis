import { useMemo } from 'react';
import type { Ref } from 'react';
import type { DataTexture, SpriteMaterial } from 'three';
import { AdditiveBlending } from 'three';
import type { Vec3 } from '../lib/camera';
import { alphaTexture } from './alpha-texture';

/**
 * A soft additive glow around a light in the scene (windows, chimney, later
 * the sun disc and the energy line). The canvas is transparent and
 * `@react-three/postprocessing` is not installed, so these sprites stand in
 * for bloom (plan of the landing stream, "Odluke").
 */

let glowTexture: DataTexture | null = null;

/** Texels across the glow: smooth when it spans a third of a phone. */
const GLOW_SIZE = 128;

/**
 * One radial glow for every halo, made on first use: a bright core over a
 * long straight fall to nothing at the edge (the old gradient's 1 → 0.45 at
 * a quarter → 0, without its kink).
 */
function haloTexture(): DataTexture {
    glowTexture ??= alphaTexture(GLOW_SIZE, GLOW_SIZE, (u, v) => {
        const r = Math.min(1, Math.hypot(u - 0.5, v - 0.5) * 2);

        return 0.6 * (1 - r) + 0.4 * Math.exp(-((r / 0.15) ** 2));
    });

    return glowTexture;
}

export function Halo({
    position,
    size,
    color,
    materialRef,
}: {
    position: Vec3;
    /** Diameter in metres. */
    size: number;
    color: string;
    /** The caller sets `opacity` every frame. */
    materialRef?: Ref<SpriteMaterial>;
}) {
    const map = useMemo(haloTexture, []);

    return (
        <sprite position={position} scale={[size, size, 1]}>
            <spriteMaterial
                ref={materialRef}
                map={map}
                color={color}
                opacity={0}
                transparent
                depthWrite={false}
                blending={AdditiveBlending}
                toneMapped={false}
                fog={false}
            />
        </sprite>
    );
}
