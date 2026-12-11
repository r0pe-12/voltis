import { ArrowRight } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { useChatStore } from '@/stores/chat';
import type { PackResponse } from '@/types/contracts';
import { FORMS_CHECKED_ON, copy, footerText } from '../copy';
import { loadDraft } from '../lib/draft-storage';
import type { PackFormState } from '../lib/form';
import { todayIso } from '../lib/format';
import { chatMeterNumber, prefillForm } from '../lib/prefill';
import { emptyProgress } from '../lib/steps';
import { ConditionsStep } from './conditions-step';
import type { WizardStep } from './pack-stepper';
import { PackStepper } from './pack-stepper';
import { PrefilledCard } from './prefilled-card';
import { PrivacyNotice } from './privacy-notice';
import { StepsCard } from './steps-card';

const NEXT_CLASS =
    'min-h-11 bg-sun-500 px-5 font-semibold text-ink-950 hover:bg-sun-400';
const BACK_CLASS = 'min-h-11 px-5 font-semibold';

/** The four steps of the wizard with the side cards. */
export function PackWizard({
    pack,
    simplifiedMaxKw,
    assessmentId,
}: {
    pack: PackResponse;
    simplifiedMaxKw: number | null;
    assessmentId: string;
}) {
    const reduceMotion = useReducedMotion() ?? false;
    const [step, setStep] = useState<WizardStep>(1);
    const [direction, setDirection] = useState<1 | -1>(1);
    const [form] = useState<PackFormState>(
        () =>
            loadDraft(assessmentId) ??
            prefillForm(
                pack,
                todayIso(new Date()),
                chatMeterNumber(useChatStore.getState().context),
            ),
    );
    void form;

    const goTo = (target: WizardStep): void => {
        setDirection(target > step ? 1 : -1);
        setStep(target);
    };

    return (
        <div className="flex flex-col gap-6">
            <PackStepper step={step} onBack={goTo} />
            <div className="grid gap-6 lg:grid-cols-[minmax(0,42.25rem)_26.25rem] lg:items-start">
                <div className="flex min-w-0 flex-col gap-5">
                    {(step === 2 || step === 3) && <PrivacyNotice />}
                    <motion.div
                        key={step}
                        initial={
                            reduceMotion
                                ? false
                                : { opacity: 0, x: 16 * direction }
                        }
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ duration: 0.25 }}
                        className="flex flex-col gap-5"
                    >
                        {step === 1 && (
                            <ConditionsStep
                                pack={pack}
                                simplifiedMaxKw={simplifiedMaxKw}
                            />
                        )}
                    </motion.div>
                    <div className="flex justify-end gap-3">
                        {step > 1 && (
                            <Button
                                type="button"
                                variant="outline"
                                className={BACK_CLASS}
                                onClick={() => goTo((step - 1) as WizardStep)}
                            >
                                {copy.buttons.back}
                            </Button>
                        )}
                        {step < 3 && (
                            <Button
                                type="button"
                                className={NEXT_CLASS}
                                onClick={() => goTo((step + 1) as WizardStep)}
                            >
                                {copy.buttons.next}
                                <ArrowRight aria-hidden />
                            </Button>
                        )}
                    </div>
                    <p className="font-mono text-xs text-ink-500 max-lg:hidden">
                        {footerText(FORMS_CHECKED_ON)}
                    </p>
                </div>
                <div className="flex min-w-0 flex-col gap-5">
                    <PrefilledCard pack={pack} />
                    <StepsCard pack={pack} progress={emptyProgress()} />
                    <p className="font-mono text-xs text-ink-500 lg:hidden">
                        {footerText(FORMS_CHECKED_ON)}
                    </p>
                </div>
            </div>
        </div>
    );
}
