import { motion } from 'motion/react';
import { FileSpreadsheet, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import type { DragEvent } from 'react';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { ProductionPreviewResponse } from '@/types/contracts';
import { postProduction } from '../api';
import {
    previewSummaryText,
    readFileText,
    toWrite,
    visiblePreviewRows,
    writeButtonLabel,
} from '../csv-preview';
import { formatDecimal, plural } from '../format';
import { EASE_OUT, useReducedMotionPreference } from '../motion';
import { RowStatus } from './row-status';

type CsvImportCardProps = {
    roofId: number;
    onWritten: (response: ProductionPreviewResponse) => void;
};

type Loaded = {
    name: string;
    csv: string;
    preview: ProductionPreviewResponse;
};

const FAILED = 'Pregled trenutno nije uspio. Pokušaj ponovo.';

function failureText(failure: unknown): string {
    return failure instanceof ApiError && failure.status === 422
        ? failure.message
        : FAILED;
}

/**
 * Several days from a CSV file (unos-proizvodnje-1440.png, right card):
 * the server previews the file (`dry_run: true`), the user confirms, then
 * the same text is written.
 */
export function CsvImportCard({ roofId, onWritten }: CsvImportCardProps) {
    const reduceMotion = useReducedMotionPreference();
    const inputRef = useRef<HTMLInputElement>(null);
    const busy = useRef(false);
    const [loaded, setLoaded] = useState<Loaded | null>(null);
    const [pending, setPending] = useState(false);
    const [expanded, setExpanded] = useState(false);
    const [dragging, setDragging] = useState(false);
    const [message, setMessage] = useState<string | null>(null);

    const clear = () => {
        setLoaded(null);
        setExpanded(false);
        setMessage(null);

        if (inputRef.current !== null) {
            inputRef.current.value = '';
        }
    };

    const choose = async (file: File | undefined) => {
        if (file === undefined || busy.current) {
            return;
        }

        busy.current = true;
        setPending(true);
        setMessage(null);
        setExpanded(false);

        try {
            const csv = await readFileText(file);
            const preview = await postProduction(roofId, {
                csv,
                dry_run: true,
            });
            setLoaded({ name: file.name, csv, preview });
        } catch (failure) {
            setLoaded(null);
            setMessage(failureText(failure));
        } finally {
            busy.current = false;
            setPending(false);
        }
    };

    const write = async () => {
        if (loaded === null || busy.current) {
            return;
        }

        busy.current = true;
        setPending(true);
        setMessage(null);

        try {
            const response = await postProduction(roofId, {
                csv: loaded.csv,
                dry_run: false,
            });
            clear();
            onWritten(response);
        } catch (failure) {
            setMessage(failureText(failure));
        } finally {
            busy.current = false;
            setPending(false);
        }
    };

    const onDrop = (event: DragEvent<HTMLDivElement>) => {
        event.preventDefault();
        setDragging(false);
        void choose(event.dataTransfer.files[0]);
    };

    const rows = loaded?.preview.rows ?? [];
    const { visible, hiddenCount } = expanded
        ? { visible: rows, hiddenCount: 0 }
        : visiblePreviewRows(rows);
    const writable = loaded === null ? 0 : toWrite(loaded.preview.summary);

    return (
        <section className="rounded-lg border bg-card p-6 shadow-sm">
            <header className="flex items-start justify-between gap-4">
                <div>
                    <h2 className="text-base font-semibold text-ink-950">
                        CSV fajl
                    </h2>
                    <p className="mt-0.5 text-xs text-ink-500">
                        Više dana odjednom. Format: date,kWh
                    </p>
                </div>
                <span className="shrink-0 rounded-sm bg-muted px-2 py-0.5 font-mono text-[11px] font-semibold tracking-wider text-ink-600 uppercase">
                    Pregled prije upisa
                </span>
            </header>

            <input
                ref={inputRef}
                type="file"
                accept=".csv,text/csv,text/plain"
                aria-label="CSV fajl"
                className="sr-only"
                tabIndex={-1}
                onChange={(event) => void choose(event.target.files?.[0])}
            />

            <div
                onDragOver={(event) => {
                    event.preventDefault();
                    setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={onDrop}
                className={cn(
                    'mt-4 flex items-center gap-3 rounded-lg border-2 border-dashed px-4 py-4 transition-colors',
                    dragging ? 'border-sun-500 bg-sun-100' : 'border-ink-200',
                )}
            >
                {loaded === null ? (
                    <>
                        <Upload
                            aria-hidden
                            className="size-5 shrink-0 text-ink-500"
                        />
                        <p className="flex-1 text-sm text-ink-600">
                            Izaberi CSV fajl ili ga prevuci ovdje
                        </p>
                        <Button
                            variant="outline"
                            disabled={pending}
                            onClick={() => inputRef.current?.click()}
                        >
                            Izaberi fajl
                        </Button>
                    </>
                ) : (
                    <>
                        <FileSpreadsheet
                            aria-hidden
                            className="size-5 shrink-0 text-ink-700"
                        />
                        <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold text-ink-950">
                                {loaded.name}
                            </p>
                            <p className="font-mono text-xs text-ink-500">
                                {`${rows.length} ${plural(rows.length, { one: 'red', few: 'reda', other: 'redova' })} · date,kWh`}
                            </p>
                        </div>
                        <Button
                            variant="ghost"
                            disabled={pending}
                            onClick={() => inputRef.current?.click()}
                        >
                            Zamijeni
                        </Button>
                    </>
                )}
            </div>

            {message !== null && (
                <motion.p
                    role="alert"
                    initial={reduceMotion ? false : { opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.25, ease: EASE_OUT }}
                    className="mt-3 text-sm text-destructive"
                >
                    {message}
                </motion.p>
            )}

            {loaded !== null && (
                <>
                    <div className="mt-4 overflow-x-auto rounded-lg border">
                        <table className="w-full text-sm">
                            <thead className="bg-ink-100 font-mono text-[11px] tracking-wider text-ink-500 uppercase">
                                <tr>
                                    <th
                                        scope="col"
                                        className="px-3 py-2 text-left font-medium"
                                    >
                                        Datum
                                    </th>
                                    <th
                                        scope="col"
                                        className="px-3 py-2 text-left font-medium"
                                    >
                                        kWh
                                    </th>
                                    <th
                                        scope="col"
                                        className="px-3 py-2 text-left font-medium"
                                    >
                                        Stanje
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-ink-100">
                                {visible.map((row, index) => (
                                    <motion.tr
                                        key={row.line ?? index}
                                        initial={
                                            reduceMotion || index >= 10
                                                ? false
                                                : { opacity: 0 }
                                        }
                                        animate={{ opacity: 1 }}
                                        transition={{
                                            duration: 0.2,
                                            delay: index * 0.02,
                                        }}
                                        className={cn(
                                            row.status === 'error' &&
                                                'bg-destructive-soft',
                                        )}
                                    >
                                        <td className="px-3 py-2.5 font-mono">
                                            {row.day !== null
                                                ? formatDate(row.day)
                                                : (row.input ?? '—')}
                                        </td>
                                        <td className="px-3 py-2.5 font-mono">
                                            {row.kwh !== null
                                                ? formatDecimal(row.kwh, 1, 2)
                                                : '—'}
                                        </td>
                                        <td className="px-3 py-2.5">
                                            <RowStatus row={row} />
                                        </td>
                                    </motion.tr>
                                ))}
                            </tbody>
                        </table>
                        {hiddenCount > 0 && (
                            <button
                                type="button"
                                onClick={() => setExpanded(true)}
                                className="w-full border-t border-ink-100 px-3 py-2.5 text-left text-sm text-ink-500 hover:text-ink-800"
                            >
                                {`… još ${hiddenCount} ${plural(hiddenCount, { one: 'red', few: 'reda', other: 'redova' })}`}
                            </button>
                        )}
                    </div>
                    <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <p className="text-sm font-semibold text-ink-950">
                            {previewSummaryText(loaded.preview.summary)}
                        </p>
                        <div className="flex items-center justify-end gap-3">
                            <Button
                                variant="ghost"
                                onClick={clear}
                                disabled={pending}
                            >
                                Odustani
                            </Button>
                            <Button
                                size="lg"
                                onClick={() => void write()}
                                disabled={writable === 0 || pending}
                            >
                                {writeButtonLabel(writable)}
                            </Button>
                        </div>
                    </div>
                </>
            )}
        </section>
    );
}
