import { copy } from '../../copy';
import { arrowVector, aspectLabel, outlinePath } from '../../lib/orientation';

/** The drawing is `SIZE` × `SIZE` units; the arrow starts in its middle. */
const SIZE = 120;

const CENTRE = SIZE / 2;

const ARROW_LENGTH = 44;

const HEAD_LENGTH = 10;

const HEAD_HALF_WIDTH = 6;

function point(x: number, y: number): string {
    return `${Number(x.toFixed(2))} ${Number(y.toFixed(2))}`;
}

/** The arrow from the middle towards the side the roof faces. */
function Arrow({ aspectDeg }: { aspectDeg: number }) {
    const { x, y } = arrowVector(aspectDeg);
    const tipX = CENTRE + x * ARROW_LENGTH;
    const tipY = CENTRE + y * ARROW_LENGTH;
    const baseX = tipX - x * HEAD_LENGTH;
    const baseY = tipY - y * HEAD_LENGTH;

    return (
        <g className="fill-ink-950 stroke-ink-950">
            <path
                d={`M${point(CENTRE, CENTRE)}L${point(baseX, baseY)}`}
                strokeWidth={3}
                strokeLinecap="round"
            />
            <path
                d={`M${point(tipX, tipY)}L${point(baseX - y * HEAD_HALF_WIDTH, baseY + x * HEAD_HALF_WIDTH)}L${point(baseX + y * HEAD_HALF_WIDTH, baseY - x * HEAD_HALF_WIDTH)}Z`}
                strokeWidth={1}
                strokeLinejoin="round"
            />
            <circle
                cx={CENTRE}
                cy={CENTRE}
                r={4}
                className="fill-card"
                strokeWidth={2.5}
            />
        </g>
    );
}

type RoofOutlineProps = {
    outline: [number, number][] | null;
    aspectDeg: number | null;
};

/**
 * The roof seen from above, north up, with an arrow towards the side the
 * user set; without an outline only the arrow, without both nothing.
 */
export function RoofOutline({ outline, aspectDeg }: RoofOutlineProps) {
    const path = outline === null ? '' : outlinePath(outline, SIZE);

    if (path === '' && aspectDeg === null) {
        return null;
    }

    return (
        <svg
            role="img"
            aria-label={
                aspectDeg === null
                    ? copy.summary.outline
                    : copy.summary.outlineFacing(aspectLabel(aspectDeg))
            }
            viewBox={`0 0 ${SIZE} ${SIZE}`}
            className="size-24 lg:size-30"
        >
            {path !== '' && (
                <path
                    d={path}
                    className="fill-sun-200 stroke-sun-600"
                    strokeWidth={2}
                    strokeLinejoin="round"
                />
            )}
            {aspectDeg !== null && <Arrow aspectDeg={aspectDeg} />}
        </svg>
    );
}
