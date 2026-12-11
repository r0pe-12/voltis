import { ArrowUp, CornerDownLeft, MapPin } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { CHAT_COPY } from '../copy';
import { stepOf } from '../progress';
import type { ChatPhase } from '../progress';
import type { ChatSurface } from '../types';

const ADDRESS_PHASES: readonly ChatPhase[] = ['address', 'address_pick'];

const NUMBER_PHASES: readonly ChatPhase[] = [
    'connection_kw',
    'consumption_value',
];

function placeholderOf(phase: ChatPhase): string {
    const { placeholder } = CHAT_COPY.composer;

    if (ADDRESS_PHASES.includes(phase)) {
        return placeholder.address;
    }

    if (NUMBER_PHASES.includes(phase)) {
        return placeholder.number;
    }

    return phase === 'meter_number' ? placeholder.meter : placeholder.other;
}

export function Composer({
    variant,
    phase,
    disabled,
    onSend,
    onContinueMap,
    autoFocus = false,
    textKeyboard = false,
}: {
    variant: ChatSurface;
    phase: ChatPhase;
    disabled: boolean;
    onSend: (text: string) => void;
    onContinueMap: () => void;
    autoFocus?: boolean;
    /** A number question that needs spaces too (12 months). */
    textKeyboard?: boolean;
}) {
    const [text, setText] = useState('');
    const inputId = useId();
    const inputRef = useRef<HTMLInputElement>(null);
    const handOff = variant === 'hero' && stepOf(phase) > 1;

    useEffect(() => {
        if (autoFocus) {
            inputRef.current?.focus();
        }
    }, [autoFocus]);

    if (handOff) {
        return (
            <div className="shrink-0 border-t border-border p-4">
                <button
                    type="button"
                    onClick={onContinueMap}
                    className="h-12 w-full rounded-lg bg-ink-950 font-semibold text-white transition-colors hover:bg-ink-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sun-500"
                >
                    {CHAT_COPY.composer.continueMap}
                </button>
            </div>
        );
    }

    function submit(event: FormEvent<HTMLFormElement>): void {
        event.preventDefault();

        const trimmed = text.trim();

        if (disabled || trimmed === '') {
            return;
        }

        onSend(trimmed);
        setText('');
    }

    const Icon = ADDRESS_PHASES.includes(phase) ? MapPin : CornerDownLeft;
    const numeric = NUMBER_PHASES.includes(phase) && !textKeyboard;

    return (
        <div className="shrink-0 border-t border-border p-4">
            <form onSubmit={submit} className="flex gap-2">
                <label htmlFor={inputId} className="sr-only">
                    {CHAT_COPY.composer.label}
                </label>
                <div className="relative min-w-0 flex-1">
                    <Icon
                        className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-ink-500"
                        aria-hidden="true"
                    />
                    <input
                        ref={inputRef}
                        id={inputId}
                        type="text"
                        autoComplete="off"
                        value={text}
                        onChange={(event) => setText(event.target.value)}
                        placeholder={placeholderOf(phase)}
                        inputMode={numeric ? 'decimal' : 'text'}
                        className="h-12 w-full rounded-lg border border-border bg-card pr-3 pl-11 text-[15px] text-ink-950 placeholder:text-ink-500 focus-visible:border-ink-950 focus-visible:outline-none"
                    />
                </div>
                <button
                    type="submit"
                    aria-label={CHAT_COPY.composer.send}
                    disabled={disabled}
                    className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-sun-500 text-ink-950 transition-colors hover:bg-sun-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-950 disabled:opacity-50"
                >
                    <ArrowUp className="size-5" aria-hidden="true" />
                </button>
            </form>
            {variant === 'hero' && (
                <p className="mt-2 font-mono text-[11px] text-ink-500">
                    {CHAT_COPY.composer.heroNote}
                </p>
            )}
        </div>
    );
}
