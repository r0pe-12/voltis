import type { ReactNode } from 'react';
import { AppFooter } from '@/components/app-footer';
import { AppHeader } from '@/components/app-header';

type AppLayoutProps = {
    children: ReactNode;
    /**
     * `false` for a full-viewport screen under the header, which has no
     * footer in the design: the map (mapa-*), which carries its own
     * attribution strip, and the login split screen (prijava-*), whose
     * illustration runs to the bottom edge. Set in app.tsx.
     */
    footer?: boolean;
};

/**
 * Layout of every page except the landing: white header with the sections,
 * the page, and the footer with the attributions.
 */
export default function AppLayout({ children, footer = true }: AppLayoutProps) {
    return (
        <div className="flex min-h-svh flex-col bg-background text-foreground">
            <a
                href="#sadrzaj"
                className="sr-only rounded-md bg-card text-sm font-semibold text-ink-950 shadow-md focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:px-4 focus:py-2 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none"
            >
                Preskoči na sadržaj
            </a>
            <AppHeader />
            <main id="sadrzaj" className="flex flex-1 flex-col">
                {children}
            </main>
            {footer && <AppFooter />}
        </div>
    );
}
