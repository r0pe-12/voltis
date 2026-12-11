import { Lock } from 'lucide-react';
import { copy } from '../copy';

/** Always visible above the personal data (MOTION §3.5: static). */
export function PrivacyNotice() {
    return (
        <aside className="flex gap-4 rounded-xl bg-ink-950 px-5 py-5 text-white sm:px-6">
            <span
                aria-hidden
                className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-sun-500 text-ink-950"
            >
                <Lock className="size-5" />
            </span>
            <div className="flex flex-col gap-1">
                <p className="font-semibold">{copy.privacy.title}</p>
                <p className="text-sm text-ink-300">{copy.privacy.body}</p>
            </div>
        </aside>
    );
}
