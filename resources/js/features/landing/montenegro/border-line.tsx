import { useEffect, useMemo } from 'react';
import type { BufferGeometry } from 'three';
import { CatmullRomCurve3, TubeGeometry, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { TerrainData } from './terrain-mesh';
import { groundPoint } from './terrain-mesh';

/**
 * The border of Montenegro (MOTION §2.4): a thin tube in `#FFAE1F` just over
 * the ground, without tone mapping, so the glow catches it. Only the land
 * part is drawn; the coast is where the terrain meets the sea.
 */

/** Points between two border vertices, for a line that hugs the relief. */
const STEPS = 4;

/** Ground under this height (m) counts as sea: the line breaks there. */
const LAND_FROM_M = 1;

const LIFT = 0.22;

function borderGeometry(data: TerrainData): BufferGeometry | null {
    const tubes: BufferGeometry[] = [];
    let run: Vector3[] = [];
    const flush = () => {
        if (run.length > 1) {
            tubes.push(
                new TubeGeometry(
                    new CatmullRomCurve3(run, false, 'catmullrom', 0.1),
                    run.length * 4,
                    0.1,
                    5,
                ),
            );
        }

        run = [];
    };
    const ring = data.border;

    ring.forEach(([lng, lat], i) => {
        const [nextLng, nextLat] = ring[(i + 1) % ring.length];

        for (let k = 0; k < STEPS; k++) {
            const { position, metres } = groundPoint(
                data,
                lng + ((nextLng - lng) * k) / STEPS,
                lat + ((nextLat - lat) * k) / STEPS,
            );

            if (metres > LAND_FROM_M) {
                run.push(
                    new Vector3(position[0], position[1] + LIFT, position[2]),
                );
            } else {
                flush();
            }
        }
    });
    flush();

    if (tubes.length === 0) {
        return null;
    }

    const merged = mergeGeometries(tubes);
    tubes.forEach((tube) => tube.dispose());

    return merged;
}

export function BorderLine({ data }: { data: TerrainData }) {
    const geometry = useMemo(() => borderGeometry(data), [data]);

    useEffect(() => () => geometry?.dispose(), [geometry]);

    if (geometry === null) {
        return null;
    }

    return (
        <mesh geometry={geometry}>
            <meshBasicMaterial color="#FFAE1F" fog={false} toneMapped={false} />
        </mesh>
    );
}
