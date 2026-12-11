/**
 * Whether the landing runs the 3D scene or the static story
 * (docs/design/MOTION.md §4 and §6). No imports: the first paint uses this
 * file.
 */

export type RenderMode = 'scene' | 'static';

/** A device with at most this many cores and this much memory (GB) is weak. */
const WEAK_CORES = 4;

const WEAK_MEMORY_GB = 4;

/**
 * `static` with reduced motion, without WebGL, when the visitor saves data
 * and on a weak device: few cores and little memory, both known.
 */
export function detectRenderMode(env: {
    reducedMotion: boolean;
    webgl: boolean;
    cores?: number;
    memory?: number;
    saveData?: boolean;
}): RenderMode {
    if (env.reducedMotion || !env.webgl || env.saveData === true) {
        return 'static';
    }

    const weak =
        env.cores !== undefined &&
        env.cores <= WEAK_CORES &&
        env.memory !== undefined &&
        env.memory <= WEAK_MEMORY_GB;

    return weak ? 'static' : 'scene';
}

/** True when the browser hands out a WebGL context. */
function hasWebgl(): boolean {
    try {
        const canvas = document.createElement('canvas');
        const context =
            canvas.getContext('webgl2') ?? canvas.getContext('webgl');

        if (context === null) {
            return false;
        }

        // Browsers cap live contexts: give the probe's one back right away.
        context.getExtension('WEBGL_lose_context')?.loseContext();

        return true;
    } catch {
        return false;
    }
}

/** What the browser tells about the device. Browser only, not for tests. */
export function probeEnvironment(): Parameters<typeof detectRenderMode>[0] {
    const device: Navigator & {
        deviceMemory?: number;
        connection?: { saveData?: boolean };
    } = navigator;

    return {
        reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)')
            .matches,
        webgl: hasWebgl(),
        cores: device.hardwareConcurrency,
        memory: device.deviceMemory,
        saveData: device.connection?.saveData,
    };
}
