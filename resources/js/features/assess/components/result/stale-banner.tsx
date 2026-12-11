import { copy } from '../../copy';
import { formatDateTime } from '../../lib/datetime';
import { AssessAlert } from '../assess-alert';

type StaleBannerProps = {
    /** When the shown assessment was made. */
    fetchedAt: string;
    onRetry: () => void;
};

/** PVGIS did not answer: the last saved assessment is shown with its date. */
export function StaleBanner({ fetchedAt, onRetry }: StaleBannerProps) {
    const { stale } = copy.result;

    return (
        <AssessAlert
            tone="warning"
            title={stale.title}
            action={{ label: stale.retry, onClick: onRetry }}
        >
            {stale.text(formatDateTime(fetchedAt))}
        </AssessAlert>
    );
}
