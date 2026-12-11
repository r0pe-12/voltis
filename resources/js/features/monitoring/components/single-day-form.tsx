import { motion } from 'motion/react';
import { CalendarDays } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { SourceBadge } from '@/components/source-badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ApiError } from '@/lib/api';
import { formatDate, formatDayMonth } from '@/lib/format';
import type { ProductionPreviewResponse } from '@/types/contracts';
import { fetchDaily, postProduction } from '../api';
import { formatDecimal, kwhText, localDate } from '../format';
import { EASE_OUT, useReducedMotionPreference } from '../motion';
import {
    KWH_INPUT_MESSAGES,
    parseKwh,
    SINGLE_DAY_ROW_MESSAGES,
} from '../production-input';
import type { PreviewRow } from '../types';
import { useApiResource } from '../use-api-resource';
import { RowStatus } from './row-status';

type SingleDayFormProps = {
    roofId: number;
    now: Date;
    initialDay: string;
    onWritten: (response: ProductionPreviewResponse) => void;
};

type Step =
    | { kind: 'idle' }
    | { kind: 'previewing' }
    | { kind: 'preview'; row: PreviewRow; kwh: number }
    | { kind: 'writing'; row: PreviewRow; kwh: number };

const FAILED = 'Upis trenutno nije uspio. Pokušaj ponovo.';

/** The server's word on a row that cannot be written, or null. */
function rowMessage(row: PreviewRow): string | null {
    if (row.status === 'unchanged') {
        return `Za ${formatDayMonth(row.day ?? '')} je već upisano ${formatDecimal(row.kwh ?? 0, 1, 2)} kWh.`;
    }

    if (row.status === 'error') {
        return (
            (row.error !== null ? SINGLE_DAY_ROW_MESSAGES[row.error] : null) ??
            FAILED
        );
    }

    return null;
}

/**
 * One day's production, entered by hand (unos-proizvodnje-1440.png, left
 * card). It goes through a preview (`dry_run: true`) before the write;
 * each step sends one request and any change drops the preview.
 */
export function SingleDayForm({
    roofId,
    now,
    initialDay,
    onWritten,
}: SingleDayFormProps) {
    const reduceMotion = useReducedMotionPreference();
    const inputId = useId();
    const messageId = useId();
    const [day, setDay] = useState(initialDay);
    const [kwhInput, setKwhInput] = useState('');
    const [step, setStep] = useState<Step>({ kind: 'idle' });
    const [message, setMessage] = useState<string | null>(null);
    const busy = useRef(false);
    const today = localDate(now);
    const dailyState = useApiResource(
        () => fetchDaily(roofId, day, day),
        [roofId, day],
    );
    const dayRow = dailyState.data?.days.find((row) => row.day === day) ?? null;
    const layers = dailyState.data?.layers;
    const sources = dailyState.data?.sources ?? {};

    const reset = () => {
        setStep({ kind: 'idle' });
        setMessage(null);
    };

    const preview = async () => {
        if (busy.current) {
            return;
        }

        if (day > today) {
            setMessage(KWH_INPUT_MESSAGES.future);

            return;
        }

        const parsed = parseKwh(kwhInput);

        if (!parsed.ok) {
            setMessage(KWH_INPUT_MESSAGES[parsed.error]);

            return;
        }

        busy.current = true;
        setMessage(null);
        setStep({ kind: 'previewing' });

        try {
            const response = await postProduction(roofId, {
                day,
                kwh: parsed.value,
                dry_run: true,
            });
            const row = response.rows[0];
            const rowText = row === undefined ? FAILED : rowMessage(row);

            if (row !== undefined && rowText === null) {
                setStep({ kind: 'preview', row, kwh: parsed.value });
            } else {
                setStep({ kind: 'idle' });
                setMessage(rowText);
            }
        } catch (failure) {
            setStep({ kind: 'idle' });
            setMessage(
                failure instanceof ApiError && failure.status === 422
                    ? failure.message
                    : FAILED,
            );
        } finally {
            busy.current = false;
        }
    };

    const write = async () => {
        if (busy.current || step.kind !== 'preview') {
            return;
        }

        busy.current = true;
        setStep({ ...step, kind: 'writing' });

        try {
            const response = await postProduction(roofId, {
                day,
                kwh: step.kwh,
                dry_run: false,
            });

            if (response.written > 0) {
                setKwhInput('');
                reset();
                dailyState.reload();
                onWritten(response);
            } else {
                const row = response.rows[0];
                setStep({ kind: 'idle' });
                setMessage(row === undefined ? FAILED : rowMessage(row));
            }
        } catch (failure) {
            setStep({ kind: 'preview', row: step.row, kwh: step.kwh });
            setMessage(
                failure instanceof ApiError && failure.status === 422
                    ? failure.message
                    : FAILED,
            );
        } finally {
            busy.current = false;
        }
    };

    const showsPreview = step.kind === 'preview' || step.kind === 'writing';

    return (
        <section className="rounded-lg border bg-card p-6 shadow-sm">
            <h2 className="text-base font-semibold text-ink-950">Jedan dan</h2>
            <p className="mt-0.5 text-xs text-ink-500">Brzi ručni unos.</p>

            <div className="mt-5 flex flex-col gap-2">
                <Label htmlFor={`${inputId}-day`}>Datum</Label>
                <div className="relative">
                    <CalendarDays
                        aria-hidden
                        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-500"
                    />
                    <Input
                        id={`${inputId}-day`}
                        type="date"
                        value={day}
                        max={today}
                        onChange={(event) => {
                            setDay(event.target.value);
                            reset();
                        }}
                        className="h-11 pl-9"
                    />
                </div>
            </div>

            <div className="mt-4 flex flex-col gap-2">
                <Label htmlFor={`${inputId}-kwh`}>Proizvodnja tog dana</Label>
                <div className="relative">
                    <Input
                        id={`${inputId}-kwh`}
                        inputMode="decimal"
                        autoComplete="off"
                        placeholder="kWh za taj dan"
                        value={kwhInput}
                        aria-invalid={message !== null && !showsPreview}
                        aria-describedby={messageId}
                        onChange={(event) => {
                            setKwhInput(event.target.value);
                            reset();
                        }}
                        className="h-11 pr-12"
                    />
                    <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 font-mono text-xs text-ink-500">
                        kWh
                    </span>
                </div>
                <div id={messageId} className="flex flex-col gap-1 text-xs">
                    {message !== null && (
                        <p className="text-destructive">{message}</p>
                    )}
                    <p className="text-ink-500">
                        Očitaj dnevnu proizvodnju sa invertera.
                    </p>
                    {dayRow !== null &&
                        dayRow.actual_kwh !== null &&
                        layers !== undefined && (
                            <p className="flex flex-wrap items-center gap-1.5 text-warning">
                                <span>{`Već uneseno: ${formatDecimal(dayRow.actual_kwh, 1, 2)} kWh. Novi unos ga zamjenjuje.`}</span>
                                <SourceBadge
                                    src={layers.actual.src}
                                    sources={sources}
                                />
                            </p>
                        )}
                </div>
            </div>

            <dl className="mt-4 divide-y divide-ink-100 border-b border-ink-100 text-sm">
                {[
                    {
                        label: 'Očekivano tog dana',
                        value: dayRow?.expected_kwh ?? null,
                        src: layers?.expected.src,
                    },
                    {
                        label: 'Izmjereno (satelit)',
                        value: dayRow?.measured_kwh ?? null,
                        src: layers?.measured.src,
                    },
                ].map((row) => (
                    <div
                        key={row.label}
                        className="flex items-center justify-between gap-3 py-3"
                    >
                        <dt className="text-ink-600">{row.label}</dt>
                        <dd className="flex items-center gap-2">
                            <span className="font-mono font-semibold text-ink-950">
                                {kwhText(row.value)}
                            </span>
                            {row.value !== null && row.src !== undefined && (
                                <SourceBadge src={row.src} sources={sources} />
                            )}
                        </dd>
                    </div>
                ))}
            </dl>

            {showsPreview ? (
                <motion.div
                    initial={reduceMotion ? false : { opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.25, ease: EASE_OUT }}
                    className="mt-4"
                >
                    <p className="inline-block rounded-sm bg-muted px-2 py-0.5 font-mono text-[11px] font-semibold tracking-wider text-ink-600 uppercase">
                        Pregled prije upisa
                    </p>
                    <div className="mt-2 grid grid-cols-[auto_auto_1fr] items-center gap-x-4 rounded-md border px-3 py-2.5 font-mono text-sm">
                        <span>{formatDate(step.row.day ?? day)}</span>
                        <span>{`${formatDecimal(step.kwh, 1, 2)} kWh`}</span>
                        <span className="font-sans">
                            <RowStatus row={step.row} />
                        </span>
                    </div>
                    <div className="mt-4 flex items-center justify-end gap-3">
                        <Button
                            variant="ghost"
                            onClick={reset}
                            disabled={step.kind === 'writing'}
                        >
                            Odustani
                        </Button>
                        <Button
                            size="lg"
                            onClick={() => void write()}
                            disabled={step.kind === 'writing'}
                        >
                            Upiši dan
                        </Button>
                    </div>
                </motion.div>
            ) : (
                <Button
                    size="lg"
                    className="mt-4 w-full"
                    onClick={() => void preview()}
                    disabled={step.kind === 'previewing'}
                >
                    Pregledaj unos
                </Button>
            )}
        </section>
    );
}
