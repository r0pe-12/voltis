import { ArrowRight, RotateCw, X } from 'lucide-react';
import { motion, useDragControls, useReducedMotion } from 'motion/react';
import type { PanInfo } from 'motion/react';
import { useId } from 'react';
import type { ReactNode } from 'react';
import { SourceBadge } from '@/components/source-badge';
import { Button } from '@/components/ui/button';
import { formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { SourceInfo } from '@/types/contracts';
import { aspectLabel } from './aspect';
import type { RoofType } from './aspect';
import { DURATION_S, EASE_OUT, SHEET_SPRING } from './constants';
import type { RoofCandidate } from './roof-candidate';
import { RoofTypePicker } from './roof-type-picker';

type RoofPanelProps = {
    candidate: RoofCandidate;
    aspectDeg: number;
    aspectSrc: 'voltis' | 'user';
    roofType: RoofType | null;
    sources: Record<string, SourceInfo>;
    /** `sheet`: the bottom sheet of a phone, with only the main rows. */
    variant: 'desktop' | 'sheet';
    onRoofTypeChange: (type: RoofType) => void;
    onAspectReset: () => void;
    onContinue: () => void;
    /** Lets the roof go: the X, a pulled-down sheet and „Izaberi drugu zgradu". */
    onClear: () => void;
    /** „Nacrtaj ponovo" under a drawn roof; without it the button clears. */
    onRedraw?: () => void;
};

// Pulled down this far, the sheet lets the roof go.
const SHEET_CLOSE_PX = 120;

function heading(candidate: RoofCandidate): {
    eyebrow: string;
    title: string;
    subtitle: string | null;
    again: string;
} {
    if (candidate.source === 'drawn') {
        return {
            eyebrow: 'Nacrtan krov',
            title: 'Tvoj nacrtani krov',
            subtitle: 'Obris si nacrtao na mapi',
            again: 'Nacrtaj ponovo',
        };
    }

    const { parcel } = candidate;

    return {
        eyebrow: 'Izabrana zgrada',
        title:
            parcel === null
                ? 'Izabrana zgrada'
                : `Parcela ${parcel.parcelNo}, ${parcel.municipality}`,
        subtitle:
            parcel !== null
                ? `K.O. ${parcel.cadastralMunicipality}`
                : candidate.source === 'overture'
                  ? 'Obris iz Overture Maps'
                  : null,
        again: 'Izaberi drugu zgradu',
    };
}

function useEntry(variant: RoofPanelProps['variant']) {
    const reducedMotion = useReducedMotion();

    if (reducedMotion) {
        return {
            initial: { opacity: 0 },
            animate: { opacity: 1 },
            transition: { duration: DURATION_S.fast },
        };
    }

    // MOTION §3.1: the sheet rises on a spring, the card slides in from the right.
    return variant === 'sheet'
        ? {
              initial: { y: '100%' },
              animate: { y: 0 },
              transition: SHEET_SPRING,
          }
        : {
              initial: { opacity: 0, x: 24 },
              animate: { opacity: 1, x: 0 },
              transition: { duration: DURATION_S.base, ease: EASE_OUT },
          };
}

function Row({
    label,
    value,
    src,
    sources,
    children,
}: {
    label: string;
    value: string;
    src: string;
    sources: Record<string, SourceInfo>;
    children?: ReactNode;
}) {
    return (
        <div className="flex items-start justify-between gap-3 border-b border-ink-100 py-2.5">
            <dt className="text-sm leading-5.5 text-ink-600">{label}</dt>
            <dd className="flex flex-col items-end gap-1">
                <span className="flex items-center gap-2">
                    <span className="font-mono text-sm font-medium whitespace-nowrap text-ink-950 tabular-nums">
                        {value}
                    </span>
                    <SourceBadge src={src} sources={sources} />
                </span>
                {children}
            </dd>
        </div>
    );
}

/**
 * The selected roof: what is known about it, its roof type and the way on to
 * Detalji krova. The usable area and the largest system are never computed in
 * the browser: both rows show „—" with the source of their parameter.
 */
export function RoofPanel({
    candidate,
    aspectDeg,
    aspectSrc,
    roofType,
    sources,
    variant,
    onRoofTypeChange,
    onAspectReset,
    onContinue,
    onClear,
    onRedraw,
}: RoofPanelProps) {
    const titleId = useId();
    const hintId = useId();
    const entry = useEntry(variant);
    const dragControls = useDragControls();
    const sheet = variant === 'sheet';
    const { eyebrow, title, subtitle, again } = heading(candidate);
    const onAgain =
        candidate.source === 'drawn' ? (onRedraw ?? onClear) : onClear;
    const height = candidate.heightM;

    function onDragEnd(_event: unknown, info: PanInfo): void {
        if (info.offset.y > SHEET_CLOSE_PX) {
            onClear();
        }
    }

    const rows = (
        <dl className={cn(sheet ? 'mt-3 border-t border-ink-100' : 'mt-5')}>
            <Row
                label="Površina krova"
                value={`${formatNumber(candidate.areaM2.value, 2)} m²`}
                src={candidate.areaM2.src}
                sources={sources}
            />
            {!sheet && (
                <>
                    <Row
                        label="Iskoristiva površina"
                        value="—"
                        src="param:usable_factor"
                        sources={sources}
                    />
                    <Row
                        label="Najveća snaga krova"
                        value="—"
                        src="param:panel_wp_per_m2"
                        sources={sources}
                    />
                </>
            )}
            <Row
                label="Strana krova"
                value={`${aspectLabel(aspectDeg)} · ${formatNumber(aspectDeg, 0)}°`}
                src={aspectSrc}
                sources={sources}
            >
                {aspectSrc === 'user' && (
                    <button
                        type="button"
                        onClick={onAspectReset}
                        className="relative rounded-sm text-xs font-semibold text-ink-950 underline underline-offset-4 outline-none after:absolute after:-inset-x-2 after:-inset-y-3 hover:text-ink-600 focus-visible:ring-2 focus-visible:ring-ring"
                    >
                        Vrati izračunatu stranu
                    </button>
                )}
            </Row>
            {!sheet && height !== null && (
                <Row
                    label="Visina zgrade"
                    value={`${formatNumber(height.value, 0)} m`}
                    src={height.src}
                    sources={sources}
                />
            )}
        </dl>
    );

    return (
        <motion.section
            aria-labelledby={titleId}
            className={cn(
                'pointer-events-auto absolute z-10 bg-card shadow-lg',
                sheet
                    ? 'inset-x-0 bottom-0 max-h-[85%] overflow-y-auto rounded-t-xl px-4 pb-6'
                    : 'top-6 right-6 max-h-[calc(100%-3rem)] w-104 overflow-y-auto rounded-xl p-6',
            )}
            {...entry}
            {...(sheet && {
                drag: 'y' as const,
                dragListener: false,
                dragControls,
                dragConstraints: { top: 0, bottom: 0 },
                dragElastic: { top: 0, bottom: 1 },
                onDragEnd,
            })}
        >
            {sheet && (
                <div
                    aria-hidden="true"
                    onPointerDown={(event) => dragControls.start(event)}
                    className="-mx-4 flex h-6 cursor-grab touch-none items-center justify-center active:cursor-grabbing"
                >
                    <span className="h-1 w-10 rounded-full bg-ink-200" />
                </div>
            )}
            <div className="flex items-start gap-4">
                <div className="min-w-0 flex-1">
                    <p className="font-mono text-xs leading-4 tracking-[0.16em] text-ink-500 uppercase">
                        {eyebrow}
                    </p>
                    <h2
                        id={titleId}
                        className={cn(
                            'mt-1.5 font-display font-semibold tracking-[-0.01em] text-ink-950',
                            sheet
                                ? 'text-xl leading-6.5'
                                : 'text-[22px] leading-7',
                        )}
                    >
                        {title}
                    </h2>
                    {!sheet && subtitle !== null && (
                        <p className="mt-1.5 text-[13px] leading-[18px] text-ink-500">
                            {subtitle}
                        </p>
                    )}
                </div>
                {!sheet && (
                    <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label="Zatvori"
                        onClick={onClear}
                        className="-mt-2.5 -mr-2.5 size-11 text-ink-600 hover:text-ink-950"
                    >
                        <X aria-hidden="true" className="size-5" />
                    </Button>
                )}
            </div>
            {rows}
            <div className={sheet ? 'mt-3.5' : 'mt-4'}>
                <RoofTypePicker
                    value={roofType}
                    hint={candidate.roofTypeHint}
                    onChange={onRoofTypeChange}
                    compact={sheet}
                />
            </div>
            {!sheet && (
                <p className="mt-5 flex gap-3 rounded-md bg-muted px-4 py-3 text-[13px] leading-[18px] text-ink-600">
                    <RotateCw
                        aria-hidden="true"
                        className="mt-px size-4 shrink-0 text-ink-950"
                    />
                    Strelica pokazuje na koju stranu gleda krov. Ako nije dobra,
                    prevuci njenu ručku na mapi.
                </p>
            )}
            {roofType === null && (
                <p id={hintId} className="mt-4 text-sm text-ink-600">
                    Izaberi tip krova.
                </p>
            )}
            <Button
                type="button"
                onClick={onContinue}
                disabled={roofType === null}
                aria-describedby={roofType === null ? hintId : undefined}
                className={cn(
                    'h-13 w-full gap-2 text-base font-semibold',
                    roofType === null ? 'mt-2' : sheet ? 'mt-3.5' : 'mt-4.5',
                )}
            >
                Nastavi na detalje krova
                <ArrowRight aria-hidden="true" className="size-4.5" />
            </Button>
            {!sheet && (
                <Button
                    type="button"
                    variant="ghost"
                    onClick={onAgain}
                    className="mt-2 h-11 w-full text-[15px] font-semibold text-ink-950"
                >
                    {again}
                </Button>
            )}
        </motion.section>
    );
}
