import { Link } from '@inertiajs/react';
import { motion } from 'motion/react';
import { Plus } from 'lucide-react';
import type { ReactNode } from 'react';
import { SourceBadge } from '@/components/source-badge';
import { Button } from '@/components/ui/button';
import { production } from '@/routes/roofs';
import type { SourceInfo } from '@/types/contracts';
import { CALIBRATION_RUN_TEXT, describeCalibration } from '../calibration';
import { EASE_OUT, useReducedMotionPreference } from '../motion';
import type { DailyCalibration } from '../types';
import { CountUp } from './count-up';

type CalibrationCardProps = {
    roofId: number;
    calibration: DailyCalibration;
    sources: Record<string, SourceInfo>;
};

function Row({ label, children }: { label: string; children: ReactNode }) {
    return (
        <div className="flex items-center justify-between gap-3 py-2.5">
            <dt className="text-ink-600">{label}</dt>
            <dd className="flex items-center gap-2 font-mono font-semibold text-ink-950">
                {children}
            </dd>
        </div>
    );
}

/** How far this roof is from the model: k, or how many days are missing. */
export function CalibrationCard({
    roofId,
    calibration,
    sources,
}: CalibrationCardProps) {
    const reduceMotion = useReducedMotionPreference();
    const view = describeCalibration(calibration);
    const badge = (src: string) => <SourceBadge src={src} sources={sources} />;

    return (
        <section className="rounded-lg border bg-card p-6 shadow-sm">
            <h2 className="text-base font-semibold text-ink-950">
                Kalibracija ovog krova
            </h2>
            <p className="mt-0.5 text-xs text-ink-500">
                Koliko se tvoj krov razlikuje od modela.
            </p>

            {view.state === 'ready' ? (
                <>
                    <p className="mt-5 flex items-center gap-3">
                        <span className="font-mono text-lg text-ink-500">
                            k =
                        </span>
                        <span className="font-display text-5xl font-semibold text-ink-950">
                            <CountUp
                                value={view.k}
                                from={1}
                                decimals={2}
                                durationMs={600}
                            />
                        </span>
                        {badge(calibration.k.src)}
                    </p>
                    <p className="mt-3 text-sm text-ink-700">
                        {`${view.summary} Faktor se računa naspram satelita, da greška prognoze ne uđe u njega.`}
                    </p>
                    <dl className="mt-4 divide-y divide-ink-100 border-y border-ink-100 text-sm">
                        <Row label="Odstupanje prije kalibracije">
                            <span>{view.deviationBefore}</span>
                            {view.deviationBefore !== '—' &&
                                badge(calibration.deviation_before_pct.src)}
                        </Row>
                        <Row label="Odstupanje poslije">
                            <span>{view.deviationAfter}</span>
                            {view.deviationAfter !== '—' &&
                                badge(calibration.deviation_after_pct.src)}
                        </Row>
                        <Row label="Prozor">
                            <span>{view.windowLabel}</span>
                            {view.windowLabel !== '—' &&
                                badge(calibration.k.src)}
                        </Row>
                        <Row label="Granice faktora">
                            <span>{view.boundsLabel}</span>
                            {badge(calibration.k_min.src)}
                            {badge(calibration.k_max.src)}
                        </Row>
                        <Row label="Sljedeći račun">
                            <span>{CALIBRATION_RUN_TEXT}</span>
                        </Row>
                    </dl>
                </>
            ) : (
                <>
                    <p className="mt-5 font-mono text-lg text-ink-500">
                        k = <span aria-label="nema vrijednosti">—</span>
                    </p>
                    <p className="mt-4 text-sm font-semibold text-ink-950">
                        {view.state === 'pending'
                            ? `Dovoljno podataka — faktor se računa ${CALIBRATION_RUN_TEXT}.`
                            : 'Nema dovoljno podataka'}
                    </p>
                    {view.state === 'collecting' && (
                        <p className="mt-2 text-sm text-ink-700">
                            {`Faktor k poredi tvoju stvarnu proizvodnju sa satelitskim mjerenjem i tako prilagođava prognozu tvom krovu. Treba najmanje ${view.required} dana unosa.`}
                        </p>
                    )}
                    <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-ink-200">
                        <motion.div
                            className="h-full origin-left rounded-full bg-sun-500"
                            initial={false}
                            animate={{
                                scaleX:
                                    view.state === 'pending'
                                        ? 1
                                        : view.progress,
                            }}
                            transition={
                                reduceMotion
                                    ? { duration: 0 }
                                    : { duration: 0.3, ease: EASE_OUT }
                            }
                        />
                    </div>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 font-mono text-xs text-ink-500">
                        <span className="flex items-center gap-1.5">
                            <span>{`uneseno ${view.entered} od ${view.required} dana`}</span>
                            {badge(calibration.min_days.src)}
                        </span>
                        {view.state === 'collecting' && (
                            <span className="flex items-center gap-1.5">
                                <span>{`granice k: ${view.boundsLabel}`}</span>
                                {badge(calibration.k_min.src)}
                                {badge(calibration.k_max.src)}
                            </span>
                        )}
                    </div>
                    <Button asChild variant="outline" className="mt-5 w-full">
                        <Link href={production.url(roofId)}>
                            <Plus aria-hidden />
                            Unesi proizvodnju
                        </Link>
                    </Button>
                </>
            )}
        </section>
    );
}
