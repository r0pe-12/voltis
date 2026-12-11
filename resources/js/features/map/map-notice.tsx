import { CloudOff, Hourglass, MapPinOff, PencilLine } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import type { CSSProperties } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { DURATION_S, EASE_OUT, SHEET_SPRING } from './constants';
import { useIsMobile } from './use-is-mobile';
import type { ScreenPoint } from './use-projected-point';

/**
 * `missing`, `error` and `throttled` answer a click on the map; `basemap`
 * (the style did not arrive) and `display` (the map itself could not start)
 * stand in for the map.
 */
export type MapNoticeTone =
    | 'missing'
    | 'error'
    | 'throttled'
    | 'basemap'
    | 'display';

type Action = 'draw' | 'close' | 'retry';

type Content = {
    icon: LucideIcon;
    title: string;
    body: string;
    actions: Action[];
    /** Over a live map the card stays clear of the credits along its bottom. */
    overMap: boolean;
};

const CONTENT: Record<MapNoticeTone, Content> = {
    missing: {
        icon: MapPinOff,
        title: 'Ovdje nema ucrtane zgrade',
        body: 'U našim podacima na ovom mjestu nema obrisa. Nacrtaj krov u nekoliko klikova — procjena radi isto.',
        actions: ['draw', 'close'],
        overMap: true,
    },
    error: {
        icon: CloudOff,
        title: 'Zgrada trenutno ne može da se učita',
        body: 'Pokušaj ponovo za nekoliko sekundi ili nacrtaj krov sam.',
        actions: ['draw', 'close'],
        overMap: true,
    },
    throttled: {
        icon: Hourglass,
        title: 'Previše klikova u kratkom roku',
        body: 'Sačekaj minut pa pokušaj ponovo.',
        actions: ['close'],
        overMap: true,
    },
    basemap: {
        icon: CloudOff,
        title: 'Podloga mape se ne učitava',
        body: 'OpenFreeMap trenutno ne odgovara. Pokušaj ponovo za koji minut.',
        actions: ['retry'],
        overMap: false,
    },
    display: {
        icon: CloudOff,
        title: 'Mapa ne može da se prikaže',
        body: 'Pregledač nije uspio da pokrene 3D prikaz mape. Pokušaj ponovo ili otvori stranicu u drugom pregledaču.',
        actions: ['retry'],
        overMap: false,
    },
};

/**
 * From `md` up the card stands to the right of the clicked point, its bottom
 * level with it, and stays inside the map and above the credits wherever the
 * point goes. 380 px wide, up to 280 px tall, 16 px from the edges.
 */
const BESIDE_POINT = cn(
    'md:absolute md:-translate-y-full',
    'md:left-[clamp(1rem,calc(var(--notice-x)_+_3.5rem),calc(100%_-_24.75rem))]',
    'md:top-[clamp(18.5rem,var(--notice-y),calc(100%_-_3rem))]',
);

const BUTTON = 'h-11 px-5 text-sm font-semibold';

function useEntry() {
    const isMobile = useIsMobile();
    const reducedMotion = useReducedMotion();

    if (reducedMotion) {
        return {
            initial: { opacity: 0 },
            animate: { opacity: 1 },
            transition: { duration: DURATION_S.fast },
        };
    }

    // The way the roof panel comes in (MOTION §3.1).
    return isMobile
        ? {
              initial: { opacity: 0, y: '100%' },
              animate: { opacity: 1, y: 0 },
              transition: SHEET_SPRING,
          }
        : {
              initial: { opacity: 0, x: 24 },
              animate: { opacity: 1, x: 0 },
              transition: { duration: DURATION_S.base, ease: EASE_OUT },
          };
}

/**
 * A card over the map for what a click or the map itself could not do. A
 * button shows only when its tone has it and somebody listens. `anchor` is
 * the clicked point in px from the top left corner of the map: on desktop the
 * card stands next to it; on a phone, and without it, the card is at the
 * bottom (desktop: in the middle).
 */
export function MapNotice({
    tone,
    anchor = null,
    onDraw,
    onClose,
    onRetry,
}: {
    tone: MapNoticeTone;
    anchor?: ScreenPoint | null;
    onDraw?: () => void;
    onClose?: () => void;
    onRetry?: () => void;
}) {
    const entry = useEntry();
    const { icon: Icon, title, body, actions, overMap } = CONTENT[tone];
    const draw = actions.includes('draw') ? onDraw : undefined;
    const retry = actions.includes('retry') ? onRetry : undefined;
    const close = actions.includes('close') ? onClose : undefined;
    const place: CSSProperties | undefined =
        anchor === null
            ? undefined
            : ({
                  '--notice-x': `${anchor.x}px`,
                  '--notice-y': `${anchor.y}px`,
              } as CSSProperties);

    return (
        <div
            className={cn(
                'pointer-events-none absolute inset-0 flex items-end justify-center px-4 md:items-center md:p-4',
                overMap ? 'pb-18' : 'pb-4',
            )}
        >
            <div
                data-testid="map-notice-place"
                style={place}
                className={cn(
                    'w-full max-w-95',
                    anchor !== null && BESIDE_POINT,
                )}
            >
                <motion.div
                    role="alert"
                    className="pointer-events-auto rounded-xl bg-card p-5 shadow-lg"
                    {...entry}
                >
                    <div className="flex size-11 items-center justify-center rounded-md bg-accent text-accent-foreground">
                        <Icon aria-hidden="true" className="size-6" />
                    </div>
                    <h2 className="mt-3 text-lg leading-6 font-semibold text-ink-950">
                        {title}
                    </h2>
                    <p className="mt-3 text-sm leading-normal text-ink-600">
                        {body}
                    </p>
                    <div className="mt-3 flex gap-2">
                        {draw !== undefined && (
                            <Button
                                type="button"
                                onClick={draw}
                                className={cn(BUTTON, 'flex-1 gap-2')}
                            >
                                <PencilLine
                                    aria-hidden="true"
                                    className="size-4.5"
                                />
                                Nacrtaj krov
                            </Button>
                        )}
                        {retry !== undefined && (
                            <Button
                                type="button"
                                onClick={retry}
                                className={BUTTON}
                            >
                                Pokušaj ponovo
                            </Button>
                        )}
                        {close !== undefined && (
                            <Button
                                type="button"
                                // Next to the main action it steps back.
                                variant={
                                    draw === undefined ? 'outline' : 'ghost'
                                }
                                onClick={close}
                                className={cn(BUTTON, 'text-ink-950')}
                            >
                                Zatvori
                            </Button>
                        )}
                    </div>
                </motion.div>
            </div>
        </div>
    );
}
