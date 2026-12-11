type SceneCanvasProps = {
    /** Called when the device cannot keep the scene smooth: go static. */
    onDegrade: () => void;
};

/**
 * Placeholder for the house scene (chapters 1–6). The story loads this module
 * lazily, after the first paint, so `three` stays out of the first bundle;
 * the scene itself arrives with the next task of the landing plan.
 */
export default function SceneCanvas(_props: SceneCanvasProps) {
    return null;
}
