import { Search } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import type { FocusEvent, FormEvent, KeyboardEvent } from 'react';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/api';
import { cn } from '@/lib/utils';
import { searchPlaces } from './geocode';
import type { PlaceCandidate } from './geocode';

type Found =
    | { kind: 'none' }
    | { kind: 'list'; candidates: PlaceCandidate[]; active: number | null }
    | { kind: 'message'; text: string };

const NONE: Found = { kind: 'none' };

const MIN_LENGTH = 3;

const SOURCE_LABEL: Record<PlaceCandidate['source'], string> = {
    emapa: 'eMapa',
    nominatim: 'OpenStreetMap',
};

function notFound(query: string): string {
    return `Nema rezultata za „${query}". Probaj ulicu i broj ili klikni na zgradu na mapi.`;
}

function failure(error: unknown): string {
    return error instanceof ApiError && error.status === 429
        ? 'Previše pretraga u kratkom roku. Sačekaj minut.'
        : 'Pretraga trenutno ne radi. Pokušaj ponovo ili pronađi zgradu na mapi.';
}

/** The card under the field: the same white card as the field itself. */
const CARD = 'rounded-lg bg-card shadow-md';

/**
 * The address search. It asks only on „Traži" or Enter, never while typing
 * (the Nominatim policy has no autocomplete). One place is taken at once;
 * several are listed under the field to choose from with the arrows and
 * Enter, or a click. Only the newest search counts: an older answer that
 * arrives late is dropped.
 */
export function SearchBox({
    isMobile,
    onPick,
}: {
    isMobile: boolean;
    onPick: (candidate: PlaceCandidate) => void;
}) {
    const listId = useId();
    const inputRef = useRef<HTMLInputElement>(null);
    const newestRef = useRef(0);
    const [query, setQuery] = useState('');
    const [busy, setBusy] = useState(false);
    const [found, setFound] = useState<Found>(NONE);
    const list = found.kind === 'list' ? found : null;

    // An answer that arrives after the box is gone picks nothing.
    useEffect(() => {
        const newest = newestRef;

        return () => {
            newest.current++;
        };
    }, []);

    function pick(candidate: PlaceCandidate): void {
        setFound(NONE);
        setQuery(candidate.label);
        onPick(candidate);

        // The keyboard of a phone would hide the map that is about to move.
        if (isMobile) {
            inputRef.current?.blur();
        }
    }

    async function search(): Promise<void> {
        const turn = ++newestRef.current;
        const trimmed = query.trim();

        if (trimmed.length < MIN_LENGTH) {
            setBusy(false);
            setFound({ kind: 'message', text: 'Upiši bar 3 slova.' });

            return;
        }

        setBusy(true);
        setFound(NONE);

        try {
            const candidates = await searchPlaces(trimmed);

            if (turn !== newestRef.current) {
                return;
            }

            setBusy(false);

            if (candidates.length === 1) {
                pick(candidates[0]);
            } else if (candidates.length === 0) {
                setFound({ kind: 'message', text: notFound(trimmed) });
            } else {
                setFound({ kind: 'list', candidates, active: null });
            }
        } catch (error) {
            if (turn !== newestRef.current) {
                return;
            }

            setBusy(false);
            setFound({ kind: 'message', text: failure(error) });
        }
    }

    function onSubmit(event: FormEvent<HTMLFormElement>): void {
        event.preventDefault();
        void search();
    }

    function move(step: 1 | -1): void {
        if (list === null) {
            return;
        }

        const last = list.candidates.length - 1;
        const active =
            list.active === null
                ? step === 1
                    ? 0
                    : last
                : Math.min(Math.max(list.active + step, 0), last);

        setFound({ ...list, active });
    }

    function onKeyDown(event: KeyboardEvent<HTMLInputElement>): void {
        switch (event.key) {
            case 'ArrowDown':
            case 'ArrowUp':
                if (list !== null) {
                    event.preventDefault();
                    move(event.key === 'ArrowDown' ? 1 : -1);
                }

                break;
            case 'Enter':
                event.preventDefault();

                if (list !== null && list.active !== null) {
                    pick(list.candidates[list.active]);
                } else {
                    void search();
                }

                break;
            case 'Escape':
                // Only the list goes; the field keeps what was typed.
                if (found.kind !== 'none') {
                    event.preventDefault();
                    setFound(NONE);
                }

                break;
        }
    }

    // Focus that leaves the search (a tap on the map) takes the list along.
    function onBlur(event: FocusEvent<HTMLDivElement>): void {
        const next = event.relatedTarget;

        if (!(next instanceof Node && event.currentTarget.contains(next))) {
            setFound(NONE);
        }
    }

    const activeId =
        list !== null && list.active !== null
            ? `${listId}-${list.active}`
            : undefined;

    return (
        <div className="relative" onBlur={onBlur}>
            <form
                role="search"
                onSubmit={onSubmit}
                className={cn(
                    CARD,
                    'flex items-center gap-2.5 pl-4 has-[input:focus-visible]:ring-2 has-[input:focus-visible]:ring-ring',
                    isMobile ? 'h-12 pr-1' : 'h-13 pr-1.5',
                )}
            >
                <Search
                    aria-hidden="true"
                    className="size-5 shrink-0 text-ink-500"
                />
                <input
                    ref={inputRef}
                    type="search"
                    role="combobox"
                    aria-label="Pretraži adresu"
                    aria-autocomplete="none"
                    aria-expanded={list !== null}
                    aria-controls={list !== null ? listId : undefined}
                    aria-activedescendant={activeId}
                    autoComplete="off"
                    enterKeyHint="search"
                    placeholder={
                        isMobile
                            ? 'Pretraži adresu'
                            : 'Pretraži adresu, npr. Aerodromska 22'
                    }
                    value={query}
                    onChange={(event) => {
                        setQuery(event.target.value);
                        // What was found belongs to the words before.
                        setFound(NONE);
                    }}
                    onKeyDown={onKeyDown}
                    className="h-full min-w-0 flex-1 bg-transparent text-base text-ink-950 outline-none placeholder:text-ink-500 [&::-webkit-search-cancel-button]:appearance-none"
                />
                {/* 40 px to the eye, the whole height of the card to a finger. */}
                <Button
                    type="submit"
                    disabled={busy}
                    aria-busy={busy}
                    className="relative h-10 shrink-0 bg-ink-950 px-4 text-[15px] font-semibold text-white after:absolute after:-inset-1.5 hover:bg-ink-800"
                >
                    Traži
                </Button>
            </form>
            <div className="absolute inset-x-0 top-full z-20 mt-2">
                {list !== null && (
                    <ul
                        id={listId}
                        role="listbox"
                        aria-label="Rezultati pretrage"
                        className={cn(CARD, 'max-h-72 overflow-y-auto p-1.5')}
                    >
                        {list.candidates.map((candidate, index) => (
                            <li
                                key={`${candidate.source}:${candidate.label}:${candidate.lat},${candidate.lng}`}
                                id={`${listId}-${index}`}
                                role="option"
                                aria-selected={index === list.active}
                                // The field keeps the focus, and the list with it.
                                onMouseDown={(event) => event.preventDefault()}
                                onClick={() => pick(candidate)}
                                className={cn(
                                    'flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-md px-3 py-2 text-[15px] leading-5 text-ink-950 hover:bg-ink-50',
                                    index === list.active && 'bg-muted',
                                )}
                            >
                                <span className="min-w-0">
                                    {candidate.label}
                                </span>
                                <span className="shrink-0 rounded-full bg-muted px-2 py-1 font-mono text-[11px] leading-none text-ink-600">
                                    {SOURCE_LABEL[candidate.source]}
                                </span>
                            </li>
                        ))}
                    </ul>
                )}
                <div role="status">
                    {found.kind === 'message' && (
                        <p
                            className={cn(
                                CARD,
                                'px-4 py-3 text-sm leading-5 text-ink-700',
                            )}
                        >
                            {found.text}
                        </p>
                    )}
                </div>
            </div>
        </div>
    );
}
