import { Sun } from 'lucide-react';

export function BotAvatar() {
    return (
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-ink-950">
            <Sun className="size-4 text-sun-400" aria-hidden="true" />
        </span>
    );
}
