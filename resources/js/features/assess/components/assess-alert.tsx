import { CircleAlert, History } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

type AssessAlertProps = {
    tone: 'error' | 'warning';
    title: string;
    children: ReactNode;
    action?: { label: string; onClick: () => void };
};

/**
 * A message above the content: an error (`destructive-soft`, announced at
 * once) or a warning such as a stale result (`warning-soft`), with an
 * optional action on the right.
 */
export function AssessAlert({
    tone,
    title,
    children,
    action,
}: AssessAlertProps) {
    const isError = tone === 'error';
    const Icon = isError ? CircleAlert : History;

    return (
        <div
            role={isError ? 'alert' : 'status'}
            className={cn(
                'flex items-start gap-3 rounded-lg px-4 py-3.5 sm:px-5',
                isError ? 'bg-destructive-soft' : 'bg-warning-soft',
            )}
        >
            <Icon
                aria-hidden
                className={cn(
                    'mt-0.5 size-4.5 shrink-0',
                    isError ? 'text-destructive' : 'text-warning',
                )}
            />
            <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
                <div className="flex min-w-0 flex-col gap-0.5 text-sm">
                    <p
                        className={cn(
                            'font-semibold',
                            isError ? 'text-destructive' : 'text-warning',
                        )}
                    >
                        {title}
                    </p>
                    <div className="text-ink-900">{children}</div>
                </div>
                {action !== undefined && (
                    <button
                        type="button"
                        onClick={action.onClick}
                        className="inline-flex min-h-11 w-fit shrink-0 items-center rounded-md px-2 text-sm font-semibold text-ink-950 transition-colors duration-(--duration-fast) hover:bg-ink-950/5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none motion-reduce:transition-none max-sm:-mx-2 max-sm:-mb-2 sm:-my-2.5 sm:-mr-2"
                    >
                        {action.label}
                    </button>
                )}
            </div>
        </div>
    );
}
