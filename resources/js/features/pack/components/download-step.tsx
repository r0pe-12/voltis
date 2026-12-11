import { Check, Download, Loader2 } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { copy } from '../copy';
import type { PackFile, PackFileName } from '../pdf/build-pack';
import {
    buildPack,
    downloadBytes,
    PACK_FILES,
    packZipName,
} from '../pdf/build-pack';
import type { PackDocumentData } from '../pdf/document-data';
import { loadPackFonts } from '../pdf/fonts';
import { PackCard } from './pack-card';

type Built = { files: PackFile[]; zip: Uint8Array };

const PRIMARY_CLASS =
    'min-h-11 bg-sun-500 px-5 font-semibold text-ink-950 hover:bg-sun-400';

/** Step 4: the five PDFs made in the browser, one by one, and the ZIP. */
export function DownloadStep({
    data,
    onEdit,
}: {
    data: PackDocumentData;
    onEdit: () => void;
}) {
    const reduceMotion = useReducedMotion() ?? false;
    const [ready, setReady] = useState<PackFileName[]>([]);
    const [built, setBuilt] = useState<Built | null>(null);
    const [failed, setFailed] = useState(false);
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        let active = true;

        loadPackFonts()
            .then((fonts) =>
                buildPack(data, fonts, (name) => {
                    if (active) {
                        setReady((current) => [...current, name]);
                    }
                }),
            )
            .then((result) => {
                if (active) {
                    setBuilt(result);
                }
            })
            .catch(() => {
                if (active) {
                    setFailed(true);
                }
            });

        return () => {
            active = false;
        };
    }, [data, attempt]);

    const retry = (): void => {
        setReady([]);
        setBuilt(null);
        setFailed(false);
        setAttempt((value) => value + 1);
    };

    return (
        <PackCard
            id="pack-download"
            title={copy.download.title}
            intro={copy.download.intro}
        >
            <ul className="flex flex-col">
                {PACK_FILES.map((name, index) => {
                    const done = ready.includes(name);
                    const label = copy.download.documents[index];
                    const file = built?.files.find(
                        (item) => item.name === name,
                    );

                    return (
                        <li
                            key={name}
                            className="flex min-h-12 items-center justify-between gap-3 border-b border-ink-100 py-2 last:border-b-0"
                        >
                            <span className="flex min-w-0 items-center gap-3">
                                <motion.span
                                    aria-hidden
                                    key={done ? 'done' : 'making'}
                                    initial={
                                        reduceMotion || !done
                                            ? false
                                            : { scale: 0.6, opacity: 0 }
                                    }
                                    animate={{ scale: 1, opacity: 1 }}
                                    transition={{ duration: 0.2 }}
                                    className={cn(
                                        'flex size-6 shrink-0 items-center justify-center rounded-full',
                                        done
                                            ? 'bg-ink-950 text-white'
                                            : 'bg-ink-100 text-ink-500',
                                    )}
                                >
                                    {done ? (
                                        <Check
                                            className="size-3.5"
                                            strokeWidth={3}
                                        />
                                    ) : (
                                        <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" />
                                    )}
                                </motion.span>
                                <span className="text-sm text-ink-900">
                                    {label}
                                </span>
                            </span>
                            <span className="flex shrink-0 items-center gap-3">
                                <span
                                    className={cn(
                                        'font-mono text-xs',
                                        done ? 'text-ink-600' : 'text-sun-700',
                                    )}
                                >
                                    {failed && !done
                                        ? ''
                                        : done
                                          ? copy.download.ready
                                          : copy.download.making}
                                </span>
                                <Button
                                    type="button"
                                    variant="outline"
                                    className="min-h-11 min-w-11"
                                    aria-label={`${copy.download.pdf}: ${label}`}
                                    disabled={file === undefined}
                                    onClick={() => {
                                        if (file !== undefined) {
                                            downloadBytes(
                                                file.bytes,
                                                file.name,
                                                'application/pdf',
                                            );
                                        }
                                    }}
                                >
                                    {copy.download.pdf}
                                </Button>
                            </span>
                        </li>
                    );
                })}
            </ul>
            {failed && (
                <div
                    role="alert"
                    className="flex flex-wrap items-center gap-3 rounded-lg bg-sun-100 p-3"
                >
                    <p className="text-sm text-ink-900">
                        {copy.download.failed}
                    </p>
                    <Button
                        type="button"
                        variant="outline"
                        className="min-h-11"
                        onClick={retry}
                    >
                        {copy.download.retry}
                    </Button>
                </div>
            )}
            <div className="flex flex-col gap-2">
                <p className="text-sm font-semibold text-ink-950">
                    {copy.download.bring001Title}
                </p>
                <ul className="list-disc pl-5 text-sm text-ink-600">
                    {copy.download.bring001.map((item) => (
                        <li key={item}>{item}</li>
                    ))}
                </ul>
            </div>
            <div className="flex flex-wrap justify-end gap-3">
                <Button
                    type="button"
                    variant="outline"
                    className="min-h-11 px-5 font-semibold"
                    onClick={onEdit}
                >
                    {copy.download.edit}
                </Button>
                <Button
                    type="button"
                    className={PRIMARY_CLASS}
                    disabled={built === null}
                    onClick={() => {
                        if (built !== null) {
                            downloadBytes(
                                built.zip,
                                packZipName(data.today),
                                'application/zip',
                            );
                        }
                    }}
                >
                    <Download aria-hidden />
                    {copy.download.zip}
                </Button>
            </div>
        </PackCard>
    );
}
