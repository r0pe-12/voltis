import {
    ArrowRight,
    CircleAlert,
    Mail,
    MailCheck,
    ShieldCheck,
    Timer,
} from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import type { FormEvent, JSX, ReactNode, Ref } from 'react';
import MagicLinkController from '@/actions/App/Http/Controllers/Auth/MagicLinkController';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ApiError, apiPost } from '@/lib/api';
import { cn } from '@/lib/utils';
import type { MagicLinkResponse } from '@/types/contracts';

/** Seconds before „Pošalji ponovo" works again after a link was sent. */
export const RESEND_AFTER_SECONDS = 60;

const TOO_MANY_ATTEMPTS = 'Previše pokušaja. Sačekaj minut pa pokušaj ponovo.';

const SENDING_FAILED = 'Slanje nije uspjelo. Pokušaj ponovo za koji trenutak.';

const LINK_RULES = 'Link važi 15 minuta i može se iskoristiti jednom.';

/**
 * Message entrance (MOTION.md §3.4 „Poruka uspjeha / greške"): opacity and
 * y −8 → 0 in 250 ms; none with reduced motion.
 */
const MESSAGE_MOTION =
    'animate-in fade-in slide-in-from-top-2 duration-250 ease-out motion-reduce:animate-none';

/** A step swap: opacity only, 250 ms; none with reduced motion. */
const STEP_MOTION =
    'animate-in fade-in duration-250 ease-out motion-reduce:animate-none';

type Step = 'email' | 'sent';

/** `field` sits under the email field (422), `form` under the buttons. */
type Failure = { kind: 'field' | 'form'; message: string };

type LoginFlowProps = {
    /** The assessment to save as a roof after signing in, or null. */
    assessmentId: string | null;
    /** The flash `error` of a magic link that no longer works, or null. */
    flashError: string | null;
};

function failureFor(error: unknown): Failure {
    if (error instanceof ApiError && error.status === 422) {
        return { kind: 'field', message: error.message };
    }

    if (error instanceof ApiError && error.status === 429) {
        return { kind: 'form', message: TOO_MANY_ATTEMPTS };
    }

    return { kind: 'form', message: SENDING_FAILED };
}

/**
 * The magic-link sign-in (prijava-email-*, prijava-provjeri-email-*): the
 * email step sends the link together with the pending assessment, the sent
 * step asks to check the inbox and allows a resend after 60 s.
 */
export function LoginFlow({
    assessmentId,
    flashError,
}: LoginFlowProps): JSX.Element {
    const [step, setStep] = useState<Step>('email');
    const [email, setEmail] = useState('');
    const [sentTo, setSentTo] = useState('');
    const [sending, setSending] = useState(false);
    const [failure, setFailure] = useState<Failure | null>(null);
    // The flash message a new link answered; a later, different one shows.
    const [answeredFlash, setAnsweredFlash] = useState<string | null>(null);
    const [resendDeadline, setResendDeadline] = useState<number | null>(null);
    const [secondsLeft, setSecondsLeft] = useState(0);
    // Links sent so far; each new one moves the focus to „Provjeri email".
    const [sentCount, setSentCount] = useState(0);
    // Blocks a second request before React re-renders the disabled button.
    const sendingRef = useRef(false);

    useEffect(() => {
        if (resendDeadline === null) {
            return;
        }

        const timer = window.setInterval(() => {
            const left = Math.max(
                0,
                Math.ceil((resendDeadline - Date.now()) / 1000),
            );

            setSecondsLeft(left);

            if (left === 0) {
                window.clearInterval(timer);
            }
        }, 1000);

        return () => window.clearInterval(timer);
    }, [resendDeadline]);

    async function send(): Promise<void> {
        if (sendingRef.current) {
            return;
        }

        sendingRef.current = true;
        setSending(true);
        setFailure(null);

        try {
            const response = await apiPost<MagicLinkResponse>(
                MagicLinkController.store.url(),
                { email, assessment_id: assessmentId },
            );

            setSentTo(response.email);
            setAnsweredFlash(flashError);
            setStep('sent');
            setResendDeadline(Date.now() + RESEND_AFTER_SECONDS * 1000);
            setSecondsLeft(RESEND_AFTER_SECONDS);
            setSentCount((count) => count + 1);
        } catch (error) {
            setFailure(failureFor(error));
        } finally {
            sendingRef.current = false;
            setSending(false);
        }
    }

    function changeEmail(): void {
        setFailure(null);
        setStep('email');
    }

    return (
        <div>
            {step === 'email' ? (
                <EmailStep
                    key="email"
                    email={email}
                    onEmailChange={(value) => {
                        setEmail(value);

                        if (failure?.kind === 'field') {
                            setFailure(null);
                        }
                    }}
                    onSubmit={() => void send()}
                    sending={sending}
                    failure={failure}
                    flashError={
                        flashError !== answeredFlash ? flashError : null
                    }
                />
            ) : (
                <SentStep
                    key="sent"
                    sentTo={sentTo}
                    sentCount={sentCount}
                    secondsLeft={secondsLeft}
                    sending={sending}
                    failure={failure}
                    onResend={() => void send()}
                    onChangeEmail={changeEmail}
                />
            )}
            <p className="mt-5 flex gap-2.5 border-t border-border pt-4 text-[0.8125rem] leading-[1.45] text-ink-500">
                <ShieldCheck aria-hidden="true" className="size-4 shrink-0" />
                <span>
                    Na serveru čuvamo samo email, lokaciju krova i proizvodnju.
                    Nalog i sve krovove možeš obrisati kad god hoćeš.
                </span>
            </p>
        </div>
    );
}

type EmailStepProps = {
    email: string;
    onEmailChange: (value: string) => void;
    onSubmit: () => void;
    sending: boolean;
    failure: Failure | null;
    flashError: string | null;
};

function EmailStep({
    email,
    onEmailChange,
    onSubmit,
    sending,
    failure,
    flashError,
}: EmailStepProps): JSX.Element {
    const id = useId();
    const inputId = `${id}-email`;
    const errorId = `${id}-email-error`;
    const hintId = `${id}-email-hint`;
    const flashId = `${id}-flash`;
    const inputRef = useRef<HTMLInputElement>(null);
    const fieldError = failure?.kind === 'field' ? failure.message : null;
    const formError = failure?.kind === 'form' ? failure.message : null;
    // The flash alert is there from the first render, when screen readers
    // may not announce it; the focused field reads it as its description.
    const describedBy = [
        fieldError !== null ? errorId : null,
        flashError !== null ? flashId : null,
        hintId,
    ]
        .filter((part) => part !== null)
        .join(' ');

    // The email field takes the focus first, and again after a 422.
    useEffect(() => {
        inputRef.current?.focus();
    }, [fieldError]);

    function submit(event: FormEvent<HTMLFormElement>): void {
        event.preventDefault();
        onSubmit();
    }

    return (
        <div className={STEP_MOTION}>
            <IconTile tone="sun">
                <Mail />
            </IconTile>
            <StepHeading>Sačuvaj krov i prati proizvodnju</StepHeading>
            <p className="mt-2 text-base leading-6 text-ink-600">
                Upiši email i poslaćemo ti link za prijavu. Bez lozinke i bez
                naloga koji treba pamtiti.
            </p>
            {flashError !== null && (
                <FormAlert id={flashId} className="mt-5">
                    {flashError}
                </FormAlert>
            )}
            {/* The server's messages are in Montenegrin; the browser's are not. */}
            <form noValidate onSubmit={submit} className="mt-5">
                <Label
                    htmlFor={inputId}
                    className="leading-[1.125rem] text-ink-950"
                >
                    Email adresa
                </Label>
                <div className="relative mt-1.5">
                    <Mail
                        aria-hidden="true"
                        className="pointer-events-none absolute top-1/2 left-3 size-[18px] -translate-y-1/2 text-ink-500"
                    />
                    <Input
                        ref={inputRef}
                        id={inputId}
                        name="email"
                        type="email"
                        inputMode="email"
                        autoComplete="email"
                        autoCapitalize="none"
                        spellCheck={false}
                        required
                        placeholder="ime@primjer.me"
                        value={email}
                        onChange={(event) => onEmailChange(event.target.value)}
                        aria-invalid={fieldError !== null ? true : undefined}
                        aria-describedby={describedBy}
                        className="h-11 bg-card pl-9.5 text-base shadow-none md:text-base"
                    />
                </div>
                {fieldError !== null && (
                    <p
                        id={errorId}
                        role="alert"
                        className={cn(
                            'mt-1.5 text-sm text-destructive',
                            MESSAGE_MOTION,
                        )}
                    >
                        {fieldError}
                    </p>
                )}
                <p
                    id={hintId}
                    className="mt-1.5 text-xs leading-[1.4] text-ink-500"
                >
                    {LINK_RULES}
                </p>
                <Button
                    type="submit"
                    disabled={sending}
                    aria-busy={sending || undefined}
                    className="mt-5 h-12 w-full gap-2 text-base font-semibold"
                >
                    Pošalji link za prijavu
                    <ArrowRight aria-hidden="true" className="size-[18px]" />
                </Button>
                {formError !== null && (
                    <FormAlert className="mt-4">{formError}</FormAlert>
                )}
            </form>
        </div>
    );
}

type SentStepProps = {
    sentTo: string;
    /** Changes with every link sent, the first one included. */
    sentCount: number;
    secondsLeft: number;
    sending: boolean;
    failure: Failure | null;
    onResend: () => void;
    onChangeEmail: () => void;
};

function SentStep({
    sentTo,
    sentCount,
    secondsLeft,
    sending,
    failure,
    onResend,
    onChangeEmail,
}: SentStepProps): JSX.Element {
    const headingRef = useRef<HTMLHeadingElement>(null);

    // Moves the focus off the vanished form, so the new step is announced,
    // and again after a resend, whose countdown disables the focused button.
    useEffect(() => {
        headingRef.current?.focus();
    }, [sentCount]);

    return (
        <div className={STEP_MOTION}>
            <IconTile tone="success">
                <MailCheck />
            </IconTile>
            <StepHeading ref={headingRef}>Provjeri email</StepHeading>
            <p className="mt-2 text-base leading-6 break-words text-ink-600">
                {`Poslali smo link za prijavu na ${sentTo}. Otvori ga na ovom uređaju.`}
            </p>
            <p className="mt-5 flex items-center gap-2.5 rounded-md bg-ink-100 px-3.5 py-3 text-[0.8125rem] leading-[1.0625rem] text-ink-700">
                <Timer
                    aria-hidden="true"
                    className="size-4 shrink-0 text-ink-600"
                />
                {LINK_RULES}
            </p>
            <div className="mt-5 flex flex-col gap-2.5 sm:flex-row sm:items-center">
                {/* While the request runs the button only looks disabled, so a
                    keyboard user keeps the focus if it fails (send() ignores
                    the extra clicks). */}
                <Button
                    type="button"
                    variant="outline"
                    disabled={secondsLeft > 0}
                    aria-disabled={sending || undefined}
                    aria-busy={sending || undefined}
                    onClick={onResend}
                    className="h-11 border-input bg-card px-5 text-[0.9375rem] font-semibold shadow-none aria-disabled:opacity-50"
                >
                    {secondsLeft > 0
                        ? `Pošalji ponovo za ${secondsLeft} s`
                        : 'Pošalji ponovo'}
                </Button>
                <Button
                    type="button"
                    variant="ghost"
                    onClick={onChangeEmail}
                    className="h-11 px-5 text-[0.9375rem] font-semibold text-ink-950"
                >
                    Promijeni email
                </Button>
            </div>
            {failure !== null && (
                <FormAlert className="mt-4">{failure.message}</FormAlert>
            )}
            <p className="mt-5 text-[0.8125rem] leading-[1.0625rem] text-ink-500">
                Nema poruke? Pogledaj neželjenu poštu.
            </p>
        </div>
    );
}

/** The 48 px icon square above the heading. */
function IconTile({
    tone,
    children,
}: {
    tone: 'sun' | 'success';
    children: ReactNode;
}): JSX.Element {
    return (
        <div
            aria-hidden="true"
            className={cn(
                'flex size-12 items-center justify-center rounded-lg [&_svg]:size-[22px]',
                tone === 'sun'
                    ? 'bg-sun-100 text-sun-700'
                    : 'bg-success-soft text-success',
            )}
        >
            {children}
        </div>
    );
}

/** As the Prijava frames of voltis.pen: 28 px, from `lg` 36 px, 600, −0.8 px. */
function StepHeading({
    ref,
    children,
}: {
    ref?: Ref<HTMLHeadingElement>;
    children: ReactNode;
}): JSX.Element {
    return (
        <h1
            ref={ref}
            tabIndex={ref === undefined ? undefined : -1}
            className="mt-5 font-display text-[1.75rem] leading-[1.1] font-semibold tracking-[-0.05rem] text-ink-950 outline-none lg:text-[2.25rem]"
        >
            {children}
        </h1>
    );
}

function FormAlert({
    id,
    className,
    children,
}: {
    id?: string;
    className?: string;
    children: ReactNode;
}): JSX.Element {
    return (
        <p
            id={id}
            role="alert"
            className={cn(
                'flex gap-3 rounded-md bg-destructive-soft px-4 py-3 text-sm text-destructive',
                MESSAGE_MOTION,
                className,
            )}
        >
            <CircleAlert
                aria-hidden="true"
                className="mt-0.5 size-4 shrink-0"
            />
            <span>{children}</span>
        </p>
    );
}
