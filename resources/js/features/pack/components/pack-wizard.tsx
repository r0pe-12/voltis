import { ArrowRight } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { Link } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { login } from '@/routes';
import { useChatStore } from '@/stores/chat';
import type { PackResponse } from '@/types/contracts';
import { FORMS_CHECKED_ON, copy, footerText } from '../copy';
import { clearDraft, loadDraft, saveDraft } from '../lib/draft-storage';
import type { PackFormState } from '../lib/form';
import { todayIso } from '../lib/format';
import { chatMeterNumber, prefillForm } from '../lib/prefill';
import { nextStep } from '../lib/steps';
import type { PersonalErrors } from '../lib/validate';
import { validatePersonal } from '../lib/validate';
import { usePackProgress } from '../hooks/use-pack-progress';
import type { PackDocumentData } from '../pdf/document-data';
import { toDocumentData } from '../pdf/document-data';
import { ConditionsStep } from './conditions-step';
import { DownloadStep } from './download-step';
import type { WizardStep } from './pack-stepper';
import { PackStepper } from './pack-stepper';
import { PERSONAL_ERROR_FIELDS, PersonalStep } from './personal-step';
import { PrefilledCard } from './prefilled-card';
import { PrivacyNotice } from './privacy-notice';
import { StepControls } from './step-controls';
import { StepsCard } from './steps-card';
import type { FormUpdate } from './technical-step';
import { TechnicalStep } from './technical-step';

const NEXT_CLASS =
    'min-h-11 bg-sun-500 px-5 font-semibold text-ink-950 hover:bg-sun-400';
const BACK_CLASS = 'min-h-11 px-5 font-semibold';

/** The four steps of the wizard with the side cards. */
export function PackWizard({
    pack,
    simplifiedMaxKw,
    assessmentId,
    onPackChanged,
}: {
    pack: PackResponse;
    simplifiedMaxKw: number | null;
    assessmentId: string;
    onPackChanged: () => Promise<void> | void;
}) {
    const reduceMotion = useReducedMotion() ?? false;
    const [step, setStep] = useState<WizardStep>(1);
    const [direction, setDirection] = useState<1 | -1>(1);
    const [form, setForm] = useState<PackFormState>(
        () =>
            loadDraft(assessmentId) ??
            prefillForm(
                pack,
                todayIso(new Date()),
                chatMeterNumber(useChatStore.getState().context),
            ),
    );
    const [errors, setErrors] = useState<PersonalErrors>({});
    const [documentData, setDocumentData] = useState<PackDocumentData | null>(
        null,
    );
    const {
        mode,
        progress,
        error,
        setStep: setProgressStep,
    } = usePackProgress(assessmentId);
    const [focusRequest, setFocusRequest] = useState(0);

    useEffect(() => {
        if (form.saveDraft) {
            saveDraft(assessmentId, form);
        } else {
            clearDraft(assessmentId);
        }
    }, [assessmentId, form]);

    useEffect(() => {
        if (focusRequest === 0) {
            return;
        }

        const first = (
            Object.keys(PERSONAL_ERROR_FIELDS) as (keyof PersonalErrors)[]
        ).find((key) => errors[key] !== undefined);

        if (first !== undefined) {
            document.getElementById(PERSONAL_ERROR_FIELDS[first])?.focus();
        }
    }, [focusRequest, errors]);

    const updateForm: FormUpdate = (update) => setForm(update);

    const top = useRef<HTMLDivElement>(null);

    const goTo = (target: WizardStep): void => {
        setDirection(target > step ? 1 : -1);
        setStep(target);
        top.current?.scrollIntoView({
            block: 'start',
            behavior: reduceMotion ? 'auto' : 'smooth',
        });
    };

    const makePdfs = (): void => {
        const found = validatePersonal(form);
        setErrors(found);

        if (Object.keys(found).length > 0) {
            setFocusRequest((value) => value + 1);

            return;
        }

        setDocumentData(
            toDocumentData(pack, form, progress, todayIso(new Date())),
        );
        goTo(4);
    };

    const next = nextStep(progress);

    return (
        <div ref={top} className="flex scroll-mt-20 flex-col gap-6">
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
                        {step === 2 && (
                            <TechnicalStep
                                form={form}
                                onChange={updateForm}
                                pack={pack}
                                assessmentId={assessmentId}
                                onPackChanged={onPackChanged}
                            />
                        )}
                        {step === 3 && (
                            <PersonalStep
                                form={form}
                                onChange={updateForm}
                                errors={errors}
                                pack={pack}
                            />
                        )}
                        {step === 4 && documentData !== null && (
                            <DownloadStep
                                data={documentData}
                                onEdit={() => goTo(3)}
                            />
                        )}
                    </motion.div>
                    <div className="flex justify-end gap-3">
                        {step > 1 && step < 4 && (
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
                        {step === 3 && (
                            <Button
                                type="button"
                                className={NEXT_CLASS}
                                onClick={makePdfs}
                            >
                                {copy.buttons.makePdfs}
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
                    <StepsCard
                        pack={pack}
                        progress={progress}
                        renderControls={
                            step === 4 && mode !== 'loading'
                                ? (key) =>
                                      progress.step_status[key] === 'done' ||
                                      key === next ? (
                                          <StepControls
                                              stepKey={key}
                                              title={
                                                  copy.steps.items[key].title
                                              }
                                              done={
                                                  progress.step_status[key] ===
                                                  'done'
                                              }
                                              onToggle={(key, done, date) =>
                                                  void setProgressStep(
                                                      key,
                                                      done,
                                                      date,
                                                  )
                                              }
                                          />
                                      ) : null
                                : undefined
                        }
                    >
                        {error !== null && (
                            <p
                                role="alert"
                                className="text-sm text-destructive"
                            >
                                {error}
                            </p>
                        )}
                        {mode === 'guest' && (
                            <p className="text-xs text-ink-500">
                                {copy.steps.guest}{' '}
                                <Link
                                    href={login.url()}
                                    className="font-medium text-ink-950 underline underline-offset-2"
                                >
                                    {copy.steps.guestLogin}
                                </Link>
                            </p>
                        )}
                        {mode === 'account' && (
                            <p className="text-xs text-ink-500">
                                {copy.steps.account}
                            </p>
                        )}
                    </StepsCard>
                    <p className="font-mono text-xs text-ink-500 lg:hidden">
                        {footerText(FORMS_CHECKED_ON)}
                    </p>
                </div>
            </div>
        </div>
    );
}
