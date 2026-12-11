import { RotateCcw } from 'lucide-react';
import { useEffect, useId, useRef } from 'react';
import { Slider } from '@/components/ui/slider';
import { cn } from '@/lib/utils';
import { copy } from '../../copy';
import type { RoofType } from '../../lib/roof-target';
import { ChoiceCard } from './form-parts';

/** The range of the slider and its marks, in degrees. */
const MIN_TILT = 0;

const MAX_TILT = 60;

const TILT_MARKS = [0, 15, 30, 45, 60] as const;

/** Where the panel of a tilt drawing turns, and its length. */
const PIVOT = { x: 12, y: 32 };

const PANEL_LENGTH = 38;

const ARC_RADIUS = 12;

function pointAt(deg: number, length: number): { x: number; y: number } {
    const rad = (deg * Math.PI) / 180;

    return {
        x: Number((PIVOT.x + length * Math.cos(rad)).toFixed(2)),
        y: Number((PIVOT.y - length * Math.sin(rad)).toFixed(2)),
    };
}

/** A panel at `deg` on a flat line, the angle marked in sun. */
function TiltPicture({ deg }: { deg: number }) {
    const end = pointAt(deg, PANEL_LENGTH);
    const arcEnd = pointAt(deg, ARC_RADIUS);

    return (
        <svg viewBox="0 0 64 40" className="h-10 w-16">
            <path
                d="M4 32H60"
                className="stroke-ink-300"
                strokeWidth={1.5}
                fill="none"
            />
            <path
                d={`M${PIVOT.x + ARC_RADIUS} ${PIVOT.y}A${ARC_RADIUS} ${ARC_RADIUS} 0 0 0 ${arcEnd.x} ${arcEnd.y}`}
                className="stroke-sun-500"
                strokeWidth={2}
                fill="none"
            />
            <path
                d={`M${PIVOT.x} ${PIVOT.y}L${end.x} ${end.y}`}
                className="stroke-ink-950"
                strokeWidth={3.5}
                strokeLinecap="round"
                fill="none"
            />
        </svg>
    );
}

type TiltPickerProps = {
    roofType: RoofType | null;
    value: number | null;
    touched: boolean;
    onChange: (value: number) => void;
    onReset: () => void;
};

/**
 * „Nagib krova": four picture cards and an exact slider. Without a value
 * the server chooses the tilt, so the slider shows no position until the
 * user picks one.
 */
export function TiltPicker({
    roofType,
    value,
    touched,
    onChange,
    onReset,
}: TiltPickerProps) {
    const flat = roofType === 'flat';
    const sliderLabelId = useId();
    const helpId = useId();
    const sliderRef = useRef<HTMLSpanElement>(null);

    // The thumb of `ui/slider` takes no props: label it by the visible text.
    useEffect(() => {
        sliderRef.current
            ?.querySelector('[role="slider"]')
            ?.setAttribute('aria-labelledby', sliderLabelId);
    });

    const shownValue =
        value === null
            ? flat
                ? copy.tilt.flatAuto
                : copy.tilt.slopedDefault
            : copy.degrees(value);

    return (
        <fieldset
            className="flex min-w-0 flex-col gap-3"
            aria-describedby={helpId}
        >
            <legend className="mb-1 p-0 text-base font-semibold text-ink-950">
                {flat ? copy.tilt.flatTitle : copy.tilt.title}
            </legend>
            <p id={helpId} className="text-xs text-ink-600">
                {flat ? copy.tilt.flatHelp : copy.tilt.help}
            </p>
            <div className="grid grid-cols-4 gap-2 sm:gap-3">
                {copy.tilt.presets.map((preset) => (
                    <ChoiceCard
                        key={preset.deg}
                        id={`tilt-${preset.deg}`}
                        name="tilt"
                        checked={value === preset.deg}
                        label={preset.label}
                        hint={preset.hint}
                        picture={<TiltPicture deg={preset.deg} />}
                        onSelect={() => onChange(preset.deg)}
                    />
                ))}
            </div>
            <div className="mt-3 flex flex-col gap-3">
                <div className="flex items-baseline justify-between gap-4">
                    <span
                        id={sliderLabelId}
                        className="text-sm font-medium text-ink-950"
                    >
                        {copy.tilt.slider}
                    </span>
                    <span
                        className={cn(
                            'text-right text-ink-950',
                            value === null
                                ? 'text-sm font-medium'
                                : 'font-mono text-base font-semibold tabular-nums',
                        )}
                    >
                        {shownValue}
                    </span>
                </div>
                <Slider
                    ref={sliderRef}
                    min={MIN_TILT}
                    max={MAX_TILT}
                    step={1}
                    value={[value ?? MIN_TILT]}
                    aria-label={copy.tilt.slider}
                    onValueChange={([next]) => {
                        if (next !== undefined) {
                            onChange(next);
                        }
                    }}
                    className={cn(
                        'h-6 **:data-[slot=slider-range]:bg-ink-950 **:data-[slot=slider-thumb]:size-6 **:data-[slot=slider-thumb]:border-2 **:data-[slot=slider-thumb]:border-ink-950 **:data-[slot=slider-thumb]:shadow-md **:data-[slot=slider-track]:bg-ink-200',
                        value === null &&
                            '**:data-[slot=slider-range]:opacity-0 **:data-[slot=slider-thumb]:opacity-0 **:data-[slot=slider-thumb]:focus-visible:opacity-100',
                    )}
                />
                <div
                    aria-hidden
                    className="flex justify-between font-mono text-[11px] text-ink-500"
                >
                    {TILT_MARKS.map((mark) => (
                        <span key={mark}>{copy.degrees(mark)}</span>
                    ))}
                </div>
                {flat && touched && (
                    <button
                        type="button"
                        onClick={onReset}
                        className="inline-flex min-h-11 w-fit items-center gap-2 rounded-md px-1 text-sm font-semibold text-ink-950 underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    >
                        <RotateCcw aria-hidden className="size-4" />
                        {copy.tilt.flatReset}
                    </button>
                )}
            </div>
        </fieldset>
    );
}
