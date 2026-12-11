import { Link } from '@inertiajs/react';
import { motion } from 'motion/react';
import { CircleCheck } from 'lucide-react';
import { show } from '@/routes/roofs';
import { CALIBRATION_RUN_TEXT } from '../calibration';
import { plural } from '../format';
import { EASE_OUT, useReducedMotionPreference } from '../motion';

type WriteResultMessageProps = {
    written: number;
    roofId: number;
};

/** „Upisano 13 dana proizvodnje" after a write. */
export function WriteResultMessage({
    written,
    roofId,
}: WriteResultMessageProps) {
    const reduceMotion = useReducedMotionPreference();
    const verb = plural(written, {
        one: 'Upisan',
        few: 'Upisana',
        other: 'Upisano',
    });
    const days = plural(written, { one: 'dan', few: 'dana', other: 'dana' });

    return (
        <motion.div
            role="status"
            initial={reduceMotion ? false : { opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, ease: EASE_OUT }}
            className="flex flex-col gap-3 rounded-lg bg-success-soft p-4 text-success sm:flex-row sm:items-center"
        >
            <CircleCheck aria-hidden className="size-5 shrink-0" />
            <div className="flex-1">
                <p className="text-sm font-semibold">{`${verb} ${written} ${days} proizvodnje`}</p>
                <p className="mt-0.5 text-sm text-ink-700">
                    {`Kalibracija se računa ${CALIBRATION_RUN_TEXT}.`}
                </p>
            </div>
            <Link
                href={show.url(roofId)}
                className="text-sm font-semibold underline-offset-4 hover:underline"
            >
                Pogledaj grafikon
            </Link>
        </motion.div>
    );
}
