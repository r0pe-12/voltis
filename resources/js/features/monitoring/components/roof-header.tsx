import type { ReactNode } from 'react';
import type { SourceInfo } from '@/types/contracts';
import roofThumb from '../assets/roof-thumb.png';
import type { RoofHeading } from '../types';
import { RoofFacts } from './roof-facts';

type RoofHeaderProps = {
    roof: RoofHeading;
    sources: Record<string, SourceInfo>;
    eyebrow: string;
    actions: ReactNode;
};

/** The roof's thumbnail, eyebrow, name, facts and the page actions. */
export function RoofHeader({
    roof,
    sources,
    eyebrow,
    actions,
}: RoofHeaderProps) {
    return (
        <header className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div className="flex items-start gap-5">
                <img
                    src={roofThumb}
                    alt=""
                    width={148}
                    height={92}
                    className="hidden h-23 w-37 shrink-0 rounded-md object-cover sm:block"
                />
                <div className="min-w-0">
                    <p className="font-mono text-xs tracking-widest text-ink-500 uppercase">
                        {eyebrow}
                    </p>
                    <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-ink-950 sm:text-4xl">
                        {roof.label}
                    </h1>
                    <RoofFacts
                        roof={roof}
                        sources={sources}
                        className="mt-2 text-sm text-ink-600 sm:text-base"
                    />
                </div>
            </div>
            <div className="flex shrink-0 flex-col gap-3 sm:flex-row">
                {actions}
            </div>
        </header>
    );
}
