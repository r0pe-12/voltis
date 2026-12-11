import { History } from 'lucide-react';
import { formatDate } from '@/lib/format';
import { instantTime } from '../format';
import { staleSince } from '../freshness';

type StaleBannerProps = {
    forecastAt: string | null;
    satelliteAt: string | null;
    now: Date;
    onRetry: () => void;
};

/** Open-Meteo has not answered for a while: the last data stays shown. */
export function StaleBanner({
    forecastAt,
    satelliteAt,
    now,
    onRetry,
}: StaleBannerProps) {
    const since = staleSince([forecastAt, satelliteAt], now);

    if (since === null) {
        return null;
    }

    return (
        <div className="flex items-start gap-3 rounded-lg bg-warning-soft p-4">
            <History
                aria-hidden
                className="mt-0.5 size-4 shrink-0 text-warning"
            />
            <div className="flex-1">
                <p className="text-sm font-semibold text-warning">
                    Open-Meteo trenutno ne odgovara
                </p>
                <p className="mt-0.5 text-sm text-ink-800">
                    {`Prikazujemo posljednji podatak od ${formatDate(since)} u ${instantTime(since)}. Pokušavamo ponovo svakog sata i ništa ne izmišljamo.`}
                </p>
            </div>
            <button
                type="button"
                onClick={onRetry}
                className="shrink-0 text-sm font-semibold text-ink-950 hover:underline"
            >
                Pokušaj sada
            </button>
        </div>
    );
}
