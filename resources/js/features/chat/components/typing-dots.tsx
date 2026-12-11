import { CHAT_COPY } from '../copy';
import { BotAvatar } from './bot-avatar';

const DOT_DELAYS = [
    '[animation-delay:0ms]',
    '[animation-delay:150ms]',
    '[animation-delay:300ms]',
];

export function TypingDots() {
    return (
        <div
            role="status"
            aria-label={CHAT_COPY.composer.typing}
            className="flex items-start gap-2.5"
        >
            <BotAvatar />
            <span className="flex items-center gap-1 rounded-lg bg-ink-100 px-4 py-4">
                {DOT_DELAYS.map((delay) => (
                    <span
                        key={delay}
                        className={`size-1.5 rounded-full bg-ink-500 motion-safe:animate-pulse ${delay}`}
                    />
                ))}
            </span>
        </div>
    );
}
