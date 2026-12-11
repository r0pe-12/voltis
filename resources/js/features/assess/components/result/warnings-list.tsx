import { copy } from '../../copy';
import { AssessAlert } from '../assess-alert';

/** The warnings of the recommendation; nothing when there are none. */
export function WarningsList({ warnings }: { warnings: string[] }) {
    if (warnings.length === 0) {
        return null;
    }

    return (
        <AssessAlert tone="warning" title={copy.result.rules.warnings}>
            <ul className="flex list-disc flex-col gap-1 pl-4">
                {warnings.map((warning) => (
                    <li key={warning}>{warning}</li>
                ))}
            </ul>
        </AssessAlert>
    );
}
