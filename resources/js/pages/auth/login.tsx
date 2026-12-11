import { Head, router, usePage } from '@inertiajs/react';
import { useEffect } from 'react';
import {
    continueSignedIn,
    pendingAssessmentId,
} from '@/features/auth/continue-signed-in';
import { LoginFlow } from '@/features/auth/login-flow';
import heroDesktop from '@/features/auth/login-hero-1440.webp';
import heroPhone from '@/features/auth/login-hero-390.webp';
import { PendingRoofCard } from '@/features/auth/pending-roof-card';
import { useAssessmentStore } from '@/stores/assessment';

/**
 * /prijava (prijava-email-*, prijava-provjeri-email-*): from `lg` the form on
 * a white half and the dawn illustration with the roof being saved on the
 * other; below `lg` a 150 px strip of the illustration above the form.
 * A signed-in user is sent on: to the roof saved from `?assessment`, or to
 * Moj krov.
 */
export default function Login() {
    const page = usePage();
    const assessmentId = pendingAssessmentId(page.url);
    const flashError =
        typeof page.flash.error === 'string' ? page.flash.error : null;
    const signedIn = page.props.auth.user !== null;
    const result = useAssessmentStore((state) => state.result);

    useEffect(() => {
        if (!signedIn) {
            return;
        }

        let cancelled = false;

        // Replaces /prijava in the history: Back would restore this page with
        // the signed-in props and send the user forward again.
        void continueSignedIn(assessmentId).then((url) => {
            if (!cancelled) {
                router.visit(url, { replace: true });
            }
        });

        return () => {
            cancelled = true;
        };
    }, [signedIn, assessmentId]);

    const pendingRoof =
        result !== null &&
        result.id === assessmentId &&
        result.production.kwp.value !== null &&
        result.production.kwh_year.value !== null
            ? {
                  kwp: result.production.kwp.value,
                  kwhYear: result.production.kwh_year.value,
              }
            : null;

    return (
        <>
            <Head title="Prijava" />
            {/* The form comes first in the DOM, so screen readers meet it
                before the roof card, as the eye does; below `lg` the strip is
                only moved above it. */}
            <div className="flex flex-1 flex-col bg-card lg:grid lg:grid-cols-2">
                <div
                    aria-busy={signedIn || undefined}
                    className="flex flex-1 items-start px-5 pt-7 pb-10 sm:px-8 lg:items-center lg:py-16 lg:pr-12 lg:pl-16 xl:pl-24"
                >
                    <div className="w-full max-w-[448px]">
                        {!signedIn && (
                            <LoginFlow
                                assessmentId={assessmentId}
                                flashError={flashError}
                            />
                        )}
                    </div>
                </div>
                <div className="relative order-first h-[150px] shrink-0 overflow-hidden bg-ink-950 lg:order-none lg:h-auto">
                    <picture>
                        <source
                            media="(min-width: 1024px)"
                            srcSet={heroDesktop}
                        />
                        <img
                            src={heroPhone}
                            fetchPriority="high"
                            alt=""
                            aria-hidden="true"
                            className="absolute inset-0 size-full object-cover object-[50%_36%] lg:object-[56%_50%]"
                        />
                    </picture>
                    {pendingRoof !== null && (
                        <div className="absolute bottom-[2.625rem] left-12 hidden w-[420px] max-w-[calc(100%-6rem)] lg:block">
                            <PendingRoofCard
                                kwp={pendingRoof.kwp}
                                kwhYear={pendingRoof.kwhYear}
                            />
                        </div>
                    )}
                </div>
            </div>
        </>
    );
}
