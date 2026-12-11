import { Head, Link } from '@inertiajs/react';
import { useState } from 'react';
import { fetchRoof } from '@/features/monitoring/api';
import { CsvImportCard } from '@/features/monitoring/components/csv-import-card';
import { SingleDayForm } from '@/features/monitoring/components/single-day-form';
import { WriteResultMessage } from '@/features/monitoring/components/write-result-message';
import { initialEntryDay } from '@/features/monitoring/production-input';
import { useApiResource } from '@/features/monitoring/use-api-resource';
import { show } from '@/routes/roofs';
import type { ProductionPreviewResponse } from '@/types/contracts';

type ProductionProps = {
    roof: number | string;
};

/** Entering the roof's actual production: one day or a CSV file. */
export default function Production({ roof }: ProductionProps) {
    const id = Number(roof);
    const roofState = useApiResource(() => fetchRoof(id), [id]);
    const [initialDay] = useState(() =>
        initialEntryDay(window.location.search, new Date()),
    );
    const [written, setWritten] = useState<{
        count: number;
        key: number;
    } | null>(null);
    const onWritten = (response: ProductionPreviewResponse) =>
        setWritten((previous) => ({
            count: response.written,
            key: (previous?.key ?? 0) + 1,
        }));

    return (
        <>
            <Head title="Unos proizvodnje" />
            <div className="px-4 py-10 sm:px-6 lg:py-12">
                <div className="mx-auto flex w-full max-w-[1120px] flex-col gap-6">
                    <header>
                        <p className="font-mono text-xs tracking-widest text-ink-500 uppercase">
                            <Link
                                href={show.url(id)}
                                className="hover:text-ink-800 hover:underline"
                            >
                                Moj krov
                            </Link>
                            {' · Unos'}
                        </p>
                        <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-ink-950 sm:text-4xl">
                            Unos stvarne proizvodnje
                        </h1>
                        <p className="mt-2 min-h-6 text-sm text-ink-600 sm:text-base">
                            {roofState.data !== null &&
                                `${roofState.data.label} · dnevna proizvodnja sa invertera ili brojila`}
                        </p>
                    </header>
                    {written !== null && (
                        <WriteResultMessage
                            key={written.key}
                            written={written.count}
                            roofId={id}
                        />
                    )}
                    <div className="grid gap-6 lg:grid-cols-[400px_1fr] lg:items-start">
                        <SingleDayForm
                            roofId={id}
                            now={new Date()}
                            initialDay={initialDay}
                            onWritten={onWritten}
                        />
                        <CsvImportCard roofId={id} onWritten={onWritten} />
                    </div>
                </div>
            </div>
        </>
    );
}
