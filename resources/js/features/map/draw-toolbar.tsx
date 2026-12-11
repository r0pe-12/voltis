import { Undo2, X } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { DURATION_S, EASE_OUT, SHEET_SPRING } from './constants';
import { canClose, verticesLabel } from './draw';
import type { DrawState } from './draw';

type DrawToolbarProps = {
    state: DrawState;
    isMobile: boolean;
    onUndo: () => void;
    onFinish: () => void;
    onCancel: () => void;
};

const ERROR_TEXT: Record<NonNullable<DrawState['error']>, string> = {
    self_intersection: 'Ivice krova se sijeku. Poništi tačku pa nastavi.',
};

const TITLE = 'text-[15px] leading-5 font-semibold text-ink-950';

const BODY = 'mt-0.5 text-[13px] leading-4.5 text-ink-500';

const BUTTON = 'text-[15px] font-semibold';

// The secondary buttons are white on the white card, as in the design.
const OUTLINE = cn(BUTTON, 'bg-card text-ink-950');

/** `from` is where a part comes in from: below, above or off the bottom edge. */
function useEntry(from: number | string) {
    const reducedMotion = useReducedMotion();

    if (reducedMotion) {
        return {
            initial: { opacity: 0 },
            animate: { opacity: 1 },
            transition: { duration: DURATION_S.fast },
        };
    }

    return typeof from === 'string'
        ? { initial: { y: from }, animate: { y: 0 }, transition: SHEET_SPRING }
        : {
              initial: { opacity: 0, y: from },
              animate: { opacity: 1, y: 0 },
              transition: { duration: DURATION_S.base, ease: EASE_OUT },
          };
}

function Instructions({
    title,
    body,
    state,
}: {
    title: string;
    body: string;
    state: DrawState;
}) {
    return (
        <>
            <h2 className={TITLE}>{title}</h2>
            <p className={BODY}>
                {`${body} ${verticesLabel(state.vertices.length)}`}
            </p>
            {state.error !== null && (
                <p
                    role="alert"
                    className="mt-1.5 text-[13px] leading-4.5 font-medium text-destructive"
                >
                    {ERROR_TEXT[state.error]}
                </p>
            )}
        </>
    );
}

/**
 * What to do while a roof is drawn and the way out of it: on desktop a card
 * at the bottom (`mapa-crtanje-1440.png`; drawing stops at the button next to
 * the search), on a phone a card at the top and a bar at the bottom with the
 * way out (`mapa-crtanje-390.png`). Placed in the box the page gives it.
 */
export function DrawToolbar({
    state,
    isMobile,
    onUndo,
    onFinish,
    onCancel,
}: DrawToolbarProps) {
    const finishable = canClose(state);
    const undoable = state.vertices.length > 0;
    const cardEntry = useEntry(isMobile ? -8 : 12);
    const barEntry = useEntry('100%');

    if (isMobile) {
        return (
            <>
                <motion.section
                    aria-label="Crtanje krova"
                    className="pointer-events-auto absolute inset-x-4 top-3 rounded-lg bg-card p-3.5 shadow-lg"
                    {...cardEntry}
                >
                    <Instructions
                        title="Dodirni uglove krova redom"
                        body="Dodir na prvo tjeme zatvara oblik."
                        state={state}
                    />
                </motion.section>
                {/* Over the credits, as the sheet of a selected roof. */}
                <motion.div
                    className="pointer-events-auto absolute inset-x-0 bottom-0 z-10 flex gap-2 border-t border-ink-100 bg-card px-4 pt-3.5 pb-6"
                    {...barEntry}
                >
                    <Button
                        type="button"
                        variant="outline"
                        aria-label="Prekini crtanje"
                        onClick={onCancel}
                        className={cn(OUTLINE, 'size-12')}
                    >
                        <X aria-hidden="true" className="size-5" />
                    </Button>
                    <Button
                        type="button"
                        variant="outline"
                        onClick={onUndo}
                        disabled={!undoable}
                        className={cn(OUTLINE, 'h-12 flex-1 gap-2')}
                    >
                        <Undo2 aria-hidden="true" className="size-4.5" />
                        Poništi
                    </Button>
                    <Button
                        type="button"
                        onClick={onFinish}
                        disabled={!finishable}
                        className={cn(BUTTON, 'h-12 flex-1')}
                    >
                        Završi oblik
                    </Button>
                </motion.div>
            </>
        );
    }

    return (
        // The page keeps the box it stands in clear of the credits.
        <div className="pointer-events-none absolute inset-x-0 bottom-6 flex justify-center px-4">
            <motion.section
                aria-label="Crtanje krova"
                className="pointer-events-auto flex w-full max-w-175 items-center gap-6 rounded-lg bg-card py-3.5 pr-3.5 pl-5 shadow-lg"
                {...cardEntry}
            >
                <div className="min-w-0 flex-1">
                    <Instructions
                        title="Klikni uglove krova redom"
                        body="Klik na prvo tjeme ili dvoklik zatvara oblik."
                        state={state}
                    />
                </div>
                <div className="flex shrink-0 gap-4">
                    <Button
                        type="button"
                        variant="outline"
                        onClick={onUndo}
                        disabled={!undoable}
                        className={cn(OUTLINE, 'h-11 gap-2 border-input px-4')}
                    >
                        <Undo2 aria-hidden="true" className="size-4.5" />
                        Poništi tačku
                    </Button>
                    <Button
                        type="button"
                        onClick={onFinish}
                        disabled={!finishable}
                        className={cn(BUTTON, 'h-11 px-4')}
                    >
                        Završi oblik
                    </Button>
                </div>
            </motion.section>
        </div>
    );
}
