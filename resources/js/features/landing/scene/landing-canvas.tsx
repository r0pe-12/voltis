import type { RenderProps, RootState } from '@react-three/fiber';
import { createRoot, events, extend } from '@react-three/fiber';
import type { CSSProperties, ReactNode } from 'react';
import {
    Suspense,
    useInsertionEffect,
    useLayoutEffect,
    useRef,
    useState,
} from 'react';
import {
    BufferGeometry,
    Color,
    DirectionalLight,
    Fog,
    Group,
    HemisphereLight,
    InstancedMesh,
    Mesh,
    MeshBasicMaterial,
    MeshStandardMaterial,
    PlaneGeometry,
    Points,
    PointsMaterial,
    SphereGeometry,
    Sprite,
    SpriteMaterial,
} from 'three';
import { StoryContext, useStory } from '../story/story-context';

/**
 * The `three` classes the landing's canvases write as JSX (`<mesh>`,
 * `<fog>`, …). R3F's `<Canvas>` registers the whole `three` namespace, which
 * keeps every class of the library in the bundle; registering only these
 * lets the bundler drop the rest (MOTION §7: the lazy 3D part ≤ 250 KB gzip).
 * A new JSX element in a scene needs its class here.
 */
extend({
    BufferGeometry,
    Color,
    DirectionalLight,
    Fog,
    Group,
    HemisphereLight,
    InstancedMesh,
    Mesh,
    MeshBasicMaterial,
    MeshStandardMaterial,
    PlaneGeometry,
    Points,
    PointsMaterial,
    SphereGeometry,
    Sprite,
    SpriteMaterial,
});

type Size = { width: number; height: number; top: number; left: number };

export type LandingCanvasProps = Omit<
    RenderProps<HTMLCanvasElement>,
    'size' | 'events'
> & {
    children: ReactNode;
    style?: CSSProperties;
    'aria-hidden'?: boolean | 'true' | 'false';
};

/**
 * R3F's `<Canvas>` for the landing, on its public `createRoot`: the canvas
 * fills the wrapper, follows its size and takes pointer events on the
 * wrapper. The story is handed into the 3D tree (a separate React root).
 */
export function LandingCanvas({
    children,
    style,
    'aria-hidden': ariaHidden,
    onCreated,
    ...config
}: LandingCanvasProps) {
    const story = useStory();
    const wrapper = useRef<HTMLDivElement>(null);
    const canvas = useRef<HTMLCanvasElement>(null);
    const root = useRef<ReturnType<typeof createRoot> | null>(null);
    const [size, setSize] = useState<Size | null>(null);

    useLayoutEffect(() => {
        const element = wrapper.current;

        if (element === null) {
            return;
        }

        const measure = () => {
            const { width, height, top, left } =
                element.getBoundingClientRect();
            setSize((last) =>
                last?.width === width && last.height === height
                    ? last
                    : { width, height, top, left },
            );
        };

        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(element);

        return () => observer.disconnect();
    }, []);

    useLayoutEffect(() => {
        if (
            size === null ||
            size.width === 0 ||
            size.height === 0 ||
            canvas.current === null
        ) {
            return;
        }

        root.current ??= createRoot(canvas.current);
        void root.current.configure({
            ...config,
            size,
            events,
            onCreated: (state: RootState) => {
                if (wrapper.current !== null) {
                    state.events.connect?.(wrapper.current);
                }

                onCreated?.(state);
            },
        });
        root.current.render(
            <StoryContext value={story}>
                <Suspense fallback={null}>{children}</Suspense>
            </StoryContext>,
        );
    });

    // Only the final removal releases the root (not a StrictMode replay).
    useInsertionEffect(
        () => () => {
            root.current?.unmount();
            root.current = null;
        },
        [],
    );

    return (
        <div
            ref={wrapper}
            aria-hidden={ariaHidden}
            style={{
                position: 'relative',
                width: '100%',
                height: '100%',
                overflow: 'hidden',
                ...style,
            }}
        >
            <canvas ref={canvas} style={{ display: 'block' }} />
        </div>
    );
}
