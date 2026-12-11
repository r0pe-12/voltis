import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** The white card of the documentation page with its title. */
export function PackCard({
    title,
    intro,
    id,
    children,
    className,
}: {
    title: string;
    intro?: string;
    id: string;
    children: ReactNode;
    className?: string;
}) {
    return (
        <section
            aria-labelledby={id}
            className={cn(
                'flex flex-col gap-4 rounded-xl border border-border bg-card p-5 sm:p-6',
                className,
            )}
        >
            <div className="flex flex-col gap-1">
                <h2 id={id} className="text-lg font-semibold text-ink-950">
                    {title}
                </h2>
                {intro !== undefined && (
                    <p className="text-sm text-ink-500">{intro}</p>
                )}
            </div>
            {children}
        </section>
    );
}
