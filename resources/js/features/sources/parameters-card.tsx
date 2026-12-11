import { CircleAlert, ExternalLink } from 'lucide-react';
import { focusRingClass } from '@/components/app-header';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { ParameterStatus } from './parameter-status';
import type { ParameterRow } from './parameter-rows';
import { PageCard } from './source-cards';
import type { ParametersStatus } from './use-parameters';

type ParametersCardProps = {
    status: ParametersStatus;
    rows: ParameterRow[];
    onRetry: () => void;
};

const EMPTY = '—';

const SKELETON_ROW_KEYS = ['first', 'second', 'third', 'fourth', 'fifth'];

const headCellClass =
    'py-2 pl-6 text-left align-middle font-mono text-xs leading-5 font-normal tracking-[0.06em] text-muted-foreground uppercase';

/** Desktop padding of every cell; the columns start 24 px apart. */
const cellClass = 'align-middle md:py-4 md:pl-6';

/**
 * Card 1 of /izvori: every current parameter with its value, source, date
 * and whether the team has confirmed it. One DOM for both widths: a table
 * from `md`, and below it each row is a small card (izvori-390) — name and
 * state, then the value, then „source · date".
 */
export function ParametersCard({ status, rows, onRetry }: ParametersCardProps) {
    return (
        <PageCard
            title="Parametri proračuna"
            busy={status === 'loading'}
            aside={
                <code className="font-mono text-[11px] leading-4 whitespace-nowrap text-muted-foreground">
                    GET /api/parameters
                </code>
            }
        >
            {status === 'loading' && <ParametersLoading />}
            {status === 'error' && <ParametersError onRetry={onRetry} />}
            {status === 'ready' && <ParametersTable rows={rows} />}
        </PageCard>
    );
}

function ParametersTable({ rows }: { rows: ParameterRow[] }) {
    return (
        <table className="w-full border-collapse text-left text-sm leading-5 max-md:block">
            <caption className="sr-only">Parametri proračuna</caption>
            <thead className="bg-muted max-md:sr-only">
                <tr>
                    <th scope="col" className={cn(headCellClass, 'w-[26%]')}>
                        Parametar
                    </th>
                    <th scope="col" className={cn(headCellClass, 'w-[22%]')}>
                        Vrijednost
                    </th>
                    <th scope="col" className={cn(headCellClass, 'w-[25%]')}>
                        Izvor
                    </th>
                    <th scope="col" className={cn(headCellClass, 'w-[11%]')}>
                        Datum
                    </th>
                    <th scope="col" className={cn(headCellClass, 'pr-6')}>
                        Stanje
                    </th>
                </tr>
            </thead>
            <tbody className="max-md:block">
                {rows.map((row) => (
                    <ParameterTableRow key={row.id} row={row} />
                ))}
            </tbody>
        </table>
    );
}

function ParameterTableRow({ row }: { row: ParameterRow }) {
    return (
        <tr className="border-t border-border max-md:flex max-md:flex-wrap max-md:items-center max-md:gap-x-1 max-md:gap-y-1 max-md:px-4 max-md:py-3">
            <th
                scope="row"
                className={cn(
                    cellClass,
                    'text-left font-semibold text-ink-950 max-md:order-1 max-md:mr-2 max-md:min-w-0 max-md:flex-1',
                )}
            >
                {row.label}
            </th>
            <td
                className={cn(
                    cellClass,
                    'font-mono text-ink-950 max-md:order-3 max-md:basis-full max-md:text-base max-md:leading-6',
                )}
            >
                {row.value ?? EMPTY}
            </td>
            <td
                className={cn(
                    cellClass,
                    'break-words text-ink-900 max-md:order-4 max-md:text-xs max-md:leading-4 max-md:text-muted-foreground',
                )}
            >
                <ParameterSource row={row} />
            </td>
            <td
                className={cn(
                    cellClass,
                    'text-xs whitespace-nowrap text-muted-foreground max-md:order-5 max-md:leading-4 max-md:before:mr-1 max-md:before:content-["·"] md:font-mono',
                    row.date === null && 'max-md:hidden',
                )}
            >
                {row.date === null ? EMPTY : formatDate(row.date)}
            </td>
            <td
                className={cn(
                    cellClass,
                    'whitespace-nowrap max-md:order-2 md:pr-6',
                )}
            >
                <ParameterStatus needsSource={row.needsSource} />
            </td>
        </tr>
    );
}

/** The source's name; a link only for a real web address. */
function ParameterSource({ row }: { row: ParameterRow }) {
    if (row.sourceUrl === null) {
        return row.sourceLabel;
    }

    return (
        <a
            href={row.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={cn(
                'rounded-sm underline-offset-2 hover:underline',
                focusRingClass('light'),
            )}
        >
            {row.sourceLabel}
            <ExternalLink
                aria-hidden
                className="ml-1 inline size-3.5 align-[-2px] max-md:size-3"
            />
            <span className="sr-only"> (otvara se u novom prozoru)</span>
        </a>
    );
}

/** Five grey rows in place of the table; static under reduced motion. */
function ParametersLoading() {
    return (
        <div data-testid="parameters-loading" aria-hidden>
            {SKELETON_ROW_KEYS.map((rowKey) => (
                <div
                    key={rowKey}
                    className="flex items-center gap-6 border-t border-border px-4 py-4 md:px-6"
                >
                    <Skeleton className="h-4 flex-1 motion-reduce:animate-none md:max-w-[200px]" />
                    <Skeleton className="h-4 w-24 motion-reduce:animate-none max-md:hidden" />
                    <Skeleton className="h-4 w-32 motion-reduce:animate-none max-md:hidden" />
                    <Skeleton className="h-[22px] w-20 rounded-full motion-reduce:animate-none" />
                </div>
            ))}
        </div>
    );
}

/** The error message of ds-komponente („Poruke i stanja") with a retry. */
function ParametersError({ onRetry }: { onRetry: () => void }) {
    return (
        <div className="border-t border-border p-4 md:p-6">
            <div className="flex animate-in items-start gap-3 rounded-md bg-destructive-soft px-4 py-3 duration-(--duration-base) ease-out fade-in slide-in-from-top-2 motion-reduce:animate-none">
                <CircleAlert
                    aria-hidden
                    className="mt-0.5 size-5 shrink-0 text-destructive"
                />
                <div className="flex min-w-0 flex-1 flex-col items-start gap-2 sm:flex-row sm:justify-between sm:gap-4">
                    <div role="alert" className="flex min-w-0 flex-col gap-1">
                        <p className="text-sm leading-5 font-semibold text-destructive">
                            Parametri trenutno nijesu dostupni
                        </p>
                        <p className="text-sm leading-5 text-ink-700">
                            Server nije vratio listu parametara. Ništa ne
                            izmišljamo — pokušaj ponovo za nekoliko trenutaka.
                        </p>
                    </div>
                    <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={onRetry}
                        className="-mx-2.5 -my-1 font-semibold text-ink-950 hover:bg-destructive/10 sm:mx-0"
                    >
                        Pokušaj ponovo
                    </Button>
                </div>
            </div>
        </div>
    );
}
