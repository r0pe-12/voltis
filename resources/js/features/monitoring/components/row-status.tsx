import { CircleAlert, Equal, Plus, Replace } from 'lucide-react';
import { cn } from '@/lib/utils';
import { rowStatusText } from '../production-input';
import type { PreviewRow } from '../types';

const STATUS_STYLE: Record<PreviewRow['status'], string> = {
    new: 'text-success',
    replace: 'text-warning',
    unchanged: 'text-muted-foreground',
    error: 'text-destructive',
};

const STATUS_ICON = {
    new: Plus,
    replace: Replace,
    unchanged: Equal,
    error: CircleAlert,
};

/** The state of a preview row with its icon and color. */
export function RowStatus({ row }: { row: PreviewRow }) {
    const Icon = STATUS_ICON[row.status];

    return (
        <span
            className={cn(
                'inline-flex items-center gap-1.5',
                STATUS_STYLE[row.status],
            )}
        >
            <Icon aria-hidden className="size-3.5 shrink-0" />
            <span>{rowStatusText(row)}</span>
        </span>
    );
}
